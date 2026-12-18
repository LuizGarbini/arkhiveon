import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioMoveRange = {
	centers: readonly WallPoint[];
	cell: number;
};

function rangeGeometry(
	{ centers, cell }: StudioMoveRange,
	project: (point: WallPoint) => THREE.Vector3,
) {
	// Índices relativos à primeira casa preservam o deslocamento fracionário da grade.
	const origin = centers[0];
	const tiles = new Map<string, { col: number; row: number }>();
	for (const point of centers) {
		const col = Math.round((point.x - origin.x) / cell);
		const row = Math.round((point.y - origin.y) / cell);
		tiles.set(`${col},${row}`, { col, row });
	}
	const positions: number[] = [];
	const uvs: number[] = [];
	const edges: number[] = [];
	const corners: number[] = [];
	const indices: number[] = [];
	for (const { col, row } of tiles.values()) {
		const joined = (x: number, y: number) =>
			Number(tiles.has(`${col + x},${row + y}`));
		const sides = [joined(-1, 0), joined(0, -1), joined(1, 0), joined(0, 1)];
		const diagonals = [
			joined(-1, -1),
			joined(1, -1),
			joined(1, 1),
			joined(-1, 1),
		];
		const i = positions.length / 3;
		for (const [u, v] of [
			[0, 0],
			[0, 1],
			[1, 1],
			[1, 0],
		]) {
			const p = project({
				x: origin.x + (col + u - 0.5) * cell,
				y: origin.y + (row + v - 0.5) * cell,
			});
			positions.push(p.x, 0.07, p.z);
			uvs.push(u, v);
			edges.push(...sides);
			corners.push(...diagonals);
		}
		indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
	}
	return new THREE.BufferGeometry()
		.setIndex(indices)
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2))
		.setAttribute("joinedEdges", new THREE.Uint8BufferAttribute(edges, 4))
		.setAttribute("joinedCorners", new THREE.Uint8BufferAttribute(corners, 4));
}

export function mountStudioMoveRange(
	scene: THREE.Scene,
	project: (point: WallPoint) => THREE.Vector3,
) {
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		toneMapped: false,
		uniforms: {
			tint: { value: new THREE.Color("hsl(179, 78%, 73%)") },
		},
		vertexShader: `
			attribute vec4 joinedEdges;
			attribute vec4 joinedCorners;
			varying vec4 edges;
			varying vec4 corners;
			varying vec2 tile;
			void main() {
				tile = uv;
				edges = joinedEdges;
				corners = joinedCorners;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: `
			uniform vec3 tint;
			varying vec4 edges;
			varying vec4 corners;
			varying vec2 tile;

			float nearest(vec4 d) { return min(min(d.x, d.y), min(d.z, d.w)); }
			void main() {
				// As casas vizinhas cancelam as arestas internas. A distância aos
				// cantos mantém o brilho contínuo nas reentrâncias da área.
				vec4 d = vec4(tile, 1.0 - tile);
				vec4 sq = d * d;
				float side = nearest(d + edges);
				float corner = sqrt(nearest(sq + sq.yzwx + corners));
				float rim = min(side, corner);
				float pixel = clamp(fwidth(rim), 0.001, 0.12);
				float width = max(0.035, pixel * 1.25);
				float line = 1.0 - smoothstep(width - pixel * 0.5, width + pixel * 0.5, rim);
				float glow = 1.0 - smoothstep(0.0, 0.32, rim);
				float alpha = 0.085 + glow * glow * 0.21 + line * 0.52;
				gl_FragColor = vec4(tint, alpha);
				#include <colorspace_fragment>
			}
		`,
	});
	const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
	mesh.name = "studio-move-range";
	mesh.visible = false;
	mesh.renderOrder = -1;
	mesh.raycast = () => {};
	scene.add(mesh);

	let previous: StudioMoveRange | null = null;
	return {
		update(range: StudioMoveRange | null) {
			if (range === previous) return;
			previous = range;
			mesh.visible = false;
			if (
				!range?.centers.length ||
				!Number.isFinite(range.cell) ||
				range.cell <= 0
			)
				return;
			const geometry = rangeGeometry(range, project);
			mesh.geometry.dispose();
			mesh.geometry = geometry;
			mesh.visible = true;
		},
		dispose() {
			mesh.removeFromParent();
			mesh.geometry.dispose();
			material.dispose();
		},
	};
}
