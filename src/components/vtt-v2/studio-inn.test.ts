import { expect, it } from "vitest";
import { wallBlocksRay } from "@/lib/vtt/line-of-sight";
import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import {
	studioFurnitureBlocksStep,
	studioFurnitureObstacles,
	studioFurnitureOccupiesSquare,
} from "@/lib/vtt/studio-furniture-obstacles";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { createDungeonDraft, DUNGEON_ROOM_COUNTS } from "./studio-dungeon";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { tileAt } from "./studio-model";

it("gera estalagens reproduzíveis, com variação na planta a partir de outra semente", () => {
	const first = createDungeonDraft("inn", 6, 117);
	expect(first).toEqual(createDungeonDraft("inn", 6, 117));
	expect(first.tiles).not.toEqual(createDungeonDraft("inn", 6, 621).tiles);
});

it("conecta o salão e cada cômodo, com móveis 3D e arandelas publicáveis para todos os tamanhos", () => {
	for (const count of DUNGEON_ROOM_COUNTS) {
		for (let seed = 0; seed < 30; seed++) {
			const map = createDungeonDraft("inn", count, seed);
			const doors = Object.entries(map.tiles).filter(
				([, tile]) => tile === "door",
			);
			expect(doors).toHaveLength(count);
			const start = tileAt(map.token, map);
			const queue = [start];
			const seen = new Set([`${start.col},${start.row}`]);
			for (let index = 0; index < queue.length; index++) {
				const { col, row } = queue[index];
				for (const [x, y] of [
					[col - 1, row],
					[col + 1, row],
					[col, row + 1],
					[col, row - 1],
				]) {
					const key = `${x},${y}`;
					const tile = map.tiles[key];
					if (seen.has(key) || (tile !== "wood" && tile !== "door")) continue;
					seen.add(key);
					queue.push({ col: x, row: y });
				}
			}
			expect(seen.size).toBe(
				Object.values(map.tiles).filter(
					(tile) => tile === "wood" || tile === "door",
				).length,
			);
			const furniture = studioFurnitureItems(map);
			expect(furniture.map(({ kind }) => kind)).toEqual(
				expect.arrayContaining(["table", "bed", "hearth", "barrels", "rug"]),
			);
			expect(furniture.length).toBe(map.props.length);
			for (const { point } of furniture) {
				const { col, row } = tileAt(point, map);
				expect(map.tiles[`${col},${row}`]).toBe("wood");
			}
			const width = map.width * 48;
			const height = map.height * 48;
			const walls = studioMapWalls(map, width, height);
			expect(walls.filter(({ kind }) => kind === "door")).toHaveLength(count);
			const windows = walls.filter(({ kind }) => kind === "window");
			expect(windows).toHaveLength(count + 1);
			for (const opening of windows) {
				const x = (opening.x1 + opening.x2) / 2;
				const y = (opening.y1 + opening.y2) / 2;
				const horizontal = opening.y1 === opening.y2;
				const dx = horizontal ? 0 : 48;
				const dy = horizontal ? 48 : 0;
				const from = { x: x - dx, y: y - dy };
				const to = { x: x + dx, y: y + dy };
				const sides = [from, to].map(
					(point) =>
						map.tiles[
							`${Math.floor(point.x / 48)},${Math.floor(point.y / 48)}`
						],
				);
				expect(sides).toContain("wood");
				expect(sides).toContain(undefined);
				expect(wallBlocksRay(from, to, opening)).toBe(true);
				expect(
					walls.some(
						(wall) => wall.kind === "wall" && wallBlocksRay(from, to, wall),
					),
				).toBe(false);
			}
			const lights = studioMapLights(
				exportableLanterns(map),
				walls,
				width,
				height,
				48,
			);
			expect(lights.length).toBeGreaterThanOrEqual(count);
			expect(lights.every(({ source }) => source === "sconce")).toBe(true);
		}
	}
});

it.each(DUNGEON_ROOM_COUNTS)(
	"deixa as %i portas acessíveis a um token de uma casa mesmo com os móveis",
	(count) => {
		for (let seed = 0; seed < 30; seed++) {
			const map = createDungeonDraft("inn", count, seed);
			const furniture = projectStudioFurniture(
				studioFurnitureItems(map),
				map.width,
				map.height,
			);
			const obstacles = studioFurnitureObstacles(furniture);
			const start = tileAt(map.token, map);
			const queue = [start];
			const seen = new Set([`${start.col},${start.row}`]);
			const context = `Estalagem de ${count} salas, semente ${seed}`;
			for (const { col, row } of queue) {
				for (const [x, y] of [
					[col - 1, row],
					[col + 1, row],
					[col, row - 1],
					[col, row + 1],
				]) {
					const key = `${x},${y}`;
					const tile = map.tiles[key];
					if (seen.has(key) || (tile !== "wood" && tile !== "door")) continue;
					if (
						studioFurnitureBlocksStep(
							obstacles,
							{ x: col + 0.5, y: row + 0.5 },
							{ x: x + 0.5, y: y + 0.5 },
							0.5,
						)
					)
						continue;
					seen.add(key);
					queue.push({ col: x, row: y });
				}
			}
			expect(
				queue.filter(({ col, row }) => map.tiles[`${col},${row}`] === "door"),
				context,
			).toHaveLength(count);
			expect(map.ambiencePreset).toBe("hearth");
			const runner = furniture.find(({ kind }) => kind === "rug");
			if (!runner) throw new Error("Entrada sem tapete");
			expect(
				studioFurnitureOccupiesSquare(obstacles, runner.point, 1.05),
				context,
			).toBe(false);
			expect(
				furniture.map(({ kind }) => kind),
				context,
			).toEqual(expect.arrayContaining(["dining", "table", "bookcase"]));
			const hearth = furniture.find(({ kind }) => kind === "hearth");
			expect(hearth?.angle, context).toBe(0);
			expect(hearth?.point.y, context).toBeLessThan(4);
		}
	},
);
