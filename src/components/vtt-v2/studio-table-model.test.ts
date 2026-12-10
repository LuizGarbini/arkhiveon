import { describe, expect, it } from "vitest";
import {
	createTowerTable,
	rollStudioDice,
	studioDieForAnimation,
	tableMoveIssue,
} from "./studio-table-model";

describe("mesa de teste do Map Studio", () => {
	it("bloqueia a entrada fechada e deixa passar pela mesma abertura depois de abrir a porta", () => {
		const scene = createTowerTable();
		const from = scene.tokens[0].point;
		const inside = { x: 225, y: 521 };
		expect(tableMoveIssue(scene, from, inside)).toBe(
			"Parede ou porta fechada.",
		);
		const open = {
			...scene,
			walls: scene.walls.map((wall) =>
				wall.kind === "door" ? { ...wall, isOpen: true } : wall,
			),
		};
		expect(tableMoveIssue(open, from, inside)).toBeNull();
		expect(tableMoveIssue(open, { x: 120, y: 463 }, { x: 225, y: 463 })).toBe(
			"Parede ou porta fechada.",
		);
	});

	it("protege os limites e impede parar em cima de uma porta fechada", () => {
		const scene = createTowerTable();
		const from = scene.tokens[0].point;
		expect(tableMoveIssue(scene, from, { x: 0, y: 20 })).toBe(
			"Posição fora do mapa.",
		);
		expect(tableMoveIssue(scene, from, { x: 165, y: 521 })).toBe(
			"Parede ou porta fechada.",
		);
	});

	it("anima dados individuais sem confundir fórmulas compostas com um dado", () => {
		expect(studioDieForAnimation(rollStudioDice("1d20+3", () => 12))).toBe(
			"d20",
		);
		expect(studioDieForAnimation(rollStudioDice("1d12", () => 7))).toBe("d12");
		expect(studioDieForAnimation(rollStudioDice("2d20", () => 12))).toBeNull();
		expect(studioDieForAnimation(rollStudioDice("1d24", () => 12))).toBeNull();
	});

	it("usa o parser da mesa para detalhar cada dado e o modificador", () => {
		expect(rollStudioDice("2d6+d20+3", (faces) => faces)).toEqual({
			formula: "2d6+1d20+3",
			values: [6, 6, 20],
			modifier: 3,
			total: 35,
		});
		expect(() => rollStudioDice("d1")).toThrow();
	});
});
