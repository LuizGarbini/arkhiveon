import { Group, Scene, Texture, Vector3 } from "three";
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
