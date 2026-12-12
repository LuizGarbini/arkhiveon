import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { createTavernTable } from "./studio-table-model";
import { mountTavernEnvironment } from "./studio-tavern-environment";

vi.mock("./harbor-materials", () => ({
	glowTexture: () => new THREE.Texture(),
	masonryTexture: () => new THREE.Texture(),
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
