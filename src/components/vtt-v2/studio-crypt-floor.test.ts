import * as THREE from "three";
import { expect, it } from "vitest";
import { readStudioCryptFloor } from "@/lib/vtt/studio-crypt-floor";
import { mountStudioCryptFloor } from "./studio-crypt-floor";
import { studioCryptFloor } from "./studio-crypt-floor-layout";
import { createHouseDraft } from "./studio-house";
import { makeMap } from "./studio-model";

it("reproduz o acabamento e preserva portas, água e arte da imagem", () => {
	const map = {
		...makeMap("Cripta", 8, 6),
		finish: { style: "crypt" as const, seed: 19 },
		tiles: {
			"1,1": "floor",
			"1,2": "wall",
			"3,2": "door",
			"4,2": "water",
			"5,3": "floor",
			"6,4": "floor",
		} as const,
	};
	const prop = {
		id: "flat",
		name: "Arco",
		asset: "arch" as const,
		point: { x: 5.5 / 8, y: 3.5 / 6 },
		size: 0.5,
		angle: 45,
		visible: true,
		audience: "everyone" as const,
		layer: "objects" as const,
	};
	const floor = studioCryptFloor(map, [prop]);
	expect(
		floor?.cells.map(({ col, row, shaded }) => [col, row, shaded]),
	).toEqual([
		[1, 1, true],
		[6, 4, false],
	]);
	expect(studioCryptFloor(map, [prop])).toEqual(floor);
	expect(
		studioCryptFloor({ ...map, background: "map.webp" }, []),
	).toBeUndefined();
	expect(
		studioCryptFloor({ ...map, layers: { ...map.layers, ground: false } }, []),
	).toBeUndefined();
});

it("desenha as lajes num lote, abaixo da grade e fora do raycast", () => {
	const scene = new THREE.Scene();
	const renderer = mountStudioCryptFloor(
		scene,
		{
			columns: 5,
			rows: 4,
			cells: [{ col: 1, row: 2, shaded: true, variant: 0.5 }],
		},
		5,
		8,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		() => {},
	);
	const batch = scene.getObjectByName("studio-crypt-floor");
	if (!(batch instanceof THREE.InstancedMesh)) throw Error("Piso ausente.");
	expect(batch.count).toBe(3);
	expect(batch.castShadow).toBe(false);
	expect(batch.receiveShadow).toBe(true);
	const matrix = new THREE.Matrix4();
	for (let i = 0; i < batch.count; i++) {
		batch.getMatrixAt(i, matrix);
		const top = new THREE.Vector3(0, 0.5, 0).applyMatrix4(matrix);
		expect(top.y).toBeGreaterThan(0);
		expect(top.y).toBeLessThan(0.04);
		expect(top.x).toBeGreaterThan(1);
		expect(top.x).toBeLessThan(2);
		expect(top.z).toBeGreaterThan(4);
		expect(top.z).toBeLessThan(6);
	}
	const ray = new THREE.Raycaster(
		new THREE.Vector3(1.5, 1, 2.25),
		new THREE.Vector3(0, -1, 0),
	);
	expect(ray.intersectObject(batch)).toEqual([]);
	renderer.dispose();
	expect(scene.children).toHaveLength(0);
});

it("envia as tábuas das casas no acabamento publicado e deixa áreas de água no mapa plano", () => {
	const house = createHouseDraft(4, 23);
	const floor = studioCryptFloor(house, []);
	if (!floor) throw Error("Casa sem assoalho");
	expect(floor.cells).toHaveLength(
		Object.values(house.tiles).filter((tile) => tile === "wood").length,
	);
	expect(
		floor.cells.every(
			({ col, row, wood }) => wood && house.tiles[`${col},${row}`] === "wood",
		),
	).toBe(true);
	expect(readStudioCryptFloor(JSON.parse(JSON.stringify(floor)))).toEqual(
		floor,
	);
	expect(
		readStudioCryptFloor({
			...floor,
			cells: [{ ...floor.cells[0], wood: "wood" }],
		}),
	).toBeUndefined();
	expect(
		studioCryptFloor(
			{ ...house, tiles: { ...house.tiles, "0,0": "water" } },
			[],
		),
	).toBeUndefined();
});

it("desenha tábuas com juntas desencontradas em um lote e preserva um vão no piso", () => {
	const scene = new THREE.Scene();
	const floor = mountStudioCryptFloor(
		scene,
		{
			columns: 2,
			rows: 5,
			cells: [0, 1, 2, 4].map((row) => ({
				col: 0,
				row,
				wood: true,
				shaded: false,
				variant: 0.4,
			})),
		},
		2,
		5,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		() => {},
	);
	const batch = scene.getObjectByName("studio-timber-floor");
	if (
		!(batch instanceof THREE.InstancedMesh) ||
		!(batch.material instanceof THREE.MeshStandardMaterial)
	)
		throw Error("Assoalho sem geometria.");
	expect(batch.count).toBe(8);
	expect(batch.receiveShadow).toBe(true);
	const matrix = new THREE.Matrix4();
	const pieces = Array.from({ length: batch.count }, (_, index) => {
		batch.getMatrixAt(index, matrix);
		const min = new THREE.Vector3(-0.5, -0.5, -0.5).applyMatrix4(matrix);
		const max = new THREE.Vector3(0.5, 0.5, 0.5).applyMatrix4(matrix);
		return { min, max };
	});
	expect(pieces.every(({ min, max }) => max.z < 3 || min.z > 4)).toBe(true);
	expect(new Set(pieces.map(({ max }) => Math.round(max.z)))).toEqual(
		new Set([1, 2, 3, 5]),
	);
	expect(pieces.every(({ max }) => max.y > 0 && max.y < 0.04)).toBe(true);
	floor.setGraphics(true);
	expect(batch.material.bumpMap?.format).toBe(THREE.RedFormat);
	expect(batch.material.bumpMap).not.toBe(batch.material.map);
	floor.setGraphics(false);
	expect(batch.material.bumpMap).toBeNull();
	floor.dispose();
	expect(scene.children).toHaveLength(0);
});
