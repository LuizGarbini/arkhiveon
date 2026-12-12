import * as THREE from "three";
import { expect, it } from "vitest";
import { mountStudioCryptFloor } from "./studio-crypt-floor";
import { studioCryptFloor } from "./studio-crypt-floor-layout";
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
