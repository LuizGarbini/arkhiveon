import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { WallPoint } from "@/lib/vtt/walls";
import { mountStudioBoardWalls } from "./studio-board-walls";
import { studioMapWalls } from "./studio-campaign-geometry";
import { mountCryptEnvironment } from "./studio-crypt-environment";
import { studioCryptFloor } from "./studio-crypt-floor-layout";
import { mountCryptReliefs, stoneInterior } from "./studio-crypt-relief";
import { createDungeonDraft } from "./studio-dungeon";
import { createCryptTable } from "./studio-table-model";
import { createStudioWallCutaway } from "./studio-wall-cutaway";

vi.mock("./harbor-materials", () => ({
	glowTexture: () => new THREE.Texture(),
}));

function crypt() {
	const scene = new THREE.Scene();
	const table = createCryptTable();
	const environment = mountCryptEnvironment(
		scene,
		table,
		({ x, y }) => new THREE.Vector3(x / table.cell, 0, y / table.cell),
		{ mount: vi.fn(), dispose: vi.fn() },
	);
	return { scene, environment, cell: table.cell };
}
function instances(root: THREE.Object3D, name: string) {
	const batch = root.getObjectByName(name);
	if (!(batch instanceof THREE.InstancedMesh)) throw Error(name);
	return batch;
}

it("recolhe a rosácea e a luz com a parede ou uma arandela e libera seus recursos", () => {
	const { scene, environment, cell } = crypt();
	const rose = scene.getObjectByName("crypt-rose");
	const light = scene.getObjectByName("crypt-rose-light");
	const arches = instances(scene, "crypt-lancets");
	if (!(rose instanceof THREE.Mesh && light instanceof THREE.PointLight))
		throw Error("Rosácea incompleta");
	expect(rose.position.x).toBeCloseTo(17.2);
	expect(rose.position.z).toBeCloseTo(3.182);
	const brightness = light.intensity;
	expect(brightness).toBeGreaterThan(0);
	const sconce = [{ x: 17.2 * cell, y: 3.2 * cell }];
	expect(environment.updateSconces(sconce)).toBe(true);
	expect(rose.visible).toBe(false);
	expect(light.intensity).toBe(0);
	expect(environment.updateSconces(sconce)).toBe(false);
	for (const wall of environment.cutawayWalls) wall.applyHeight(0.22);
	expect(arches.visible).toBe(false);
	expect(environment.updateSconces([])).toBe(true);
	expect(rose.visible).toBe(false);
	expect(light.intensity).toBe(0);
	for (const wall of environment.cutawayWalls) wall.applyHeight(1);
	expect(arches.visible).toBe(true);
	expect(rose.visible).toBe(true);
	expect(light.intensity).toBe(brightness);
	scene.updateMatrixWorld();
	const ray = new THREE.Raycaster(
		rose.position.clone().setZ(5),
		new THREE.Vector3(0, 0, -1),
	);
	expect(ray.intersectObject(rose)).toHaveLength(0);
	const dispose = [
		rose.geometry,
		rose.material,
		light,
		arches,
		arches.geometry,
	].map((item) => vi.spyOn(item, "dispose"));
	environment.dispose();
	for (const spy of dispose) expect(spy).toHaveBeenCalledOnce();
	expect(scene.children).toHaveLength(0);
});

it("agrupa as peças estáticas mantendo a tampa da descoberta e as portas livres", () => {
	const { scene, environment } = crypt();
	const groups = scene.getObjectsByProperty("name", "crypt-fixtures");
	expect(groups.length).toBeGreaterThan(0);
	expect(groups.length).toBeLessThanOrEqual(10);
	expect(
		groups.reduce(
			(sum, g) => sum + (g instanceof THREE.InstancedMesh ? g.count : 0),
			0,
		),
	).toBeGreaterThan(100);
	expect(instances(scene, "crypt-contact").count).toBe(9);
	const lid = scene.getObjectByName("crypt-discovery-lid");
	expect(lid?.children.length).toBeGreaterThan(0);
	expect(environment.doors.size).toBeGreaterThan(0);
	for (const door of environment.doors.values())
		expect(door.children.length).toBeGreaterThan(0);
	environment.poseDiscovery(0.5);
	expect(lid?.position.z).toBeCloseTo(0.32);
	expect(lid?.position.y).toBeGreaterThan(0);
	environment.poseDiscovery(0);
	expect(lid?.position.z).toBe(0);
	environment.dispose();
});

it("só decora os vãos de alvenaria com piso de pedra dos lados permitidos", () => {
	const group = new THREE.Group();
	const texture = new THREE.Texture();
	const panel = {
		angle: 0,
		center: new THREE.Vector3(),
		width: 3,
		height: 1.6,
		depth: 0.25,
		applyHeight: vi.fn(),
	};
	const samples = [
		{ ...panel, kind: "window" as const },
		{ ...panel, kind: "door" as const },
		{ ...panel, width: 2 },
	];
	const options = { cell: 1, interior: (_x: number, z: number) => z > 0 };
	expect(mountCryptReliefs(group, samples, 1, texture, options)).toBeNull();
	expect(
		mountCryptReliefs(group, [panel], 1, texture, {
			...options,
			fixedSconces: [new THREE.Vector3(0, 0, 0.2)],
		}),
	).toBeNull();
	const mounted = mountCryptReliefs(group, [panel], 1, texture, options);
	const batch = instances(group, "crypt-lancets");
	expect(batch.count).toBe(1);
	expect(mounted?.updateSconces([new THREE.Vector3(0, 0, -0.2)])).toBe(false);
	expect(mounted?.updateSconces([new THREE.Vector3(0, 0, 0.2)])).toBe(true);
	expect(batch.visible).toBe(false);
	mounted?.dispose();
	expect(group.children).toHaveLength(0);
	texture.dispose();
	const inside = stoneInterior(
		{
			rows: 1,
			columns: 2,
			cells: [
				{ col: 0, row: 0, variant: 0, shaded: false },
				{ col: 1, row: 0, variant: 1, shaded: false, wood: true },
			],
		},
		2,
		1,
		({ x, y }) => new THREE.Vector3(x - 1, 0, y - 0.5),
	);
	expect(inside(-0.5, 0)).toBe(true);
	expect(inside(0.5, 0)).toBe(false);
	expect(inside(-0.5, 0.6)).toBe(false);
});

it("reavalia arandelas e altura das paredes na masmorra gerada sem alterar a geometria de jogo", () => {
	const map = createDungeonDraft("crypt", 6, 23);
	const layout = studioCryptFloor(map, []);
	if (!layout) throw Error("Mapa sem piso");
	const scene = new THREE.Scene();
	const walls = studioMapWalls(map, map.width, map.height).map((w, i) => ({
		...w,
		id: String(i),
		sceneId: "draft",
	}));
	const before = structuredClone(walls);
	const project = ({ x, y }: WallPoint) => new THREE.Vector3(x, 0, y);
	const inside = stoneInterior(layout, map.width, map.height, project);
	const mounted = mountStudioBoardWalls(
		scene,
		walls,
		project,
		1,
		false,
		undefined,
		"crypt",
		inside,
	);
	const batch = instances(scene, "crypt-lancets");
	expect(batch.count).toBeGreaterThan(18);
	expect(batch.count).toBeLessThanOrEqual(48);
	const matrix = new THREE.Matrix4();
	for (let i = 0; i < batch.count; i++) {
		batch.getMatrixAt(i, matrix);
		const front = new THREE.Vector3(0, 0, 0.765).applyMatrix4(matrix);
		expect(inside(front.x, front.z)).toBe(true);
	}
	batch.getMatrixAt(0, matrix);
	const origin = new THREE.Vector3().setFromMatrixPosition(matrix);
	const lights = [{ x: origin.x, y: origin.z }];
	expect(mounted.updateSconces(lights)).toBe(true);
	expect(mounted.updateSconces(lights)).toBe(false);
	const hidden = new THREE.Matrix4();
	batch.getMatrixAt(0, hidden);
	expect(hidden.getMaxScaleOnAxis()).toBeLessThan(0.001);
	for (const panel of mounted.cutawayWalls) panel.applyHeight(0.22);
	expect(batch.visible).toBe(false);
	mounted.updateSconces([]);
	expect(batch.visible).toBe(false);
	for (const panel of mounted.cutawayWalls) panel.applyHeight(1);
	batch.getMatrixAt(0, hidden);
	expect(hidden.equals(matrix)).toBe(true);
	expect(batch.visible).toBe(true);
	expect(walls).toEqual(before);
	mounted.dispose();
	expect(scene.children).toHaveLength(0);
});

it("mantém o mosaico no modo leve, desligando o relevo sem reconstruir o piso", () => {
	const { scene, environment } = crypt();
	const mosaic = scene.getObjectByName("crypt-inlay");
	if (!(mosaic instanceof THREE.Mesh)) throw Error("Mosaico ausente");
	const floor = scene
		.getObjectsByProperty("type", "Mesh")
		.find(
			(node) =>
				node instanceof THREE.InstancedMesh &&
				node.material.name === "crypt-floor-slate",
		);
	if (!(floor instanceof THREE.InstancedMesh)) throw Error("Piso ausente");
	const original = floor.material.bumpMap;
	expect(original).toBeInstanceOf(THREE.Texture);
	const geometry = mosaic.geometry;
	expect(geometry.index.count / 3).toBeLessThan(10_000);
	geometry.computeBoundingBox();
	expect(geometry.boundingBox.min.y).toBeGreaterThan(0.0465);
	expect(geometry.boundingBox.max.y).toBeLessThan(0.065);
	const ray = new THREE.Raycaster(
		new THREE.Vector3(17, 4, 8),
		new THREE.Vector3(0, -1, 0),
	);
	expect(ray.intersectObject(mosaic)).toHaveLength(0);
	const release = vi.spyOn(geometry, "dispose");
	environment.setGraphics(false);
	expect(floor.material.bumpMap).toBeNull();
	expect(mosaic.visible).toBe(true);
	environment.setGraphics(true);
	expect(floor.material.bumpMap).toBe(original);
	expect(mosaic.geometry).toBe(geometry);
	environment.dispose();
	expect(release).toHaveBeenCalledOnce();
});

it("baixa apenas os pilares que encobrem miniaturas e restaura os lotes ao girar", () => {
	const { scene, environment } = crypt();
	const controller = createStudioWallCutaway(environment.cutawayWalls);
	const columns = environment.cutawayWalls.filter(
		(panel) => panel.kind === "pillar",
	);
	expect(columns).toHaveLength(4);
	const groups = scene.getObjectsByProperty("name", "crypt-fixtures");
	const heights = () => {
		scene.updateMatrixWorld(true);
		return columns.map(({ center }) => {
			const ray = new THREE.Raycaster(
				center.clone().setY(4),
				new THREE.Vector3(0, -1, 0),
			);
			return ray.intersectObjects(groups, false)[0].point.y;
		});
	};
	const reference = heights();
	for (const y of reference) expect(y).toBeCloseTo(2, 1);
	expect(controller.wallMount(columns[0].center, 0.3)).toBeUndefined();
	// O centro passa ao lado do pilar, mas a borda do pedestal fica atrás.
	const visible = [new THREE.Vector3(15.72, 0.195, 8)];
	controller.aim(new THREE.Vector3(0, 0.33, 1).normalize(), visible);
	controller.tick(0, false);
	controller.tick(90, false);
	expect(heights()[1]).toBeCloseTo(1.05, 1);
	controller.tick(180, false);
	const south = heights();
	expect(south[1]).toBeLessThan(0.12);
	expect(south[0]).toBe(reference[0]);
	expect(south.slice(2)).toEqual(reference.slice(2));
	controller.aim(new THREE.Vector3(0, 0.33, -1).normalize(), visible);
	controller.tick(210, true);
	const north = heights();
	expect(north[0]).toBeLessThan(0.12);
	expect(north[1]).toBe(reference[1]);
	controller.aim(new THREE.Vector3(0, 1, 0), [], true);
	controller.tick(240, true);
	for (const y of heights()) expect(y).toBeLessThan(0.12);
	controller.aim(new THREE.Vector3(0, 1, 0), []);
	controller.tick(260, true);
	expect(heights()).toEqual(reference);
	expect(
		scene.getObjectsByProperty("name", "crypt-fixtures").map((o) => o.id),
	).toEqual(groups.map((o) => o.id));
	environment.dispose();
});
