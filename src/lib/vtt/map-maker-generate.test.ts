import { describe, expect, it } from "vitest";
import {
	generateMap,
	groundGrid,
	MAP_GROUNDS,
	MAP_MAKER_KINDS,
	MAP_MAKER_SIZES,
} from "./map-maker-generate";
import {
	cellAt,
	isBlocking,
	isWalkable,
	walkableRegions,
} from "./map-maker-grid";

const SEEDS = Array.from({ length: 30 }, (_, index) => index * 7919 + 1);

describe("gerador de mapas", () => {
	it("tem os três tamanhos pedidos", () => {
		expect(
			MAP_MAKER_SIZES.map((size) => [size.label, size.columns, size.rows]),
		).toEqual([
			["Pequeno", 20, 15],
			["Médio", 30, 20],
			["Grande", 40, 30],
		]);
	});

	for (const { id: kind, label } of MAP_MAKER_KINDS) {
		describe(label, () => {
			it("mesma semente, mesmo mapa; outra semente, outro mapa", () => {
				const request = { kind, columns: 30, rows: 20, seed: 42 };
				expect(generateMap(request)).toEqual(generateMap(request));
				expect(generateMap({ ...request, seed: 43 }).cells).not.toEqual(
					generateMap(request).cells,
				);
			});

			it("respeita o tamanho e liga todas as casas andáveis", () => {
				for (const size of MAP_MAKER_SIZES) {
					for (const seed of SEEDS) {
						const map = generateMap({
							kind,
							columns: size.columns,
							rows: size.rows,
							seed,
						});
						expect(map.columns).toBe(size.columns);
						expect(map.rows).toBe(size.rows);
						expect(map.cells).toHaveLength(size.columns * size.rows);
						const regions = walkableRegions(map);
						expect(regions, `${kind} ${size.id} ${seed}`).toHaveLength(1);
						// Sobra espaço de jogo de verdade, não um mapa quase todo tapado.
						expect(regions[0].length).toBeGreaterThan(
							size.columns * size.rows * 0.2,
						);
					}
				}
			});

			it("paredes ficam dentro do mapa, retas e em número razoável", () => {
				for (const size of MAP_MAKER_SIZES) {
					for (const seed of SEEDS) {
						const map = generateMap({
							kind,
							columns: size.columns,
							rows: size.rows,
							seed,
						});
						expect(map.segments.length).toBeGreaterThan(0);
						expect(map.segments.length).toBeLessThan(
							(size.columns * size.rows) / 4,
						);
						for (const segment of map.segments) {
							expect(
								segment.x1 === segment.x2 || segment.y1 === segment.y2,
							).toBe(true);
							for (const x of [segment.x1, segment.x2]) {
								expect(x).toBeGreaterThanOrEqual(0);
								expect(x).toBeLessThanOrEqual(size.columns);
							}
							for (const y of [segment.y1, segment.y2]) {
								expect(y).toBeGreaterThanOrEqual(0);
								expect(y).toBeLessThanOrEqual(size.rows);
							}
						}
					}
				}
			});

			it("toda porta tem batente dos dois lados e passagem nos outros dois", () => {
				for (const seed of SEEDS) {
					const map = generateMap({ kind, columns: 40, rows: 30, seed });
					map.cells.forEach((cell, index) => {
						if (cell !== "door") return;
						const x = index % map.columns;
						const y = Math.floor(index / map.columns);
						const [left, right, up, down] = [
							cellAt(map, x - 1, y),
							cellAt(map, x + 1, y),
							cellAt(map, x, y - 1),
							cellAt(map, x, y + 1),
						];
						const sideways =
							isBlocking(left) &&
							isBlocking(right) &&
							isWalkable(up) &&
							isWalkable(down);
						const upright =
							isBlocking(up) &&
							isBlocking(down) &&
							isWalkable(left) &&
							isWalkable(right);
						expect(sideways || upright, `${kind} ${seed} ${x},${y}`).toBe(true);
					});
				}
			});
		});
	}

	it("cada tipo tem a sua cara", () => {
		const count = (kind: (typeof MAP_MAKER_KINDS)[number]["id"]) => {
			const tally: Record<string, number> = {};
			for (const seed of SEEDS)
				for (const cell of generateMap({ kind, columns: 30, rows: 20, seed })
					.cells)
					tally[cell] = (tally[cell] ?? 0) + 1;
			return tally;
		};
		const dungeon = count("dungeon");
		expect(dungeon.door).toBeGreaterThan(0);
		expect(dungeon.wall).toBeGreaterThan(dungeon.floor);
		expect(count("cave").floor).toBeGreaterThan(0);
		const forest = count("forest");
		expect(forest.tree).toBeGreaterThan(0);
		expect(forest.path).toBeGreaterThan(0);
		expect(forest.grass).toBeGreaterThan(forest.tree);
		const building = count("building");
		expect(building.wood).toBeGreaterThan(0);
		// Pelo menos a porta da rua em cada construção.
		expect(building.door).toBeGreaterThanOrEqual(SEEDS.length);
	});

	it("a trilha da floresta cruza o mapa de ponta a ponta", () => {
		for (const seed of SEEDS) {
			const map = generateMap({ kind: "forest", columns: 30, rows: 20, seed });
			for (let x = 0; x < map.columns; x++) {
				const column = Array.from({ length: map.rows }, (_, y) =>
					cellAt(map, x, y),
				);
				expect(column).toContain("path");
			}
		}
	});

	it("o piso liso cobre a mesa inteira com um material só", () => {
		for (const ground of MAP_GROUNDS) {
			const grid = groundGrid(ground.id, 24, 16);
			expect(grid.cells).toHaveLength(24 * 16);
			expect(new Set(grid.cells)).toEqual(new Set([ground.cell]));
		}
	});
});
