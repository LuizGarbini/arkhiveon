import * as THREE from "three";
import { STUDIO_WATER_SCALE } from "@/lib/vtt/studio-water";
import type { LightLevel } from "@/lib/vtt/vision";
import type { WallPoint } from "@/lib/vtt/walls";
import type { StudioTableScene } from "./studio-table-model";

type PoolTable = Pick<
	StudioTableScene,
	"width" | "height" | "top" | "bottom" | "cell" | "water"
>;

/** Casas de água, uma amostra por casa, com uma casa de folga em volta. */
export function studioPoolMask({
	width,
	height,
	top,
	bottom,
	cell,
	water,
}: PoolTable) {
	const columns = Math.round(width / cell) + 2;
	const rows = Math.round((bottom - top) / cell) + 2;
	const mask = new Uint8Array(columns * rows);
	for (const [left, up, right, down] of water ?? []) {
		const col = (value: number) =>
			Math.round(((value / STUDIO_WATER_SCALE) * width) / cell);
		const row = (value: number) =>
			Math.round(((value / STUDIO_WATER_SCALE) * height - top) / cell);
		for (let r = Math.max(0, row(up)); r < Math.min(rows - 2, row(down)); r++)
			for (
				let c = Math.max(0, col(left));
				c < Math.min(columns - 2, col(right));
				c++
			)
				mask[(r + 1) * columns + c + 1] = 255;
	}
	return { columns, rows, mask };
}

/**
 * Poça de gruta. A planta guarda a água em casas quadradas. Aqui a margem é
 * arredondada e irregular, e cobre os cantos retos pintados no piso.
 */
export function mountStudioPool(
	scene: THREE.Scene,
	table: PoolTable,
	project: (point: WallPoint) => THREE.Vector3,
) {
	const { columns, rows, mask } = studioPoolMask(table);
	const positions: number[] = [];
	const uv: number[] = [];
	const wet = (col: number, row: number) =>
		col >= 0 &&
		row >= 0 &&
		col < columns &&
		row < rows &&
		mask[row * columns + col] > 0;
	for (let row = 0; row < rows; row++)
		for (let col = 0; col < columns; col++) {
			let near = false;
			for (let dy = -1; dy <= 1; dy++)
				for (let dx = -1; dx <= 1; dx++) near ||= wet(col + dx, row + dy);
			if (!near) continue;
			for (const [dx, dy] of [
				[0, 0],
				[0, 1],
				[1, 0],
				[1, 0],
				[0, 1],
				[1, 1],
			]) {
				const point = project({
					x: (col - 1 + dx) * table.cell,
					y: table.top + (row - 1 + dy) * table.cell,
				});
				positions.push(point.x, 0.02, point.z);
				uv.push((col + dx) / columns, (row + dy) / rows);
			}
		}
	if (!positions.length) return null;
	const texture = new THREE.DataTexture(
		mask,
		columns,
		rows,
		THREE.RedFormat,
		THREE.UnsignedByteType,
	);
	texture.unpackAlignment = 1;
	texture.magFilter = texture.minFilter = THREE.LinearFilter;
	texture.needsUpdate = true;
	const geometry = new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
	geometry.computeBoundingBox();
	const material = new THREE.ShaderMaterial({
		uniforms: {
			elapsed: { value: 0 },
			strength: { value: 1 },
			pool: { value: texture },
			cells: { value: new THREE.Vector2(columns, rows) },
		},
		transparent: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
			uniform vec2 cells;
			varying vec2 vPool;
			varying vec2 vCell;
			void main() {
				vPool = uv;
				vCell = uv * cells;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform sampler2D pool;
			uniform float elapsed;
			uniform float strength;
			varying vec2 vPool;
			varying vec2 vCell;
			float hash(vec2 p) {
				vec3 v = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
				v += dot(v, v.yzx + 33.33);
				return fract((v.x + v.y) * v.z);
			}
			float valueNoise(vec2 p) {
				vec2 i = floor(p);
				vec2 f = fract(p);
				f = f * f * (3.0 - 2.0 * f);
				return mix(
					mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
					mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y
				);
			}
			float web(vec2 p, float t) {
				vec2 i = floor(p);
				vec2 f = fract(p);
				float first = 8.0;
				float second = 8.0;
				for (int y = -1; y <= 1; y++)
					for (int x = -1; x <= 1; x++) {
						vec2 cell = vec2(float(x), float(y));
						float seed = hash(i + cell);
						vec2 point = cell + 0.5 + 0.38 * sin(t + 6.2831 * vec2(seed, fract(seed * 7.31)));
						float gap = length(point - f);
						if (gap < first) { second = first; first = gap; }
						else second = min(second, gap);
					}
				return 1.0 - smoothstep(0.0, 0.34, second - first);
			}
			void main() {
				vec2 p = vCell;
				float shore = sin(p.x * 3.1 + sin(p.y * 2.3) * 1.4) * sin(p.y * 2.7 - p.x * 1.1);
				float depth = texture2D(pool, vPool).r + shore * 0.045;
				float cover = smoothstep(0.13, 0.2, depth);
				if (cover <= 0.0) discard;
				float t = elapsed;
				// A distância à borda de células móveis desenha a malha de luz no fundo.
				vec2 drift = vec2(valueNoise(p * 0.9 + t * 0.07), valueNoise(p * 0.9 + 7.3 - t * 0.06)) - 0.5;
				float caustic = web(p * 1.5 + drift * 1.1, t * 0.42) * web(p * 2.3 - drift + 4.1, t * 0.31);
				float deep = smoothstep(0.2, 0.9, depth);
				float bed = valueNoise(p * 2.1) * 0.6 + valueNoise(p * 6.3) * 0.4;
				vec3 shallow = vec3(0.05, 0.105, 0.088) * (0.55 + bed * 0.8);
				vec3 color = mix(shallow, vec3(0.003, 0.022, 0.032), deep);
				color += caustic * mix(vec3(0.1, 0.2, 0.16), vec3(0.01, 0.052, 0.056), deep);
				// Reflexo rasteiro: faixas largas que deslizam com a ondulação.
				vec2 slope = vec2(
					valueNoise(p * 1.7 + vec2(t * 0.16, 0.0) + 0.12) - valueNoise(p * 1.7 + vec2(t * 0.16, 0.0)),
					valueNoise(p * 1.7 + vec2(0.0, t * 0.13) + 0.12) - valueNoise(p * 1.7 + vec2(0.0, t * 0.13))
				);
				float glint = smoothstep(0.07, 0.17, slope.x - slope.y * 0.6);
				color += glint * vec3(0.05, 0.08, 0.09);
				// A beira molhada clareia numa linha fina que vai e vem.
				float lap = 0.2 + 0.018 * sin(t * 0.9 + p.x * 2.3 + p.y * 1.7);
				float rim = smoothstep(0.13, lap, depth) * (1.0 - smoothstep(lap, lap + 0.035, depth));
				color += rim * vec3(0.03, 0.045, 0.04) * bed;
				gl_FragColor = vec4(color * strength, cover * mix(0.86, 0.97, deep));
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	const water = new THREE.Mesh(geometry, material);
	water.name = "studio-water";
	water.raycast = () => {};
	scene.add(water);
	return {
		setView(frustum: THREE.Frustum) {
			water.visible =
				geometry.boundingBox !== null &&
				frustum.intersectsBox(geometry.boundingBox);
		},
		get visible() {
			return water.visible;
		},
		tick(seconds: number) {
			if (water.visible) material.uniforms.elapsed.value = seconds;
		},
		updateLight(level: LightLevel) {
			material.uniforms.strength.value =
				level === "dark" ? 0.25 : level === "dim" ? 0.8 : 1;
		},
		dispose() {
			water.removeFromParent();
			geometry.dispose();
			material.dispose();
			texture.dispose();
		},
	};
}
