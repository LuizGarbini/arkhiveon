import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createStudioGroundField } from "./studio-ground-field";
import {
	mountStudioRoomAtmosphere,
	studioMood,
	studioMoteSources,
} from "./studio-room-atmosphere";
import { createCryptTable } from "./studio-table-model";

const lamp = {
	sceneId: "a",
	shape: "circle" as const,
	source: "torch" as const,
};

const lava = {
	id: "lago",
	kind: "lava" as const,
	intensity: 80,
	speed: 40,
	points: [
		{ x: 0.2, y: 0.2 },
		{ x: 0.6, y: 0.2 },
		{ x: 0.6, y: 0.5 },
	],
};

describe("ar das salas", () => {
	it("escolhe o clima pelo que existe na cena", () => {
		expect(studioMood({ rockWalls: true, surfaceEffects: [lava] })).toBe(
			"volcano",
		);
		expect(studioMood({ rockWalls: true })).toBe("cavern");
		expect(studioMood({}, true)).toBe("crypt");
		expect(studioMood({})).toBe("hall");
	});

	it("tira fagulhas da lava e poeira só das luzes acesas", () => {
		const table = { ...createCryptTable(), surfaceEffects: [lava] };
		expect(studioMoteSources(table, "volcano")).toEqual([
			{
				x: 0.4 * table.width,
				y: 0.35 * table.height,
				radius: expect.any(Number),
			},
		]);
		const light = { ...lamp, x: 100, y: 100, radius: 900 };
		const lights = [
			{ ...light, id: "acesa", level: "bright" as const },
			{ ...light, id: "apagada", level: "dark" as const },
		];
		const sources = studioMoteSources({ ...table, lights }, "crypt");
		expect(sources).toEqual([{ x: 100, y: 100, radius: table.cell * 3 }]);
	});

	it("mantém as partículas dentro das salas e libera tudo ao sair", () => {
		const scene = new THREE.Scene();
		const table = createCryptTable();
		const project = ({ x, y }: { x: number; y: number }) =>
			new THREE.Vector3(x / 40, 0, y / 40);
		const field = createStudioGroundField(
			table.walls,
			table,
			project,
			table.cell,
		);
		if (!field) throw new Error("Recinto não montado");
		const lit = {
			...table,
			lights: [
				{
					...lamp,
					id: "tocha",
					x: 17 * 40,
					y: 4 * 40,
					radius: 200,
					level: "bright" as const,
				},
			],
		};
		const air = mountStudioRoomAtmosphere(scene, lit, field, project, "crypt");
		const motes = scene.getObjectByName("studio-room-motes");
		if (!(motes instanceof THREE.Points)) throw new Error("Sem partículas");
		const position = motes.geometry.getAttribute("position");
		expect(position.count).toBeGreaterThan(3);
		for (let index = 0; index < position.count; index++)
			expect(position.getZ(index)).toBeGreaterThanOrEqual(2.9);
		expect(air.animating).toBe(true);
		air.setVisible(false);
		expect(air.animating).toBe(false);
		air.dispose();
		expect(scene.children).toHaveLength(0);
	});
});
