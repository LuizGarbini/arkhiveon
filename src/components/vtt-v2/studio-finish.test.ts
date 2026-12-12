import { describe, expect, it, vi } from "vitest";
import { drawGround } from "./map-painter";
import { buildTerrainFinish, varyTerrainArea } from "./studio-finish";
import { createFinishDraft } from "./studio-finish-drafts";
import { makeMap, resizeStudioMap, type Tiles } from "./studio-model";

describe("acabamento de terreno", () => {
	it("encontra a margem e separa a borda da ponte da terra", () => {
		const tiles: Tiles = {
			"0,0": "dirt",
			"1,0": "water",
			"2,0": "wood",
			"1,1": "water",
		};
		const finish = buildTerrainFinish(
			{ width: 3, height: 2, tiles },
			{ style: "harbor", seed: 13 },
		);
		expect(
			finish.edges.map(({ kind, col, row, side }) => [kind, col, row, side]),
		).toEqual([
			["shore", 1, 0, "west"],
			["bridge", 1, 0, "east"],
		]);
		expect(finish.water).toContainEqual({ col: 1, row: 1 });
		expect(finish.water).not.toContainEqual({ col: 2, row: 0 });
	});

	it("repete a variação com a mesma semente e preserva os pincéis", () => {
		const tiles: Tiles = {
			"0,0": "grass",
			"1,0": "dirt",
			"2,0": "wall",
			"3,0": "door",
		};
		const map = { width: 4, height: 1, tiles };
		const first = buildTerrainFinish(map, { style: "cavern", seed: 7 });
		expect(first).toEqual(
			buildTerrainFinish(map, { style: "cavern", seed: 7 }),
		);
		expect(first.edges).toContainEqual(
			expect.objectContaining({ kind: "path", col: 1, side: "west" }),
		);
		expect(first.cells).not.toEqual(
			buildTerrainFinish(map, { style: "cavern", seed: 8 }).cells,
		);
		expect(tiles).toEqual({
			"0,0": "grass",
			"1,0": "dirt",
			"2,0": "wall",
			"3,0": "door",
		});
	});

	it("faz outra variação só no trecho escolhido", () => {
		const map = {
			width: 3,
			height: 1,
			tiles: { "0,0": "grass", "1,0": "dirt", "2,0": "floor" } satisfies Tiles,
		};
		const finish = { style: "harbor", seed: 1 } as const;
		const first = buildTerrainFinish(map, finish);
		const varied = varyTerrainArea(
			finish,
			map.tiles,
			{ col: 1, row: 0 },
			{ col: 1, row: 0 },
		);
		const second = buildTerrainFinish(map, varied);
		expect(second.cells[0]).toEqual(first.cells[0]);
		expect(second.cells[1].variant).not.toEqual(first.cells[1].variant);
		expect(second.cells[2]).toEqual(first.cells[2]);
		expect(
			varyTerrainArea(
				finish,
				map.tiles,
				{ col: 0, row: 4 },
				{ col: 4, row: 4 },
			),
		).toBe(finish);
	});

	it("amplia pela direita e por baixo sem mover objetos, portas, efeitos ou terreno na grade", () => {
		const map = createFinishDraft("harbor");
		const point = { x: 0.25, y: 0.5 };
		map.doors = [
			{ id: "door", label: "Saída", point, target: { mapId: "another" } },
		];
		map.token = point;
		const larger = resizeStudioMap(map, 64, 44);
		expect(larger?.tiles).toBe(map.tiles);
		expect(larger?.token).toEqual({ x: 0.125, y: 0.25 });
		expect(larger?.doors?.[0].point).toEqual(larger?.token);
		expect(larger?.props[0].point.x).toBe(map.props[0].point.x / 2);
		expect(larger?.effects[0].points[0].y).toBe(map.effects[0].points[0].y / 2);
		expect(resizeStudioMap(map, 20, 20)).toBeNull();
		expect(
			resizeStudioMap({ ...makeMap("Arte"), background: "image.webp" }, 34, 24),
		).toBeNull();
	});

	it("amplia acima e à esquerda preservando a planta, o acabamento e as posições relativas", () => {
		const draft = createFinishDraft("harbor");
		const cells = Object.keys(draft.tiles);
		const [col, row] = cells[0].split(",").map(Number);
		const finish = varyTerrainArea(
			{ style: "harbor", seed: 13 },
			draft.tiles,
			{ col, row },
			{ col, row },
		);
		const map = {
			...draft,
			finish,
			doors: [
				{
					id: "entry",
					label: "Entrada",
					point: draft.token,
					target: { mapId: "inn" },
				},
			],
		};
		const larger = resizeStudioMap(map, 50, 36, { col: 8, row: 10 });
		if (!larger?.finish) throw new Error("Mapa sem acabamento");
		const before = buildTerrainFinish(map, finish);
		const after = buildTerrainFinish(larger, larger.finish);
		expect(after.cells).toEqual(
			before.cells.map((cell) => ({
				...cell,
				col: cell.col + 8,
				row: cell.row + 10,
			})),
		);
		expect(after.edges).toEqual(
			before.edges.map((edge) => ({
				...edge,
				col: edge.col + 8,
				row: edge.row + 10,
			})),
		);
		expect(larger.token.x * larger.width).toBeCloseTo(
			map.token.x * map.width + 8,
		);
		expect(larger.token.y * larger.height).toBeCloseTo(
			map.token.y * map.height + 10,
		);
		expect(larger.doors?.[0]).toEqual({ ...map.doors[0], point: larger.token });
		expect(larger.props[0].size).toBe(map.props[0].size);
		expect(larger.props[0].point.x * larger.width).toBeCloseTo(
			map.props[0].point.x * map.width + 8,
		);
		expect(larger.effects[0].points[0].y * larger.height).toBeCloseTo(
			map.effects[0].points[0].y * map.height + 10,
		);
		expect(resizeStudioMap(larger, 50, 36, { col: 1 })).toBeNull();
	});
	it("mantém as mesmas manchas de umidade ao ampliar e deslocar a planta", () => {
		const map = {
			...makeMap("Cais"),
			width: 5,
			height: 3,
			tiles: {
				"0,0": "wood",
				"1,0": "pavers",
				"2,0": "wood",
				"2,1": "water",
				"3,1": "wall",
				"4,1": "wood",
				"1,2": "pavers",
			} satisfies Tiles,
			finish: {
				style: "harbor",
				seed: 19,
				wetArea: { left: 1, top: 0, right: 4, bottom: 2 },
			} as const,
		};
		const wetCells = (
			draft: Pick<typeof map, "width" | "height" | "tiles">,
			finish: NonNullable<typeof map.finish>,
		) =>
			buildTerrainFinish(draft, finish).cells.filter(
				({ wetness }) => wetness !== undefined,
			);
		const original = wetCells(map, map.finish);
		expect(original.map(({ col, row }) => [col, row])).toEqual([
			[1, 0],
			[2, 0],
		]);
		const expanded = resizeStudioMap(map, 9, 6, { col: 3, row: 2 });
		if (!expanded?.finish) throw new Error("O acabamento se perdeu");
		const after = buildTerrainFinish(expanded, expanded.finish).cells.filter(
			({ wetness }) => wetness !== undefined,
		);
		expect(after).toEqual(
			original.map(({ col, row, ...cell }) => ({
				...cell,
				col: col + 3,
				row: row + 2,
			})),
		);
	});

	it("encontra margens em ambos os rascunhos e mantém travessias editáveis", () => {
		for (const style of ["harbor", "cavern"] as const) {
			const map = createFinishDraft(style);
			const finish = buildTerrainFinish(map, { style, seed: 7 });
			expect(finish.water.length).toBeGreaterThan(20);
			expect(finish.edges.some(({ kind }) => kind === "shore")).toBe(true);
			expect(finish.edges.some(({ kind }) => kind === "bridge")).toBe(true);
			expect(map.finish).toBeUndefined();
			expect(map.background).toBeUndefined();
		}
	});
});

it("desenha as lajes alternadas sobre os pisos da cripta sem cobrir portas", () => {
	const tiles = {
		"0,0": "floor",
		"1,0": "floor",
		"2,0": "door",
	} satisfies Tiles;
	const map = { width: 3, height: 1, tiles };
	const finish = buildTerrainFinish(map, { style: "crypt", seed: 159 });
	const roundRect = vi.fn();
	const translate = vi.fn();
	const ctx = {
		beginPath: vi.fn(),
		rect: vi.fn(),
		clip: vi.fn(),
		roundRect,
		fill: vi.fn(),
		stroke: vi.fn(),
		fillRect: vi.fn(),
		strokeRect: vi.fn(),
		arc: vi.fn(),
		ellipse: vi.fn(),
		translate,
		save: vi.fn(),
		restore: vi.fn(),
	} as unknown as CanvasRenderingContext2D;

	drawGround(ctx, map, tiles, 300, 100, false, null, null, true, finish);
	expect(translate.mock.calls).toEqual([
		[0, 0],
		[100, 0],
	]);
	expect(roundRect).toHaveBeenCalledTimes(6);
	// A segunda laje da fiada começa numa casa e termina na seguinte.
	expect(roundRect.mock.calls[2][0]).toBeCloseTo(
		roundRect.mock.calls[4][0] + 100,
	);
	expect(roundRect.mock.calls[2][1]).toBeCloseTo(roundRect.mock.calls[4][1]);
});

it("abre Lajes de cripta como um rascunho com planta, objetos e luzes", () => {
	const map = createFinishDraft("crypt");
	expect(map.finish?.style).toBe("crypt");
	expect(map.props.length).toBeGreaterThan(0);
	expect(map.effects.some(({ kind }) => kind === "lantern")).toBe(true);
	expect(map.id).not.toBe(createFinishDraft("crypt").id);
});
