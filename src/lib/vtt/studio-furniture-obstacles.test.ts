import { describe, expect, it } from "vitest";
import {
	studioFurnitureBlocksStep,
	studioFurnitureObstacles,
} from "./studio-furniture-obstacles";

const point = { x: 200, y: 200 };

describe("espaço ocupado pela mobília na rota 3D", () => {
	it("gira o volume junto do móvel", () => {
		const base = { kind: "sarcophagus", point, size: 100 } as const;
		const from = { x: 90, y: 238 };
		const to = { x: 300, y: 238 };
		expect(
			studioFurnitureBlocksStep(
				studioFurnitureObstacles([{ ...base, angle: 0 }]),
				from,
				to,
				0,
			),
		).toBe(true);
		expect(
			studioFurnitureBlocksStep(
				studioFurnitureObstacles([{ ...base, angle: 90 }]),
				from,
				to,
				0,
			),
		).toBe(false);
	});

	it("preserva a passagem entre os pés do sino e impede passar sobre os suportes", () => {
		const obstacles = studioFurnitureObstacles([
			{ kind: "crypt-bell", point, size: 160, angle: 90 },
		]);
		expect(
			studioFurnitureBlocksStep(
				obstacles,
				{ x: 80, y: 200 },
				{ x: 320, y: 200 },
				28,
			),
		).toBe(false);
		expect(
			studioFurnitureBlocksStep(
				obstacles,
				{ x: 80, y: 266 },
				{ x: 320, y: 266 },
				28,
			),
		).toBe(true);
		expect(
			studioFurnitureBlocksStep(
				obstacles,
				{ x: 80, y: 200 },
				{ x: 320, y: 200 },
				56,
			),
		).toBe(true);
	});

	it("deixa pisos e estruturas atravessáveis, incluindo escadas", () => {
		expect(
			studioFurnitureObstacles([
				{ kind: "rug", point, size: 160, angle: 0 },
				{ kind: "stone-stair", point, size: 160, angle: 0 },
				{ kind: "stone-bridge", point, size: 160, angle: 0 },
			]),
		).toEqual([]);
	});
});
