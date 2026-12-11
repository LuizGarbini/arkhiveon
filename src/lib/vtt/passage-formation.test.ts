import { expect, it } from "vitest";
import { planPassageFormation } from "./passage-formation";

const room = {
	width: 300,
	height: 300,
	mapScale: 1,
	gridType: "square" as const,
	gridSize: 50,
	gridOffsetX: 0,
	gridOffsetY: 0,
};

it("encaixa um token grande perto da borda e evita os espaços ocupados", () => {
	const positions = planPassageFormation(
		room,
		{ x: 0.05, y: 0.05 },
		[
			{ id: "small", sizeCells: 1 },
			{ id: "large", sizeCells: 2 },
		],
		[{ id: "guard", sizeCells: 1, x: 25, y: 25 }],
		[],
	);
	expect(positions).toEqual([
		{ id: "large", x: 50, y: 100 },
		{ id: "small", x: 75, y: 25 },
	]);
});

it("não põe um segundo token do outro lado de uma parede fechada", () => {
	const wall = {
		id: "wall",
		sceneId: "room",
		x1: 50,
		y1: 0,
		x2: 50,
		y2: 50,
		kind: "door" as const,
		isOpen: false,
	};
	const narrowRoom = { ...room, width: 100, height: 50 };
	const members = [
		{ id: "first", sizeCells: 1 },
		{ id: "second", sizeCells: 1 },
	];
	const arrival = { x: 0.25, y: 0.5 };
	expect(
		planPassageFormation(narrowRoom, arrival, members, [], [wall]),
	).toBeNull();
	expect(
		planPassageFormation(
			narrowRoom,
			arrival,
			members,
			[],
			[{ ...wall, isOpen: true }],
		),
	).toHaveLength(2);
});
