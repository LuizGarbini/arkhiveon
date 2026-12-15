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
			void main() {
				vec2 p = vCell;
				float shore = sin(p.x * 3.1 + sin(p.y * 2.3) * 1.4) * sin(p.y * 2.7 - p.x * 1.1);
				float depth = texture2D(pool, vPool).r + shore * 0.045;
				float cover = smoothstep(0.13, 0.2, depth);
				if (cover <= 0.0) discard;
				float t = elapsed;
				// Duas ondas cruzadas formam a malha de luz que dança no fundo.
				vec2 q = p * 2.4 + vec2(sin(p.y * 1.7 + t * 0.5), sin(p.x * 1.9 - t * 0.42)) * 0.7;
				float web = abs(sin(q.x + t * 0.36) + sin(q.y - t * 0.31) + sin((q.x + q.y) * 0.7 + t * 0.22));
				float caustic = pow(1.0 - min(1.0, web), 5.0);
				float deep = smoothstep(0.22, 0.95, depth);
				vec3 color = mix(vec3(0.026, 0.072, 0.066), vec3(0.004, 0.019, 0.028), deep);
				color += caustic * mix(vec3(0.04, 0.1, 0.085), vec3(0.012, 0.05, 0.052), deep);
				float rim = smoothstep(0.13, 0.2, depth) * (1.0 - smoothstep(0.2, 0.3, depth));
				color += rim * vec3(0.026, 0.05, 0.044) * (0.75 + 0.25 * sin(t * 1.1 + p.x * 4.0));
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
