import * as THREE from "three";
import { harborRandom } from "./harbor-layout";

const grainSize = 128;
type GrainKind = "stone" | "wood";
const grainSamples = new Map<GrainKind, Uint8Array>();

function texture(pixels: Uint8Array, size: number) {
	const result = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
	result.colorSpace = THREE.SRGBColorSpace;
	result.magFilter = THREE.LinearFilter;
	result.minFilter = THREE.LinearMipmapLinearFilter;
	result.generateMipmaps = true;
	result.needsUpdate = true;
	return result;
}

/** Ruído que se repete sem emenda. `count` é o número de ondulações por volta. */
export function tileNoise(random: () => number, count: number) {
	const values = Float32Array.from({ length: count * count }, random);
	return (u: number, v: number) => {
		const x = u * count;
		const y = v * count;
		const left = Math.floor(x);
		const top = Math.floor(y);
		const smooth = (value: number) => value * value * (3 - 2 * value);
		const tx = smooth(x - left);
		const ty = smooth(y - top);
		const at = (col: number, row: number) =>
			values[
				THREE.MathUtils.euclideanModulo(row, count) * count +
					THREE.MathUtils.euclideanModulo(col, count)
			];
		return (
			THREE.MathUtils.lerp(
				THREE.MathUtils.lerp(at(left, top), at(left + 1, top), tx),
				THREE.MathUtils.lerp(at(left, top + 1), at(left + 1, top + 1), tx),
				ty,
			) - 0.5
		);
	};
}

function sampleGrain(kind: GrainKind) {
	const cached = grainSamples.get(kind);
	if (cached) return cached;
	const random = harborRandom(kind === "stone" ? 31819 : 21037);
	const base = tileNoise(random, 5);
	const middling = tileNoise(random, 17);
	const fine = tileNoise(random, 59);
	const pixels = new Uint8Array(grainSize * grainSize * 4);

	for (let row = 0; row < grainSize; row++) {
		for (let col = 0; col < grainSize; col++) {
			const u = col / grainSize;
			const v = row / grainSize;
			const contour = base(u, v);
			const grit = fine(u, v);
			let value: number;
			if (kind === "stone") {
				const material = middling(u, v);
				const fissure =
					Math.abs(material + contour * 0.48 + 0.09) < 0.024 ? 17 : 0;
				value = 213 + contour * 43 + material * 43 + grit * 64 - fissure;
			} else {
				const grain = u + contour * 0.025 + middling(u * 0.2, v * 0.16) * 0.015;
				const rings = Math.sin(grain * Math.PI * 86);
				const fibers = middling(grain * 2.5, v * 0.24);
				const groove = Math.abs(rings) > 0.96 && fibers < 0.12 ? 20 : 0;
				value =
					212 + contour * 36 + rings * 13 + fibers * 57 + grit * 29 - groove;
			}
			const offset = (row * grainSize + col) * 4;
			const gray = THREE.MathUtils.clamp(Math.round(value), 0, 255);
			pixels.set([gray, gray, gray, 255], offset);
		}
	}
	grainSamples.set(kind, pixels);
	return pixels;
}

export function studioInteriorGrain(kind: GrainKind) {
	const result = texture(sampleGrain(kind), grainSize);
	result.anisotropy = 4;
	return result;
}

// Uma faixa por vão. As marcas junto aos montantes e a madeira pintada
// acompanham a altura da parede sem uma segunda passagem de renderização.
let panelPixels: Uint8Array | undefined;
function timberPanelPixels() {
	if (panelPixels) return panelPixels;
	const plaster = sampleGrain("stone");
	const timber = sampleGrain("wood");
	const pixels = new Uint8Array(plaster.length);
	const { smoothstep, clamp } = THREE.MathUtils;
	for (let row = 0; row < grainSize; row++) {
		for (let col = 0; col < grainSize; col++) {
			const offset = 4 * (row * grainSize + col);
			const edge = Math.min(col, grainSize - 1 - col);
			const coarse = plaster[offset] / 215;
			const grain = timber[offset] / 215;
			const age = 1.8 * (coarse - 1) + 0.7 * (grain - 1);
			const side = 0.55 + 0.45 * smoothstep(edge + age, 3, 17);
			const above = 0.5 + 0.5 * smoothstep(grainSize - row + age, 11, 31);
			const below = 0.63 + 0.37 * smoothstep(row + age, 40, 69);
			if (row < 39) {
				// Rodapé de tábuas tingidas. A fresta e o ressalto têm larguras diferentes.
				const seam = col % 16;
				const strip = seam === 0 ? 0.4 : seam === 1 ? 1.17 : 1;
				const rail = row < 13 || row > 33 ? 0.64 : 1;
				const value = side * strip * rail * grain;
				pixels.set([65 * value, 84 * value, 78 * value, 255], offset);
			} else {
				const value = coarse * side * above * below;
				pixels.set(
					[
						clamp(198 * value, 0, 255),
						clamp(171 * value, 0, 255),
						clamp(133 * value, 0, 255),
						255,
					],
					offset,
				);
			}
		}
	}
	panelPixels = pixels;
	return pixels;
}

export function studioTimberPanel() {
	const panel = texture(timberPanelPixels(), grainSize);
	panel.anisotropy = 4;
	return panel;
}

export function studioContactShadow(kind: "wall" | "furniture") {
	const size = 64;
	const pixels = new Uint8Array(size * size * 4);
	for (let row = 0; row < size; row++) {
		for (let col = 0; col < size; col++) {
			const x = Math.abs((col / (size - 1)) * 2 - 1);
			const y = Math.abs((row / (size - 1)) * 2 - 1);
			const alpha =
				kind === "wall"
					? (1 - THREE.MathUtils.smoothstep(y, 0.09, 1)) *
						(1 - THREE.MathUtils.smoothstep(x, 0.89, 1))
					: 1 - THREE.MathUtils.smoothstep(Math.hypot(x, y), 0.21, 1);
			pixels.set(
				[255, 255, 255, Math.round(alpha * 255)],
				(row * size + col) * 4,
			);
		}
	}
	return texture(pixels, size);
}
