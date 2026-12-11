import { expect, it } from "vitest";
import { readStudioFurniture } from "@/lib/vtt/studio-furniture";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { makeMap, paintTiles, tileAt } from "./studio-model";
import {
	findStudioRoom,
	furnishStudioRoom,
	roomFurnishingPreview,
} from "./studio-room-furnishing";

function floorPlan() {
	const map = makeMap("Duas salas", 28, 17);
	map.token = { x: 8.5 / map.width, y: 7.5 / map.height };
	map.tiles = paintTiles(
		map.tiles,
		{ col: 3, row: 3 },
		{ col: 13, row: 13 },
		"room",
		map,
	);
	map.tiles = paintTiles(
		map.tiles,
		{ col: 16, row: 3 },
		{ col: 25, row: 13 },
		"room",
		map,
	);
	map.tiles["3,8"] = "door";
	return map;
}

it("mobília somente a sala clicada, mantém os acessos livres e exporta os objetos e as luzes para o 3D", () => {
	const map = floorPlan();
	const room = findStudioRoom(map, { col: 8, row: 7 });
	expect(room?.cells.length).toBe(81);
	if (!room) throw Error("Sala não encontrada");
	const draft = furnishStudioRoom(map, room, "guard", 159);
	expect(draft).toEqual(furnishStudioRoom(map, room, "guard", 159));
	expect(draft.props.map(({ asset }) => asset)).toContain("weapon-rack");
	expect(draft.props.length).toBeGreaterThanOrEqual(3);
	expect(draft.effects).toHaveLength(2);
	const after = { ...map, props: draft.props, effects: draft.effects };
	expect(roomFurnishingPreview(after, room).width).toBe(11);
	expect(after.tiles).toBe(map.tiles);
	expect(after.tiles["3,8"]).toBe("door");
	for (const { point, size } of draft.props) {
		const key = tileAt(point, map);
		expect(room.inside.has(`${key.col},${key.row}`)).toBe(true);
		for (const entrance of room.entrances) {
			const [col, row] = entrance.split(",").map(Number);
			const covers = (value: number, cell: number) =>
				Math.floor(value - size / 2) <= cell &&
				Math.floor(value + size / 2) >= cell;
			expect(
				covers(point.x * map.width, col) && covers(point.y * map.height, row),
			).toBe(false);
		}
	}
	const cell = 64;
	const walls = studioMapWalls(after, after.width * cell, after.height * cell);
	const lights = studioMapLights(
		exportableLanterns(after),
		walls,
		after.width * cell,
		after.height * cell,
		cell,
	);
	expect(lights.map(({ source }) => source)).toEqual(["sconce", "sconce"]);
	expect(studioFurnitureItems(after)).toHaveLength(draft.props.length);
});

it("preserva objetos existentes e não duplica os móveis de uma sala já preenchida", () => {
	const map = floorPlan();
	map.props = [
		{
			id: "mesa-antiga",
			asset: "table",
			name: "Mesa",
			point: { x: 5.5 / map.width, y: 6.5 / map.height },
			size: 2.5,
			angle: 0,
			layer: "objects",
			audience: "everyone",
			visible: true,
		},
	];
	const room = findStudioRoom(map, { col: 8, row: 7 });
	if (!room) throw Error("Sala não encontrada");
	const result = furnishStudioRoom(map, room, "vault", 1);
	expect(map.props.map(({ id }) => id)).toEqual(["mesa-antiga"]);
	const complete = {
		...map,
		props: [...map.props, ...result.props],
		effects: result.effects,
	};
	expect(furnishStudioRoom(complete, room, "vault", 1)).toEqual({
		props: [],
		effects: [],
	});
});

it.each([
	["library", ["bookcase", "table"]],
	["smithy", ["blacksmith-forge", "anvil"]],
] as const)(
	"gera a sala %s com peças que voltam do salvamento 3D",
	(theme, required) => {
		const map = floorPlan();
		const room = findStudioRoom(map, { col: 8, row: 7 });
		if (!room) throw Error("Sala não encontrada");
		const { props, effects } = furnishStudioRoom(map, room, theme, 1);
		for (const kind of required)
			expect(props.map(({ asset }) => asset)).toContain(kind);
		const furniture = studioFurnitureItems({ ...map, props, effects });
		expect(furniture).toHaveLength(props.length);
		expect(
			readStudioFurniture(JSON.parse(JSON.stringify(furniture)))?.map(
				({ kind }) => kind,
			),
		).toEqual(props.map(({ asset }) => asset));
	},
);

it("recusa terreno a céu aberto e corredores estreitos", () => {
	const map = floorPlan();
	delete map.tiles["4,3"];
	expect(findStudioRoom(map, { col: 8, row: 7 })).toBeNull();
	expect(findStudioRoom(map, { col: 21, row: 8 })).toBeTruthy();
	const corridor = {
		...map,
		tiles: paintTiles({}, { col: 3, row: 3 }, { col: 12, row: 5 }, "room", map),
	};
	expect(findStudioRoom(corridor, { col: 8, row: 4 })).toBeNull();
});
