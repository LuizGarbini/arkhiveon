import { expect, it } from "vitest";
import { readStudioFurniture } from "@/lib/vtt/studio-furniture";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { createDungeonDraft, DUNGEON_ROOM_COUNTS } from "./studio-dungeon";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { type Cell, tileAt } from "./studio-model";
import { findStudioRoom } from "./studio-room-furnishing";

const directions = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
];
const keyOf = ({ col, row }: Cell) => `${col},${row}`;

it("gera plantas reproduzíveis com variações de largura, capelas e portas", () => {
	const first = createDungeonDraft("temple", 6, 117);
	expect(first).toEqual(createDungeonDraft("temple", 6, 117));
	expect(first.tiles).not.toEqual(createDungeonDraft("temple", 6, 621).tiles);
});

it("mantém o caminho do vestíbulo ao santuário e exporta portas, arandelas e móveis", () => {
	for (const count of DUNGEON_ROOM_COUNTS) {
		for (let seed = 0; seed < 16; seed++) {
			const map = createDungeonDraft("temple", count, seed);
			const entry = tileAt(map.token, map);
			const queue = [entry];
			const visited = new Set([keyOf(entry)]);
			for (let index = 0; index < queue.length; index++) {
				const { col, row } = queue[index];
				for (const [dx, dy] of directions) {
					const next = { col: col + dx, row: row + dy };
					const key = keyOf(next);
					const tile = map.tiles[key];
					if (visited.has(key) || (tile !== "floor" && tile !== "door"))
						continue;
					queue.push(next);
					visited.add(key);
				}
			}
			expect(visited.size).toBe(
				Object.values(map.tiles).filter((tile) => tile !== "wall").length,
			);
			const rooms = new Set<string>();
			let roomCount = 0;
			for (const cell of queue) {
				if (map.tiles[keyOf(cell)] === "door" || rooms.has(keyOf(cell)))
					continue;
				const room = findStudioRoom(map, cell);
				if (!room) continue;
				roomCount++;
				for (const inside of room.cells) {
					rooms.add(keyOf(inside));
				}
			}
			expect(rooms.size + count).toBe(visited.size);
			expect(roomCount).toBe(count);
			const cellSize = 48;
			const width = map.width * cellSize;
			const height = map.height * cellSize;
			const walls = studioMapWalls(map, width, height);
			expect(walls.filter(({ kind }) => kind === "door")).toHaveLength(count);
			const lights = studioMapLights(
				exportableLanterns(map),
				walls,
				width,
				height,
				cellSize,
			);
			expect(lights).toHaveLength(map.effects.length);
			expect(lights.every(({ source }) => source === "sconce")).toBe(true);
			const furniture = readStudioFurniture(studioFurnitureItems(map)) ?? [];
			expect(furniture.map(({ kind }) => kind)).toEqual(
				expect.arrayContaining([
					"pew",
					"marble-shrine",
					"holy-basin",
					"sarcophagus",
				]),
			);
			expect(furniture.length + 1).toBe(map.props.length);
			expect(
				map.props.every(
					({ point }) => map.tiles[keyOf(tileAt(point, map))] === "floor",
				),
			).toBe(true);
			expect(
				map.props
					.slice(1)
					.every(({ point }) => keyOf(tileAt(point, map)) !== keyOf(entry)),
			).toBe(true);
		}
	}
});
