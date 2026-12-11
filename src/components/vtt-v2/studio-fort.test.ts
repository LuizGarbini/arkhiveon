import { expect, it } from "vitest";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { createDungeonDraft, DUNGEON_ROOM_COUNTS } from "./studio-dungeon";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { tileAt } from "./studio-model";

it("gera um fortim editável com duas entradas, rotas laterais e mobília 3D em todos os tamanhos", () => {
	for (const size of DUNGEON_ROOM_COUNTS) {
		for (const seed of [1, 249, 49_609, 888_109]) {
			const map = createDungeonDraft("fort", size, seed);
			expect(createDungeonDraft("fort", size, seed)).toEqual(map);
			const start = tileAt(map.token, map);
			const queue = [start];
			const seen = new Set([`${start.col},${start.row}`]);
			expect(map.tiles[`${start.col},${start.row}`]).toBe("floor");
			for (let index = 0; index < queue.length; index++) {
				const p = queue[index];
				for (const [dx, dy] of [
					[-1, 0],
					[1, 0],
					[0, -1],
					[0, 1],
				]) {
					const next = { col: p.col + dx, row: p.row + dy };
					const key = `${next.col},${next.row}`;
					if (
						seen.has(key) ||
						(map.tiles[key] !== "floor" && map.tiles[key] !== "door")
					)
						continue;
					seen.add(key);
					queue.push(next);
				}
			}
			expect(seen.size).toBe(
				Object.values(map.tiles).filter(
					(tile) => tile === "floor" || tile === "door",
				).length,
			);
			const span = 64;
			const width = map.width * span;
			const height = map.height * span;
			const walls = studioMapWalls(map, width, height);
			expect(walls.filter(({ kind }) => kind === "door")).toHaveLength(
				size + 4,
			);
			expect(walls.filter(({ kind }) => kind === "window")).toHaveLength(size);
			expect(
				studioMapLights(
					exportableLanterns(map),
					walls,
					width,
					height,
					span,
				).filter(({ source }) => source === "sconce").length,
			).toBeGreaterThanOrEqual(size + 4);
			const furniture = studioFurnitureItems(map);
			expect(furniture).toHaveLength(map.props.length);
			expect(furniture.map(({ kind }) => kind)).toEqual(
				expect.arrayContaining([
					"weapon-rack",
					"blacksmith-forge",
					"bookcase",
					"holy-basin",
				]),
			);
			for (const { point } of map.props) {
				const { col, row } = tileAt(point, map);
				expect(map.tiles[`${col},${row}`]).toBe("floor");
			}
		}
	}
});

it("a opção Outra variação muda a planta do fortim", () => {
	const seed = 49_609;
	expect(createDungeonDraft("fort", 6, seed).tiles).not.toEqual(
		createDungeonDraft("fort", 6, (seed + 0x9e3779b9) >>> 0).tiles,
	);
});
