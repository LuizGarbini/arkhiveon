import * as THREE from "three";
import { expect, it } from "vitest";
import { createCryptAshlar } from "./studio-crypt-ashlar";

it.each([0.06, 0.09])(
	"fecha as 26 superfícies com 44 triângulos virados para fora (chanfro %s)",
	(bevel) => {
		const geometry = createCryptAshlar(bevel);
		const index = geometry.getIndex();
		if (!index) throw Error("Faltam os índices da alvenaria.");
		const positions = geometry.getAttribute("position");
		const normals = geometry.getAttribute("normal");
		const uv = geometry.getAttribute("uv");
		expect(positions.count).toBe(48);
		expect(index.count).toBe(44 * 3);
		geometry.computeBoundingBox();
		expect(geometry.boundingBox?.min.toArray()).toEqual([-0.5, -0.5, -0.5]);
		expect(geometry.boundingBox?.max.toArray()).toEqual([0.5, 0.5, 0.5]);
		const edges = new Set<string>();
		const vertexNormals = new Map<string, THREE.Vector3>();
		const patches = { face: 0, edge: 0, corner: 0 };
		for (let i = 0; i < index.count; i += 3) {
			const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
			const points = ids.map((id) =>
				new THREE.Vector3().fromBufferAttribute(positions, id),
			);
			const [a, b, c] = points;
			const normal = b.clone().sub(a).cross(c.clone().sub(a));
			expect(normal.dot(a)).toBeGreaterThan(0);
			normal.normalize();
			const axes = normal.toArray().filter((v) => Math.abs(v) > 0.00001).length;
			if (axes === 1) patches.face++;
			else if (axes === 2) patches.edge++;
			else patches.corner++;
			const [s, t, u] = ids.map(
				(id) => new THREE.Vector2(uv.getX(id), uv.getY(id)),
			);
			expect(t.sub(s).cross(u.sub(s))).toBeGreaterThan(0);
			for (const [j, id] of ids.entries()) {
				const point = points[j];
				const key = point.toArray().join(",");
				const next = points[(j + 1) % 3].toArray().join(",");
				const edge = `${key}>${next}`;
				expect(edges.has(edge)).toBe(false);
				edges.add(edge);
				const n = new THREE.Vector3().fromBufferAttribute(normals, id);
				expect(n.length()).toBeCloseTo(1);
				expect(n.dot(normal)).toBeGreaterThan(0.5);
				if (axes === 1) expect(n.dot(normal)).toBeCloseTo(1);
				const previous = vertexNormals.get(key);
				if (previous) expect(n.distanceTo(previous)).toBe(0);
				vertexNormals.set(key, n);
			}
		}
		expect(patches).toEqual({ face: 12, edge: 24, corner: 8 });
		expect(vertexNormals.size).toBe(24);
		for (const edge of edges) {
			const [start, end] = edge.split(">");
			expect(edges.has(`${end}>${start}`)).toBe(true);
		}
		geometry.dispose();
	},
);

it("mantém o corte na medida e a orientação das UVs do topo e da face frontal", () => {
	const geometry = createCryptAshlar(0.09);
	const stone = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
	function hit(x: number, y: number, z: number, dy: number, dz: number) {
		const ray = new THREE.Raycaster(
			new THREE.Vector3(x, y, z),
			new THREE.Vector3(0, dy, dz),
		);
		return ray.intersectObject(stone)[0];
	}
	const top = hit(0.1, 1, 0.2, -1, 0);
	expect(top.uv?.x).toBeCloseTo(0.6);
	expect(top.uv?.y).toBeCloseTo(0.3);
	const front = hit(-0.2, 0.1, 1, 0, -1);
	expect(front.uv?.x).toBeCloseTo(0.3);
	expect(front.uv?.y).toBeCloseTo(0.6);
	const bevel = hit(0.47, 1, -0.2, -1, 0);
	expect(bevel.point.y).toBeCloseTo(0.44);
	expect(bevel.uv?.x).toBeCloseTo(0.97);
	expect(bevel.uv?.y).toBeCloseTo(0.7);
	geometry.dispose();
	stone.material.dispose();
});
