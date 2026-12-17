import { describe, expect, it } from "vitest";
import {
	changeStudioDiceCount,
	createTavernTable,
	createTowerTable,
	rollStudioDice,
	studioRollGroups,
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

	it("abre o quarto da estalagem sem remover as paredes vizinhas", () => {
		const scene = createTavernTable();
		const from = { x: 14 * scene.cell, y: 10 * scene.cell };
		const to = { x: 18 * scene.cell, y: 10 * scene.cell };
		expect(scene.tokens).toHaveLength(3);
		expect(tableMoveIssue(scene, from, to)).toBe("Parede ou porta fechada.");
		const open = {
			...scene,
			walls: scene.walls.map((wall) =>
				wall.id === "tavern-guest" ? { ...wall, isOpen: true } : wall,
			),
		};
		expect(tableMoveIssue(open, from, to)).toBeNull();
		expect(
			tableMoveIssue(
				open,
				{ ...from, y: 12 * scene.cell },
				{ ...to, y: 12 * scene.cell },
			),
		).toBe("Parede ou porta fechada.");
	});

	it("compõe o lote sem perder o modificador e permite retirar só um dado", () => {
		expect(changeStudioDiceCount("", 6, 1)).toBe("1d6");
		expect(changeStudioDiceCount("2d6+1d20+3", 6, 1)).toBe("3d6+1d20+3");
		expect(changeStudioDiceCount("2d6+1d20+3", 20, -1)).toBe("2d6+3");
		expect(changeStudioDiceCount("1d6", 6, -1)).toBe("");
		expect(changeStudioDiceCount("100d6", 20, 1)).toBe("100d6");
	});

	it("detalha cada grupo no histórico mantendo a ordem do cálculo", () => {
		const roll = rollStudioDice("2d6+1d20+3", (sides) => sides - 1);
		expect(studioRollGroups(roll)).toEqual([
			{ label: "2d6", values: [5, 5] },
			{ label: "1d20", values: [19] },
		]);
		expect(roll.total).toBe(32);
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
