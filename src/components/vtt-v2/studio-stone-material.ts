import * as THREE from "three";
import slateImage from "./slate-albedo.jpg";
import { studioInteriorGrain } from "./studio-interior-textures";

const size = 512;
type StoneSample = { color: Uint8Array; detail: Uint8Array; size: number };
let sample: Promise<StoneSample | null> | undefined;

const byte = (value: number) =>
	Math.round(THREE.MathUtils.clamp(value, 0, 255));

export function buildStoneSample(
	source: Uint8Array | Uint8ClampedArray,
	size: number,
): StoneSample {
	const count = size * size;
	const lightness = new Float32Array(count);
	let sum = 0;
	for (let i = 0; i < count; i++) {
		const offset = i * 4;
		const luma =
			source[offset] * 0.2126 +
			source[offset + 1] * 0.7152 +
			source[offset + 2] * 0.0722;
		lightness[i] = luma;
		sum += luma;
	}
	// Geometry already tints each stone. Preserve the scan's hue and avoid applying its darkness twice.
	const exposure = THREE.MathUtils.clamp(188 / (sum / count || 188), 0.7, 2.5);
	const average = sum / count;
	const color = new Uint8Array(count * 4);
	const detail = new Uint8Array(count * 4);
	for (let row = 0; row < size; row++) {
		for (let col = 0; col < size; col++) {
			const index = row * size + col;
			const px = index * 4;
			const luma = lightness[index];
			const broad =
				(lightness[row * size + Math.max(0, col - 3)] +
					lightness[row * size + Math.min(size - 1, col + 3)] +
					lightness[Math.max(0, row - 3) * size + col] +
					lightness[Math.min(size - 1, row + 3) * size + col]) /
				4;
			const micro = luma - broad;
			const chroma = source[px + 1] - source[px + 2];
			const damp =
				THREE.MathUtils.smoothstep(average - broad, 1, 30) *
				(1 - THREE.MathUtils.smoothstep(chroma, 1, 13));
			color[px] = byte(source[px] * exposure);
			color[px + 1] = byte(source[px + 1] * exposure);
			color[px + 2] = byte(source[px + 2] * exposure);
			color[px + 3] = 255;
			// Red feeds the bump map and green feeds roughness. The channels share one texture.
			detail[px] = byte(131 + micro * 2.4 + (luma - average) * 0.23);
			detail[px + 1] = byte(234 - damp * 136 + Math.abs(micro) * 0.33);
			detail[px + 3] = 255;
		}
	}
	return { color, detail, size };
}

function loadSlate() {
	sample ??= new Promise<StoneSample | null>((resolve) => {
		const image = new Image();
		image.onload = () => {
			try {
				const canvas = document.createElement("canvas");
				canvas.width = canvas.height = size;
				const ctx = canvas.getContext("2d", { willReadFrequently: true });
				if (!ctx) return resolve(null);
				ctx.drawImage(image, 0, 0, size, size);
				resolve(
					buildStoneSample(ctx.getImageData(0, 0, size, size).data, size),
				);
			} catch {
				resolve(null);
			}
		};
		image.onerror = () => resolve(null);
		image.src = slateImage;
	});
	return sample;
}

export function studioStoneSurface(onReady?: () => void) {
	const map = studioInteriorGrain("stone");
	const packed = new THREE.DataTexture(
		new Uint8Array([131, 250, 0, 255]),
		1,
		1,
		THREE.RGBAFormat,
	);
	packed.generateMipmaps = true;
	packed.minFilter = THREE.LinearMipmapLinearFilter;
	packed.magFilter = THREE.LinearFilter;
	packed.anisotropy = 4;
	packed.needsUpdate = true;
	let disposed = false;
	if (onReady && typeof Image !== "undefined") {
		void loadSlate().then((slate) => {
			if (!slate || disposed) return;
			// O WebGL já pode ter reservado 128×128 e 1×1 para a primeira pintura.
			// Libere essas alocações antes de subir a ardósia no tamanho definitivo.
			// Os materiais continuam apontando para as mesmas texturas do Three.
			map.dispose();
			packed.dispose();
			map.image = { data: slate.color, width: slate.size, height: slate.size };
			packed.image = {
				data: slate.detail,
				width: slate.size,
				height: slate.size,
			};
			map.needsUpdate = packed.needsUpdate = true;
			onReady();
		});
	}
	return {
		map,
		bumpMap: packed,
		roughnessMap: packed,
		dispose() {
			disposed = true;
			map.dispose();
			packed.dispose();
		},
	};
}
