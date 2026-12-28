import { describe, expect, it } from "vitest";
import { type MapCell, type MapGrid, newGrid } from "./map-maker-grid";
import { gridSegments, toSceneWalls } from "./map-maker-walls";

const LEGEND: Record<string, MapCell> = {
	"#": "wall",
	".": "floor",
	"+": "door",
	T: "tree",
	"~": "water",
	",": "grass",
};

function parse(...lines: string[]): MapGrid {
	return {
		columns: lines[0].length,
		rows: lines.length,
		cells: lines.flatMap((line) => [...line].map((char) => LEGEND[char])),
	};
}

const key = (s: { x1: number; y1: number; x2: number; y2: number }) =>
	`${s.x1},${s.y1}-${s.x2},${s.y2}`;

describe("paredes do gerador de mapas", () => {
	it("uma sala fechada vira quatro paredes, uma por lado", () => {
		const segments = gridSegments(parse("#####", "#...#", "#...#", "#####"));
		expect(segments.map(key).sort()).toEqual(
			["1,1-4,1", "1,3-4,3", "1,1-1,3", "4,1-4,3"].sort(),
		);
		expect(segments.every((segment) => segment.kind === "wall")).toBe(true);
	});

	it("chão aberto e água não ganham parede; a borda do mapa também não", () => {
		expect(gridSegments(newGrid(8, 6, "grass"))).toEqual([]);
		expect(gridSegments(parse(",,,,", ",~~,", ",,,,"))).toEqual([]);
		expect(gridSegments(newGrid(8, 6, "wall"))).toEqual([]);
	});

	it("árvore tapa a visão como parede", () => {
		const segments = gridSegments(parse(",,,", ",T,", ",,,"));
		expect(segments.map(key).sort()).toEqual(
			["1,1-2,1", "1,2-2,2", "1,1-1,2", "2,1-2,2"].sort(),
		);
	});

	it("a porta atravessa o vão, de batente a batente", () => {
		const upright = gridSegments(parse("#####", "#.+.#", "#####")).filter(
			(segment) => segment.kind === "door",
		);
		expect(upright).toEqual([{ x1: 2.5, y1: 1, x2: 2.5, y2: 2, kind: "door" }]);
		const sideways = gridSegments(
			parse("###", "#.#", "#+#", "#.#", "###"),
		).filter((segment) => segment.kind === "door");
		expect(sideways).toEqual([
			{ x1: 1, y1: 2.5, x2: 2, y2: 2.5, kind: "door" },
		]);
	});

	it("vira parede da mesa em pixels, com id próprio e porta fechada", () => {
		const walls = toSceneWalls(
			gridSegments(parse("#####", "#.+.#", "#####")),
			70,
		);
		expect(new Set(walls.map((wall) => wall.id)).size).toBe(walls.length);
		const door = walls.find((wall) => wall.kind === "door");
		expect(door).toMatchObject({
			x1: 175,
			y1: 70,
			x2: 175,
			y2: 140,
			isOpen: false,
		});
		const plain = walls.filter((wall) => wall.kind !== "door");
		expect(plain.length).toBeGreaterThan(0);
		for (const wall of plain) {
			expect(wall.kind).toBeUndefined();
			expect(wall.x1 % 70).toBe(0);
			expect(wall.y1 % 70).toBe(0);
		}
	});
});
