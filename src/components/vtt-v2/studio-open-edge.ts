import * as THREE from "three";
import { studioHaze } from "./studio-haze";
import type { StudioTableScene } from "./studio-table-model";

const density = 4;
/** Largura da bruma, em casas, para dentro da beira do mapa. */
const reach = 1.5;

/** Distância, em casas, de cada ponto do piso até onde o mapa termina. */
export function studioEdgeDistance(
	paved: readonly { col: number; row: number }[],
	columns: number,
	rows: number,
) {
	const covered = new Set(paved.map(({ col, row }) => row * columns + col));
	const open = (col: number, row: number) =>
		col < 0 ||
		row < 0 ||
		col >= columns ||
		row >= rows ||
		!covered.has(row * columns + col);
	const size = { width: columns * density, height: rows * density };
	const distance = new Float32Array(size.width * size.height);
	const span = Math.ceil(reach);
	for (const { col, row } of paved) {
		const voids: [number, number][] = [];
		for (let y = row - span; y <= row + span; y++)
			for (let x = col - span; x <= col + span; x++)
				if (open(x, y)) voids.push([x, y]);
		for (let v = 0; v < density; v++)
			for (let u = 0; u < density; u++) {
				const x = col + (u + 0.5) / density;
				const y = row + (v + 0.5) / density;
				let gap = reach;
				for (const [left, top] of voids)
					gap = Math.min(
						gap,
						Math.hypot(
							Math.max(left - x, 0, x - left - 1),
							Math.max(top - y, 0, y - top - 1),
						),
					);
				distance[(row * density + v) * size.width + col * density + u] = gap;
			}
	}
	return { ...size, distance };
}

/**
 * Ruas e cais não têm paredes em volta. Uma bruma baixa dissolve a beira do
 * piso no fundo, e o mapa deixa de terminar num corte reto.
 */
export function mountStudioOpenEdge(
	scene: THREE.Scene,
	table: Pick<StudioTableScene, "width" | "top" | "bottom" | "cell">,
	paved: readonly { col: number; row: number }[],
	{ width, depth }: { width: number; depth: number },
	background: THREE.Color,
) {
	const columns = Math.round(table.width / table.cell);
	const rows = Math.round((table.bottom - table.top) / table.cell);
	const field = studioEdgeDistance(paved, columns, rows);
	const pixels = Uint8Array.from(field.distance, (gap) =>
		Math.round((gap / reach) * 255),
	);
	const texture = new THREE.DataTexture(
		pixels,
		field.width,
		field.height,
		THREE.RedFormat,
	);
	texture.unpackAlignment = 1;
	texture.magFilter = texture.minFilter = THREE.LinearFilter;
	texture.needsUpdate = true;
	const elapsed = { value: 0 };
	const unit = width / columns;
	// Uma casa a mais de cada lado. Vista de lado, a bruma não deixa um fio à mostra.
	const geometry = new THREE.PlaneGeometry(
		width + unit * 2,
		depth + unit * 2,
	).rotateX(-Math.PI / 2);
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: {
			elapsed,
			edge: { value: texture },
			span: { value: new THREE.Vector2(columns, rows) },
			tint: { value: background },
		},
		vertexShader: /* glsl */ `
			uniform vec2 span;
			varying vec2 vPlace;
			void main() {
				vPlace = (vec2(uv.x, 1.0 - uv.y) * (span + 2.0) - 1.0) / span;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform sampler2D edge;
			uniform vec2 span;
			uniform vec3 tint;
			uniform float elapsed;
			varying vec2 vPlace;
			${studioHaze}
			void main() {
				vec2 inside = step(vec2(0.0), vPlace) * step(vPlace, vec2(1.0));
				float gap = texture2D(edge, vPlace).r * inside.x * inside.y * ${reach.toFixed(1)};
				if (gap > ${(reach - 0.05).toFixed(2)}) discard;
				vec2 at = vPlace * span;
				float curl = haze(at * 0.9 + vec2(elapsed * 0.05, elapsed * 0.02)) - 0.5;
				curl += (haze(at * 2.7 - elapsed * 0.04) - 0.5) * 0.4;
				float cover = 1.0 - smoothstep(0.08, 1.3, gap + curl * 1.1 * smoothstep(0.0, 0.5, gap));
				gl_FragColor = vec4(tint, cover);
				#include <colorspace_fragment>
			}
		`,
	});
	const bank = new THREE.Mesh(geometry, material);
	bank.name = "studio-open-edge";
	bank.position.y = unit * 0.06;
	// Antes das marcas de jogo, que continuam nítidas na beira.
	bank.renderOrder = -1;
	bank.raycast = () => {};
	scene.add(bank);
	return {
		tick(seconds: number) {
			elapsed.value = seconds;
		},
		dispose() {
			bank.removeFromParent();
			geometry.dispose();
			material.dispose();
			texture.dispose();
		},
	};
}
