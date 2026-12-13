import { expect, it } from "vitest";
import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import {
	studioFurnitureObstacles,
	studioFurnitureOccupiesSquare,
} from "@/lib/vtt/studio-furniture-obstacles";
import { STUDIO_WATER_SCALE } from "@/lib/vtt/studio-water";
import { studioMapWalls } from "./studio-campaign-geometry";
import { createCanalDistrict, createCanalDraft } from "./studio-canal";
import { createDungeonDraft, DUNGEON_ROOM_COUNTS } from "./studio-dungeon";
import { dungeonDirections } from "./studio-dungeon-layout";
import { buildTerrainFinish } from "./studio-finish";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { studioMapWater } from "./studio-map-water";
import {
	hasStudioInteriorFootprint,
	hasStudioRockWalls,
	isStudioRoomFloor,
	type StudioMap,
	tileAt,
} from "./studio-model";
import { resolveStudioPassage } from "./studio-passage-destination";

function reachable(map: StudioMap, closed: ReadonlySet<string>) {
	const start = tileAt(map.token, map);
	const queue = [start];
	const visited = new Set([`${start.col},${start.row}`]);
	for (let i = 0; i < queue.length; i++) {
		for (const [dx, dy] of dungeonDirections) {
			const col = queue[i].col + dx;
			const row = queue[i].row + dy;
			const key = `${col},${row}`;
			const tile = map.tiles[key];
			if (
				visited.has(key) ||
				closed.has(key) ||
				(!isStudioRoomFloor(tile) && tile !== "door")
			)
				continue;
			visited.add(key);
			queue.push({ col, row });
		}
	}
	return visited;
}

it("gera bairros variados e permite alcançar as duas margens por qualquer uma das pontes", () => {
	for (const size of DUNGEON_ROOM_COUNTS) {
		for (const seed of [1, 249, 49_609, 888_109]) {
			const map = createDungeonDraft("canal", size, seed);
			expect(createDungeonDraft("canal", size, seed)).toEqual(map);
			expect(hasStudioInteriorFootprint(map)).toBe(true);
			expect(hasStudioRockWalls(map)).toBe(false);
			const walkable = Object.values(map.tiles).filter(
				(tile) => isStudioRoomFloor(tile) || tile === "door",
			);
			expect(reachable(map, new Set()).size).toBe(walkable.length);
			const band = studioMapWater(map)?.[0];
			if (!band) throw Error("Canal sem água");
			const col = Math.round((band[0] * map.width) / STUDIO_WATER_SCALE);
			const bridgeRows = [];
			for (let row = 0; row < map.height; row++)
				if (map.tiles[`${col},${row}`] === "pavers") bridgeRows.push(row);
			expect(bridgeRows).toHaveLength(6);
			const bridges = studioFurnitureItems(map).filter(
				({ kind }) => kind === "stone-bridge",
			);
			expect(bridges).toHaveLength(2);
			for (const { point, size, aspect } of bridges) {
				const anchor = tileAt(point, map);
				expect(bridgeRows).toContain(anchor.row);
				expect(anchor.col).toBeGreaterThanOrEqual(col);
				expect(size * map.width * (aspect ?? 0)).toBeCloseTo(3);
			}
			for (const rows of [bridgeRows.slice(0, 3), bridgeRows.slice(3)]) {
				const closed = new Set(rows.map((row) => `${col},${row}`));
				expect(reachable(map, closed).size).toBe(walkable.length - closed.size);
			}
			const walls = studioMapWalls(map, map.width * 64, map.height * 64);
			expect(walls.filter(({ kind }) => kind === "door")).toHaveLength(size);
			const roofs = studioFurnitureItems(map).filter(
				({ kind }) => kind === "slate-roof",
			);
			expect(roofs).toHaveLength(size);
			expect(
				studioFurnitureItems({
					...map,
					layers: { ...map.layers, overhead: false },
				}).some(({ kind }) => kind === "slate-roof"),
			).toBe(false);
			expect(walls.filter(({ kind }) => kind === "window")).toHaveLength(
				size * 2,
			);
			expect(studioFurnitureItems(map).map(({ kind }) => kind)).toEqual(
				expect.arrayContaining(["blacksmith-forge", "bookcase", "hearth"]),
			);
		}
	}
});

it("varia a planta e posiciona os barcos na água, longe das pontes", () => {
	const map = createDungeonDraft("canal", 6, 49_609);
	expect(createDungeonDraft("canal", 6, 77).tiles).not.toEqual(map.tiles);
	const boats = map.props.filter(({ asset }) => asset === "boat");
	expect(boats).toHaveLength(2);
	expect(
		studioFurnitureItems(map).filter(({ kind }) => kind === "boat"),
	).toHaveLength(2);
	for (const { point } of boats) {
		const { col, row } = tileAt(point, map);
		expect(map.tiles[`${col},${row}`]).toBe("water");
	}
});

it.each(DUNGEON_ROOM_COUNTS)(
	"liga os interiores do bairro de %s construções por passagens recíprocas",
	(count) => {
		for (const seed of [1, 249, 49_609, 888_109]) {
			const { map, interiors } = createCanalDistrict(count, seed, "bairro");
			const maps = [map, ...interiors];
			const reachableStreet = reachable(map, new Set());
			expect(map.tiles).toEqual(createDungeonDraft("canal", count, seed).tiles);
			expect(interiors).toHaveLength(count);
			expect(map.roomLabels?.map(({ name }) => name)).toEqual(
				interiors.map(({ name }) => name),
			);
			const smithy = interiors.find(({ name }) => name === "Ferraria da Ponte");
			const library = interiors.find(
				({ name }) => name === "Biblioteca da Margem",
			);
			expect(smithy?.props.map(({ asset }) => asset)).toEqual(
				expect.arrayContaining(["blacksmith-forge", "anvil"]),
			);
			expect(library?.props.map(({ asset }) => asset)).toEqual(
				expect.arrayContaining(["bookcase", "arcane-machine"]),
			);
			expect(new Set(maps.map(({ id }) => id)).size).toBe(maps.length);
			for (const [index, interior] of interiors.entries()) {
				const entry = map.doors?.[index];
				const exit = interior.doors?.[0];
				if (!entry || !exit) throw new Error("Passagem incompleta");
				const street = tileAt(entry.point, map);
				const cell = tileAt(exit.point, interior);
				expect(reachableStreet.has([street.col, street.row].join(","))).toBe(
					true,
				);
				expect(map.tiles[[street.col, street.row].join(",")]).toBe("pavers");
				expect(
					isStudioRoomFloor(interior.tiles[[cell.col, cell.row].join(",")]),
				).toBe(true);
				const inside = reachable(interior, new Set());
				for (const { point } of interior.roomLabels ?? []) {
					const room = tileAt(point, interior);
					expect(inside.has(`${room.col},${room.row}`)).toBe(true);
				}
				expect(resolveStudioPassage(map, entry, maps)).toEqual({
					destination: interior,
					entrance: exit.point,
					changed: false,
				});
				expect(resolveStudioPassage(interior, exit, maps)).toEqual({
					destination: map,
					entrance: entry.point,
					changed: false,
				});
			}
		}
	},
);

it("mantém garoa e bruma no exterior sem molhar os interiores conectados", () => {
	for (const size of DUNGEON_ROOM_COUNTS) {
		const { map, interiors } = createCanalDistrict(
			size,
			249,
			"bairro",
			"drizzle",
		);
		const rain = map.effects.find(({ kind }) => kind === "rain");
		const mist = map.effects.find(({ kind }) => kind === "mist");
		if (!rain || !mist) throw new Error("Faltam os efeitos do cais");
		const rainStart = Math.round(rain.points[0].x * map.width);
		const rainEnd = Math.round(rain.points[1].x * map.width);
		const wetTiles = Object.entries(map.tiles)
			.filter(([key]) => {
				const col = Number(key.split(",")[0]);
				return col >= rainStart && col < rainEnd;
			})
			.map(([, tile]) => tile);
		expect(wetTiles).toContain("water");
		expect(wetTiles).toContain("pavers");
		expect(wetTiles).not.toContain("floor");
		expect(wetTiles).not.toContain("door");
		expect(map.ambiencePreset).toBe("rain");
		if (!map.finish) throw new Error("Falta o acabamento da rua");
		const wet = buildTerrainFinish(map, map.finish).cells.filter(
			({ wetness }) => wetness !== undefined,
		);
		expect(wet.some(({ surface }) => surface === "pavers")).toBe(true);
		for (const { point } of map.bridges ?? []) {
			const crossing = tileAt(point, map);
			expect(wet).toContainEqual(
				expect.objectContaining({
					col: crossing.col,
					row: crossing.row,
					surface: "pavers",
				}),
			);
		}
		expect(
			wet.every(
				({ surface, col }) =>
					(surface === "pavers" || surface === "wood") &&
					col >= rainStart &&
					col < rainEnd,
			),
		).toBe(true);
		expect(interiors.every(({ finish }) => !finish?.wetArea)).toBe(true);
		expect(
			interiors.every(
				(interior) =>
					interior.ambiencePreset === "hearth" &&
					interior.effects.every(
						({ kind }) => kind !== "rain" && kind !== "mist",
					),
			),
		).toBe(true);
	}

	const clear = createCanalDraft(6, 249, "clear");
	const foggy = createCanalDraft(6, 249, "mist");
	expect(foggy.tiles).toEqual(clear.tiles);
	expect(clear.finish?.wetArea).toBeUndefined();
	expect(foggy.finish?.wetArea).toBeUndefined();
	expect(
		clear.effects.every(({ kind }) => kind !== "rain" && kind !== "mist"),
	).toBe(true);
	expect(foggy.effects.find(({ kind }) => kind === "mist")?.intensity).toBe(57);
	expect(foggy.effects.some(({ kind }) => kind === "rain")).toBe(false);
	expect(foggy.ambiencePreset).toBe("shore");
});

it.each(["bend", "meander"] as const)(
	"mantém pontes e interiores acessíveis com o traçado %s",
	(course) => {
		for (const size of DUNGEON_ROOM_COUNTS) {
			for (const seed of [1, 249, 624, 888_109]) {
				const { map, interiors } = createCanalDistrict(
					size,
					seed,
					"curvo",
					"mist",
					course,
				);
				const straight = createCanalDraft(size, seed, "mist");
				expect(map.tiles).not.toEqual(straight.tiles);
				expect(map.tiles).toEqual(
					createCanalDraft(size, seed, "mist", course).tiles,
				);
				expect(
					new Set(studioMapWater(map)?.map(([left]) => left)).size,
				).toBeGreaterThan(1);
				expect(reachable(map, new Set()).size).toBe(
					Object.values(map.tiles).filter(
						(tile) => isStudioRoomFloor(tile) || tile === "door",
					).length,
				);
				const crossings = (map.bridges ?? []).map(({ point }) =>
					tileAt(point, map),
				);
				expect(crossings).toHaveLength(2);
				for (const { col, row } of crossings) {
					const blocked = new Set([-1, 0, 1].map((dy) => `${col},${row + dy}`));
					const street = reachable(map, blocked);
					for (const [index, entry] of (map.doors ?? []).entries()) {
						const landing = tileAt(entry.point, map);
						expect(street.has(`${landing.col},${landing.row}`)).toBe(true);
						expect(
							resolveStudioPassage(map, entry, [map, ...interiors])?.destination
								.id,
						).toBe(interiors[index].id);
					}
				}
				for (const { point } of map.props.filter(
					({ asset }) => asset === "boat",
				)) {
					const { col, row } = tileAt(point, map);
					expect(map.tiles[`${col},${row}`]).toBe("water");
				}
				expect(
					map.effects.find(({ kind }) => kind === "mist")?.points.length,
				).toBeGreaterThan(6);
			}
		}
	},
);

it("monta a feira e o pescado no piso do cais sem bloquear pontes e interiores", () => {
	const samples = [1, 249, 624, 888_109];
	const populated = new Set<string>();
	for (const course of ["straight", "bend", "meander"] as const) {
		for (const size of DUNGEON_ROOM_COUNTS) {
			for (const seed of samples) {
				const { map } = createCanalDistrict(
					size,
					seed,
					"cais",
					"drizzle",
					course,
				);
				const objects = studioFurnitureItems(map).filter(
					({ kind }) => kind === "stall" || kind === "fish-crates",
				);
				if (objects.length) populated.add(course);
				const obstacles = studioFurnitureObstacles(
					projectStudioFurniture(objects, map.width, map.height),
				);
				const blocked = new Set(
					Object.keys(map.tiles).filter((key) => {
						const [col, row] = key.split(",").map(Number);
						return studioFurnitureOccupiesSquare(
							obstacles,
							{ x: col + 0.5, y: row + 0.5 },
							0.3,
						);
					}),
				);
				const street = reachable(map, blocked);
				for (const { point } of [
					...(map.bridges ?? []),
					...(map.doors ?? []),
				]) {
					const { col, row } = tileAt(point, map);
					expect(street.has(`${col},${row}`)).toBe(true);
				}
				for (const { point } of objects) {
					const { col, row } = tileAt(point, map);
					expect(map.tiles[`${col},${row}`]).toBe("pavers");
				}
			}
		}
	}
	expect(populated).toEqual(new Set(["straight", "bend", "meander"]));
	const showcase = createCanalDraft(8, 249, "drizzle", "meander");
	expect(studioFurnitureItems(showcase).map(({ kind }) => kind)).toEqual(
		expect.arrayContaining(["stall", "fish-crates"]),
	);
});
