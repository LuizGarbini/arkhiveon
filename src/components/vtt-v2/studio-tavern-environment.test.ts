import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { createTavernTable } from "./studio-table-model";
import { mountTavernEnvironment } from "./studio-tavern-environment";
import { tavernGlazing } from "./studio-tavern-light";

vi.mock("./harbor-materials", () => ({
	glowTexture: () => new THREE.Texture(),
	masonryTexture: () => new THREE.Texture(),
}));

vi.mock("./studio-tavern-light", async (original) => ({
	...(await original<typeof import("./studio-tavern-light")>()),
	tavernFloorLight: () => new THREE.Texture(),
	leadedGlass: () => new THREE.Texture(),
}));
vi.mock("./studio-tavern-textiles", () => ({
	createTavernRugTexture: () => new THREE.Texture(),
}));

it("ilumina o salão a partir da lareira e mantém a luz das velas junto de cada mesa", () => {
	const scene = new THREE.Scene();
	const table = createTavernTable();
	const wallCount = table.walls.length;
	table.walls.push({
		id: "tavern-window",
		sceneId: "studio-table",
		kind: "window",
		x1: 120,
		y1: 180,
		x2: 200,
		y2: 180,
	});
	const dispose = vi.fn();
	const mount = vi.fn(() => ({
		update: (seconds: number) => ({ heat: seconds / 2, drift: 0, stretch: 0 }),
		dispose,
	}));
	const environment = mountTavernEnvironment(
		scene,
		table,
		({ x, y }) => new THREE.Vector3(x / table.cell, 0, y / table.cell),
		{ mount, dispose: vi.fn() },
	);
	expect(environment.cutawayWalls).toHaveLength(wallCount);
	const furniture = scene.children[0].children.filter(
		(object): object is THREE.InstancedMesh =>
			object instanceof THREE.InstancedMesh &&
			object.name === "tavern-fixed-furniture",
	);
	expect(furniture.length).toBeGreaterThan(0);
	expect(furniture.length).toBeLessThan(30);
	expect(furniture.reduce((sum, mesh) => sum + mesh.count, 0)).toBeGreaterThan(
		100,
	);
	const lid = scene.getObjectByName("tavern-discovery-lid");
	expect(lid?.children.length).toBeGreaterThan(0);
	environment.poseDiscovery(1);
	expect(lid?.rotation.x).toBeLessThan(-1);
	expect(
		lid?.children.every((part) => !(part instanceof THREE.InstancedMesh)),
	).toBe(true);

	const lights: THREE.PointLight[] = [];
	scene.traverse((object) => {
		if (object instanceof THREE.PointLight) lights.push(object);
	});
	expect(mount).toHaveBeenCalledTimes(6);
	const [hearth, ...candles] = lights;
	expect(hearth.distance).toBeGreaterThan(candles[0].distance * 2);
	expect(candles).toHaveLength(3);
	environment.update(0);
	const initial = lights.map(({ intensity }) => intensity);
	environment.update(1);
	expect(hearth.intensity).toBeGreaterThan(initial[0]);
	expect(candles[0].intensity).toBeGreaterThan(initial[1]);
	expect(hearth.intensity).toBeGreaterThan(candles[0].intensity * 5);
	environment.dispose();
	expect(dispose).toHaveBeenCalledTimes(6);
	expect(scene.children).toHaveLength(0);
});

it("encaixa os vitrais da estalagem no sentido das paredes e preserva aberturas do mestre", () => {
	const table = createTavernTable();
	const north = table.walls[0];
	const panes = tavernGlazing(north, table.cell);
	expect(panes).toHaveLength(3);
	const reversed = tavernGlazing(
		{ ...north, x1: north.x2, x2: north.x1 },
		table.cell,
	);
	expect(reversed.map((p) => p.x).reverse()).toEqual(panes.map((p) => p.x));
	expect(reversed.every((p) => p.side === -1)).toBe(true);
	expect(tavernGlazing({ ...north, kind: undefined }, table.cell)).toEqual(
		panes,
	);
	expect(tavernGlazing({ ...north, kind: "window" }, table.cell)).toHaveLength(
		0,
	);
	expect(tavernGlazing({ ...north, kind: "door" }, table.cell)).toHaveLength(0);
	expect(
		tavernGlazing({ ...north, y2: table.cell * 6 }, table.cell),
	).toHaveLength(0);
	expect(tavernGlazing({ ...north, x2: north.x1 }, table.cell)).toHaveLength(0);
	expect(
		table.walls
			.flatMap((w) => tavernGlazing(w, table.cell))
			.filter((p) => p.east),
	).toHaveLength(1);
});

it("mantém o tapete sob a grade, alterna relevo e libera os mapas ao sair", () => {
	const scene = new THREE.Scene();
	const table = createTavernTable();
	const environment = mountTavernEnvironment(
		scene,
		table,
		({ x, y }) => new THREE.Vector3(x / table.cell, 0, y / table.cell),
		{ mount: vi.fn(), dispose: vi.fn() },
	);
	const floor = scene.getObjectByName("tavern-oak-floor");
	const rug = scene.getObjectByName("tavern-woven-rug");
	if (!(floor instanceof THREE.InstancedMesh) || !(rug instanceof THREE.Mesh))
		throw Error("Piso ausente");
	expect(floor.geometry.index?.count).toBe(36);
	expect(floor.count).toBeGreaterThan(200);
	expect(rug.position.y).toBeGreaterThan(0.003);
	expect(rug.position.y).toBeLessThan(0.04);
	const relief = floor.material.bumpMap;
	expect(relief.format).toBe(THREE.RedFormat);
	const release = [relief, floor.material.map, rug.material.map].map((tex) =>
		vi.spyOn(tex, "dispose"),
	);
	environment.setGraphics(false);
	expect(floor.material.bumpMap).toBeNull();
	expect(rug.material.bumpMap).toBeNull();
	environment.setGraphics(true);
	expect(floor.material.bumpMap).toBe(relief);
	expect(rug.material.bumpMap).toBe(rug.material.map);
	environment.dispose();
	for (const spy of release) expect(spy).toHaveBeenCalledOnce();
});
