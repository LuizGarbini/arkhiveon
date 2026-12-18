import { Group, Mesh, Scene, ShaderMaterial, Texture, Vector3 } from "three";
import { expect, it } from "vitest";
import { blockingWalls, type VTTWall, type WallPoint } from "@/lib/vtt/walls";
import {
	mountStudioWindowLight,
	studioWindowLightFloor,
} from "./studio-window-light";

const window: VTTWall = {
	id: "window",
	sceneId: "inn",
	kind: "window",
	x1: 4,
	x2: 6,
	y1: 4,
	y2: 4,
};
const divider: VTTWall = {
	...window,
	id: "divider",
	kind: "door",
	x1: 0,
	x2: 10,
	y1: 6,
	y2: 6,
};
const direction = { x: 0, y: 1 };

it("recorta a projeção antes da primeira barreira e passa por portas abertas", () => {
	const end = (walls: VTTWall[]) => {
		const vertices = studioWindowLightFloor(
			window,
			blockingWalls(walls),
			direction,
			1,
			4,
		);
		return Math.max(...vertices.map(({ point }) => point.y));
	};
	expect(end([window, divider, { ...divider, id: "far", y1: 7, y2: 7 }])).toBe(
		6,
	);
	expect(end([window, { ...divider, isOpen: true }])).toBe(8);
	expect(studioWindowLightFloor(window, [], { x: 1, y: 0 }, 1, 4)).toEqual([]);
});

it("acende só com piso carregado e folha aberta e apaga em escuridão", () => {
	const scene = new Scene();
	const leaf = new Group();
	const fixtures = mountStudioWindowLight(
		scene,
		new Map([[window.id, [leaf, new Group()] as const]]),
		(point: WallPoint) => new Vector3(point.x, 0, point.y),
		{ width: 10, top: 0, bottom: 10 },
		1,
		1,
		new Vector3(0, 16, -8),
		false,
	);
	if (!fixtures) throw new Error("Janela sem projeção");
	fixtures.updateWalls([window]);
	const patch = scene.children[0]?.children[0];
	expect(patch?.visible).toBe(false);
	leaf.rotation.y = 1;
	fixtures.paint();
	expect(patch?.visible).toBe(false);
	const texture = new Texture();
	fixtures.setFloor(texture);
	fixtures.paint();
	expect(patch?.visible).toBe(true);
	fixtures.updateLight("dark");
	fixtures.paint();
	expect(patch?.visible).toBe(false);
	fixtures.updateLight("dim");
	fixtures.paint();
	expect(patch?.visible).toBe(true);
	leaf.rotation.y = 0;
	fixtures.paint();
	expect(patch?.visible).toBe(false);
	fixtures.dispose();
	expect(scene.children).toHaveLength(0);
	texture.dispose();
});

it("projeta o feixe acima do relevo em uma única malha, recortado pela barreira e pela névoa", () => {
	const scene = new Scene();
	const fixtures = mountStudioWindowLight(
		scene,
		new Map([[window.id, [new Group(), new Group()] as const]]),
		({ x, y }: WallPoint) => new Vector3(x - 5, 0, y - 7),
		{ width: 10, top: 2, bottom: 12 },
		1,
		1,
		new Vector3(0, 16, -8),
		true,
	);
	if (!fixtures) throw Error("Janela sem feixe.");
	fixtures.updateWalls([window, divider]);
	const root = scene.getObjectByName("studio-light-through-windows");
	const patch = root?.children[0];
	if (!(patch instanceof Mesh) || !(patch.material instanceof ShaderMaterial))
		throw Error("Malha da janela ausente.");
	expect(root?.children).toHaveLength(1);
	const positions = patch.geometry.getAttribute("position");
	const shafts = patch.geometry.getAttribute("shaft");
	const floorUv = patch.geometry.getAttribute("floorUv");
	for (let i = 0; i < positions.count; i++) {
		// The fog renderer samples world.xz / worldSize + 0.5, including cropped maps.
		expect(floorUv.getX(i)).toBeCloseTo(positions.getX(i) / 10 + 0.5);
		expect(1 - floorUv.getY(i)).toBeCloseTo(positions.getZ(i) / 10 + 0.5);
	}
	const points = Array.from({ length: positions.count }, (_, i) => ({
		y: positions.getY(i),
		z: positions.getZ(i),
		airborne: shafts.getX(i) === 1,
	}));
	const floor = points.filter(({ airborne }) => !airborne);
	const beam = points.filter(({ airborne }) => airborne);
	expect(floor.every(({ y }) => y > 0.03264 && y < 0.04)).toBe(true);
	expect(Math.max(...beam.map(({ y }) => y))).toBeGreaterThan(1);
	expect(Math.max(...points.map(({ z }) => z))).toBe(-1);
	expect(
		Math.min(...beam.filter(({ z }) => z === -1).map(({ y }) => y)),
	).toBeGreaterThan(0.036);

	const mask = new Texture();
	fixtures.setFogMask(mask);
	expect(patch.material.uniforms.fogMask.value).toBe(mask);
	expect(patch.material.uniforms.clipFog.value).toBe(true);
	fixtures.setGraphics(false);
	expect(patch.material.uniforms.lightShafts.value).toBe(false);
	fixtures.setFogMask(null);
	expect(patch.material.uniforms.clipFog.value).toBe(false);
	mask.dispose();
	fixtures.dispose();
});
