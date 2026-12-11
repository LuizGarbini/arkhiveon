import * as THREE from "three";
import { expect, it } from "vitest";
import { mountStudioFurniture } from "./studio-furniture";

it("abre apenas a tampa do baú indicado e mantém o resto do mobiliário imóvel", () => {
	const scene = new THREE.Scene();
	const left = { x: 3, y: 4 };
	const right = { x: 8, y: 7 };
	const furniture = mountStudioFurniture(
		scene,
		[
			{ kind: "chest", size: 1, angle: 0, point: left },
			{ kind: "chest", size: 1, angle: 90, point: right },
			{ kind: "altar", size: 1, angle: 0, point: { x: 1, y: 2 } },
		],
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	const batches = scene.children.filter(
		(item) => item instanceof THREE.InstancedMesh,
	);
	const lid = batches.find(({ name }) => name === "studio-chest-lids");
	const body = batches.find(({ name }) => !name);
	if (!lid || !body) throw new Error("Mobiliário sem geometria");
	const matrix = new THREE.Matrix4();
	const position = (mesh: THREE.InstancedMesh, index: number) => {
		mesh.getMatrixAt(index, matrix);
		return new THREE.Vector3().setFromMatrixPosition(matrix);
	};
	const closedLid = position(lid, 0);
	const otherLid = position(lid, 2);
	const base = position(body, 0);
	furniture.setOpenChests([left], 100, true);
	expect(furniture.animating).toBe(true);
	furniture.tick(195);
	const partial = position(lid, 0);
	expect(partial.y).toBeGreaterThan(closedLid.y);
	furniture.tick(290);
	expect(furniture.animating).toBe(false);
	expect(position(lid, 0).y).toBeGreaterThan(partial.y);
	expect(position(lid, 2)).toEqual(otherLid);
	expect(position(body, 0)).toEqual(base);
	furniture.setOpenChests([left, right], 300, false);
	expect(position(lid, 2).y).toBeGreaterThan(otherLid.y);
	expect(furniture.animating).toBe(false);
	furniture.dispose();
	expect(scene.children).toHaveLength(0);
});

it("renderiza seis degraus em alturas progressivas acima da planta 3D", () => {
	const scene = new THREE.Scene();
	const stairs = mountStudioFurniture(
		scene,
		[{ kind: "stone-stair", size: 1, angle: 0, point: { x: 3, y: 4 } }],
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	const model = scene.children.find(
		(item): item is THREE.InstancedMesh =>
			item instanceof THREE.InstancedMesh && item.count === 18,
	);
	if (!model) throw new Error("Escada sem geometria 3D");
	const matrix = new THREE.Matrix4();
	const position = new THREE.Vector3();
	const stepHeights = Array.from({ length: 6 }, (_, index) => {
		model.getMatrixAt(index, matrix);
		return position.setFromMatrixPosition(matrix).y;
	});
	expect(stepHeights).toEqual([...stepHeights].sort((a, b) => b - a));
	expect(new Set(stepHeights).size).toBe(6);
	expect(model.castShadow).toBe(true);
	stairs.dispose();
	expect(scene.children).toHaveLength(0);
});
