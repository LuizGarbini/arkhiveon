import { expect, it } from "vitest";
import { createTavernTable, tableMoveIssue } from "./studio-table-model";
import { walkNear, walkToPoint } from "./studio-table-walk";

const tavern = (open: boolean) => {
	const scene = createTavernTable();
	return {
		...scene,
		walls: scene.walls.map((wall) =>
			wall.id === "tavern-pantry" ? { ...wall, isOpen: open } : wall,
		),
	};
};
const start = { x: 120, y: 480 };

it("contorna a parede quando a porta está aberta e para quando está fechada", () => {
	const open = tavern(true);
	const { cell } = open;
	const from = { x: 8.5 * cell, y: 9.5 * cell };
	const pantry = { x: 17.5 * cell, y: 6.5 * cell };
	expect(tableMoveIssue(open, from, pantry)).not.toBeNull();
	const path = walkToPoint(open, from, pantry) ?? [];
	expect(path.length).toBeGreaterThan(2);
	for (let i = 1; i < path.length; i++)
		expect(tableMoveIssue(open, path[i - 1], path[i])).toBeNull();
	expect(walkToPoint(tavern(false), from, pantry)).toBeNull();
});

it("fica onde está quando já chegou", () => {
	expect(walkNear(tavern(true), start, start, 1, () => true)).toEqual([start]);
});
