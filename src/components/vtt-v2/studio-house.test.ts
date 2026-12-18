import { expect, it } from "vitest";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { createDungeonDraft, DUNGEON_ROOM_COUNTS } from "./studio-dungeon";
import { studioFurnitureItems } from "./studio-furniture-layout";
import {
	type Cell,
	isStudioRoomFloor,
	type Surface,
	type Tiles,
	tileAt,
} from "./studio-model";

const directions = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;
const surfaceAt = (
	tiles: Tiles,
	col: number,
	row: number,
): Surface | undefined => tiles[[col, row].join(",")];

it("reproduz a mesma casa e varia posição, proporções e portas com a semente", () => {
	const first = createDungeonDraft("house", 6, 227);
	expect(createDungeonDraft("house", 6, 227)).toEqual(first);
	expect(createDungeonDraft("house", 6, 972).tiles).not.toEqual(first.tiles);
});

it.each(DUNGEON_ROOM_COUNTS)(
	"conecta a casa de %s cômodos e exporta janelas, arandelas e móveis 3D",
	(count) => {
		for (let seed = 0; seed < 32; seed++) {
			const map = createDungeonDraft("house", count, seed * 73);
			const start = tileAt(map.token, map);
			expect(surfaceAt(map.tiles, start.col, start.row)).toBe("wood");
			const queue: Cell[] = [start];
			const seen = new Set([[start.col, start.row].join(",")]);
			for (let index = 0; index < queue.length; index++) {
				const { col, row } = queue[index];
				for (const [dx, dy] of directions) {
					const cell = { col: col + dx, row: row + dy };
					const key = [cell.col, cell.row].join(",");
					const surface = map.tiles[key];
					if (
						seen.has(key) ||
						(!isStudioRoomFloor(surface) && surface !== "door")
					)
						continue;
					seen.add(key);
					queue.push(cell);
				}
			}
			expect(seen.size).toBe(
				Object.values(map.tiles).filter(
					(surface) => isStudioRoomFloor(surface) || surface === "door",
				).length,
			);
			expect(map.roomLabels?.map(({ purpose }) => purpose)).toContain(
				"homeBedroom",
			);
			const furniture = studioFurnitureItems(map);
			expect(furniture.length).toBe(map.props.length);
			expect(furniture.map(({ kind }) => kind)).toEqual(
				expect.arrayContaining([
					"hearth",
					"dining",
					"workbench",
					"double-bed",
					"bed",
				]),
			);
			for (const { point } of furniture) {
				const { col, row } = tileAt(point, map);
				expect(isStudioRoomFloor(surfaceAt(map.tiles, col, row))).toBe(true);
				expect({ col, row }).not.toEqual(start);
			}
			const grid = 48;
			const width = map.width * grid;
			const height = map.height * grid;
			const walls = studioMapWalls(map, width, height);
			const openings = walls.filter(
				({ kind }) => kind === "window" || kind === "door",
			);
			expect(openings.filter(({ kind }) => kind === "window")).toHaveLength(
				count,
			);
			expect(openings.filter(({ kind }) => kind === "door")).toHaveLength(
				count + 2,
			);
			let exits = 0;
			for (const opening of openings) {
				const col = Math.floor((opening.x1 + opening.x2) / (grid * 2));
				const row = Math.floor((opening.y1 + opening.y2) / (grid * 2));
				const horizontal = opening.y1 === opening.y2;
				const dx = horizontal ? 0 : 1;
				const dy = horizontal ? 1 : 0;
				const sides = [
					surfaceAt(map.tiles, col - dx, row - dy),
					surfaceAt(map.tiles, col + dx, row + dy),
				];
				expect(sides.some(isStudioRoomFloor)).toBe(true);
				if (opening.kind === "window") expect(sides).toContain(undefined);
				if (opening.kind === "door" && sides.includes(undefined)) exits++;
			}
			expect(exits).toBe(2);
			const lights = studioMapLights(
				exportableLanterns(map),
				walls,
				width,
				height,
				grid,
			);
			expect(lights.length).toBeGreaterThanOrEqual(count);
			expect(lights.every(({ source }) => source === "sconce")).toBe(true);
		}
	},
);
