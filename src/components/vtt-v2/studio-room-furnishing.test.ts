import { expect, it } from "vitest";
import { readStudioFurniture } from "@/lib/vtt/studio-furniture";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { createCryptLevels } from "./studio-dungeon";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { prepareStudioGeneratedPlay } from "./studio-generated-play";
import { makeMap, paintTiles, resizeStudioMap, tileAt } from "./studio-model";
import {
	findStudioRoom,
	furnishStudioRoom,
	keepStudioFurnishing,
	roomFurnishingPreview,
	withoutStudioRoomFurnishing,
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
	const [entryLamp, backLamp] = draft.effects.map(({ points: [point] }) => ({
		x: point.x * map.width,
		y: point.y * map.height,
	}));
	const distanceToEntrance = Math.min(
		...Array.from(room.entrances, (key) => {
			const [col, row] = key.split(",").map(Number);
			return Math.hypot(col + 0.5 - entryLamp.x, row + 0.5 - entryLamp.y);
		}),
	);
	expect(distanceToEntrance).toBeLessThan(1.5);
	expect(
		Math.hypot(entryLamp.x - backLamp.x, entryLamp.y - backLamp.y),
	).toBeGreaterThan(8);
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

it("refaz só a mobília gerada que ainda está na sala selecionada", () => {
	const map = floorPlan();
	const first = findStudioRoom(map, { col: 8, row: 7 });
	const second = findStudioRoom(map, { col: 21, row: 8 });
	if (!first || !second) throw Error("Salas não encontradas");
	const library = furnishStudioRoom(map, first, "library", 1);
	const vault = furnishStudioRoom(map, second, "vault", 2);
	const movedPoint = { x: 20.5 / map.width, y: 8.5 / map.height };
	const lastObject = library.props.at(-1);
	if (!lastObject || !library.effects[0]) throw Error("Biblioteca sem mobília");
	const moved = { ...lastObject, point: movedPoint };
	const cabinet = {
		...library.props[0],
		id: "estante-do-mestre",
		point: { x: 6.5 / map.width, y: 6.5 / map.height },
	};
	const lantern = {
		...library.effects[0],
		id: "arandela-do-mestre",
	};
	const furnished = {
		...map,
		props: [...library.props.slice(0, -1), moved, cabinet, ...vault.props],
		effects: [...library.effects, lantern, ...vault.effects],
	};

	expect(withoutStudioRoomFurnishing(map, first)).toBe(map);
	const cleared = withoutStudioRoomFurnishing(furnished, first);
	expect(cleared.tiles).toBe(furnished.tiles);
	expect(cleared.props).toEqual([moved, cabinet, ...vault.props]);
	expect(cleared.effects).toEqual([lantern, ...vault.effects]);
	const smithy = furnishStudioRoom(cleared, first, "smithy", 4);
	expect(smithy.props.map(({ asset }) => asset)).toContain("blacksmith-forge");
	expect(
		smithy.props.every(({ id }) => !cleared.props.some((p) => p.id === id)),
	).toBe(true);
	expect(furnished.props).toContain(library.props[0]);
	expect(furnished.effects).toContain(library.effects[0]);
});

it.each([
	["library", ["bookcase", "table"]],
	["smithy", ["blacksmith-forge", "anvil"]],
	["arcaneLab", ["arcane-machine", "spell-lectern", "scrying-orb"]],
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

it("mobilia uma capela com menos peças para deixar espaço no tabuleiro", () => {
	const map = floorPlan();
	const room = findStudioRoom(map, { col: 8, row: 7 });
	if (!room) throw Error("Sala não encontrada");
	const essential = furnishStudioRoom(map, room, "chapel", 159, "essential");
	const full = furnishStudioRoom(map, room, "chapel", 159, "full");
	expect(essential.props.map(({ asset }) => asset)).toEqual([
		"marble-shrine",
		"pew",
	]);
	expect(essential.effects).toHaveLength(1);
	expect(full.props.map(({ asset }) => asset)).toContain("holy-basin");
	expect(full.effects).toHaveLength(2);
});

it("renova a sala após ampliar o mapa e preserva as peças ajustadas e a passagem ligada a um móvel", () => {
	const map = floorPlan();
	const room = findStudioRoom(map, { col: 8, row: 7 });
	if (!room) throw Error("Sala não encontrada");
	const { props, effects } = furnishStudioRoom(map, room, "guard", 159);
	const model = keepStudioFurnishing({ ...props[0], angle: 73 });
	const torch = keepStudioFurnishing({ ...effects[0], intensity: 80 });
	const doorway = {
		id: "saída",
		label: "Saída",
		point: props[1].point,
		target: { mapId: "corredor" },
		anchor: { propId: props[1].id, offset: { x: 0, y: 0 } },
	};
	const extended = resizeStudioMap(
		{
			...map,
			props: [model, ...props.slice(1)],
			effects: [torch, ...effects.slice(1)],
			doors: [doorway],
		},
		32,
		22,
		{ col: 3, row: 4 },
	);
	if (!extended) throw Error("Mapa não ampliado");
	const newRoom = findStudioRoom(extended, { col: 11, row: 11 });
	if (!newRoom) throw Error("Sala não encontrada após ampliar");
	const cleared = withoutStudioRoomFurnishing(extended, newRoom);
	expect(cleared.props).toEqual(extended.props.slice(0, 2));
	expect(cleared.props[0]).toMatchObject({ id: model.id, angle: 73 });
	expect(cleared.effects).toEqual(extended.effects.slice(0, 1));
	expect(cleared.effects[0]).toMatchObject({ id: torch.id, intensity: 80 });
	expect(cleared.doors).toBe(extended.doors);
});

it("renova as duas salas da cripta sem perder as pistas, o encontro ou o primeiro móvel do tema", () => {
	const [upper, lower] = createCryptLevels(6, 159, undefined, "loop", true);
	for (const map of [upper, lower]) {
		const clueId =
			map.generatedClue?.propId ?? map.generatedEncounter?.cluePropId;
		const clue = map.props.find(({ id }) => id === clueId);
		if (!clue) throw Error("Objeto com pista ausente");
		const room = findStudioRoom(map, tileAt(clue.point, map));
		if (!room) throw Error("Sala com pista ausente");

		const cleared = withoutStudioRoomFurnishing(map, room);
		expect(cleared.props.find(({ id }) => id === clue.id)).toBe(clue);
		expect(cleared.props).toContain(
			map.props.find(({ asset }) => asset === "stone-stair"),
		);
		const next = furnishStudioRoom(cleared, room, "smithy", 4);
		expect(next.props.map(({ asset }) => asset)).toContain("blacksmith-forge");
		const remade = {
			...cleared,
			props: [...cleared.props, ...next.props],
			effects: [...cleared.effects, ...next.effects],
		};
		const originalPlay = prepareStudioGeneratedPlay(map, map.id);
		const revisedPlay = prepareStudioGeneratedPlay(remade, map.id);
		expect(revisedPlay?.discoveries).toEqual(
			originalPlay?.discoveries.map((entry) => ({
				...entry,
				id: expect.any(String),
			})),
		);
		expect(revisedPlay?.enemies).toEqual(
			originalPlay?.enemies.map((entry) => ({
				...entry,
				id: expect.any(String),
			})),
		);
		expect(withoutStudioRoomFurnishing(remade, room).props).toEqual(
			cleared.props,
		);
	}
});

it.each([
	{ wall: "3,8", entrance: 4.5, altarAngle: 90, approach: 1 },
	{ wall: "13,8", entrance: 12.5, altarAngle: 270, approach: -1 },
])(
	"organiza o altar e as tochas em torno da entrada $wall",
	({ wall, entrance, altarAngle, approach }) => {
		const map = floorPlan();
		map.tiles["3,8"] = "wall";
		map.tiles[wall] = "door";
		map.token = { x: entrance / map.width, y: 8.5 / map.height };
		const room = findStudioRoom(map, { col: 8, row: 7 });
		if (!room) throw Error("Sala não encontrada.");
		const { props, effects } = furnishStudioRoom(
			map,
			room,
			"cryptSanctum",
			159,
		);
		const altar = props.find(({ asset }) => asset === "altar");
		if (!altar) throw Error("Altar não encontrado.");
		expect(altar.angle).toBe(altarAngle);
		expect(altar.point.y * map.height).toBeCloseTo(8.5);
		expect((altar.point.x * map.width - entrance) * approach).toBeGreaterThan(
			7,
		);
		expect(props.map(({ asset }) => asset)).toContain("crypt-bell");
		const [entryLamp, altarLamp] = effects.map(({ points }) => points[0]);
		expect(entryLamp).toBeDefined();
		expect(altarLamp).toBeDefined();
		expect(
			Math.hypot(
				entryLamp.x * map.width - entrance,
				entryLamp.y * map.height - 8.5,
			),
		).toBeLessThan(1.5);
		expect(
			Math.hypot(
				(altarLamp.x - altar.point.x) * map.width,
				(altarLamp.y - altar.point.y) * map.height,
			),
		).toBeLessThan(2);
	},
);

it("orienta o santuário pela porta que o grupo alcança pelo corredor", () => {
	const map = floorPlan();
	map.tiles["13,8"] = "door";
	for (let row = 1; row <= 8; row++) map.tiles[`14,${row}`] = "floor";
	for (let col = 1; col <= 14; col++) map.tiles[`${col},1`] = "floor";
	for (let row = 1; row <= 6; row++) map.tiles[`1,${row}`] = "floor";
	map.token = { x: 1.5 / map.width, y: 6.5 / map.height };
	const room = findStudioRoom(map, { col: 8, row: 7 });
	if (!room) throw Error("Sala não encontrada.");
	const { props } = furnishStudioRoom(map, room, "cryptSanctum", 159);
	expect(props.find(({ asset }) => asset === "altar")?.angle).toBe(270);
});
