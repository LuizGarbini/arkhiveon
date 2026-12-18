import { expect, it } from "vitest";
import { playerSight } from "./map-canvas";
import { makeMap, type Tiles } from "./studio-model";

it("a visão de jogador para na porta fechada e atravessa a aberta", () => {
	const tiles: Tiles = {};
	for (let row = 0; row < 20; row++)
		for (let col = 0; col < 20; col++)
			tiles[`${col},${row}`] = col === 12 ? "wall" : "floor";
	tiles["12,10"] = "door";
	const map = {
		...makeMap("Duas salas", 20, 20),
		tiles,
		token: { x: 9.5 / 20, y: 10.5 / 20 },
	};
	const reach = (value: typeof map) =>
		Math.max(...playerSight(value).map(({ x }) => x * 20));
	expect(reach(map)).toBeCloseTo(12.5, 1);
	expect(
		reach({ ...map, initialOpenings: { "12,10": "door" } } as typeof map),
	).toBeGreaterThan(15);
});
