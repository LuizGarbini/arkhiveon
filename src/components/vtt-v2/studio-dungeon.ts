import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { createCanalDraft } from "./studio-canal";
import { createCavernDraft } from "./studio-cavern";
import {
	type DungeonLayout,
	dungeonLayout,
	dungeonSketchLayout,
	encloseDungeon,
	farthestRoom,
} from "./studio-dungeon-layout";
import { createFortDraft } from "./studio-fort";
import {
	cryptDescentClue,
	initialStudioEncounterPoints,
	studioEncounterClueAsset,
} from "./studio-generated-play";
import {
	furnishingDensity,
	type StudioGeneratorOptions,
} from "./studio-generator-options";
import { createHouseDraft } from "./studio-house";
import { createInnDraft } from "./studio-inn";
import {
	type Cell,
	defaultLayers,
	type MapProp,
	type StudioMap,
	type Tiles,
} from "./studio-model";

import { attachStudioPassage } from "./studio-passages";
import {
	findStudioRoom,
	furnishStudioRoom,
	type RoomFurnishing,
	studioRoomLabel,
} from "./studio-room-furnishing";
import { createTempleDraft } from "./studio-temple";
import { createVolcanoDraft } from "./studio-volcano";

export const DUNGEON_THEMES = {
	crypt: "Cripta",
	keep: "Posto de guarda",
	fort: "Fortim com pátio",
	canal: "Bairro do canal",
	inn: "Estalagem",
	house: "Casa de família",
	temple: "Templo",
	cavern: "Gruta inundada",
	volcano: "Forja vulcânica",
} as const;

export const DUNGEON_ROOM_COUNTS = [4, 6, 8] as const;

export type DungeonTheme = keyof typeof DUNGEON_THEMES;
export type DungeonRoomCount = (typeof DUNGEON_ROOM_COUNTS)[number];

export const DUNGEON_ROOM_DECORATIONS = [
	"crypt",
	"ossuary",
	"chapel",
	"library",
	"arcaneLab",
	"guard",
	"barracks",
	"command",
	"smithy",
	"innPantry",
	"vault",
] as const satisfies readonly RoomFurnishing[];
export type DungeonRoomDecoration = (typeof DUNGEON_ROOM_DECORATIONS)[number];
export type DungeonRoomDecorations = Readonly<
	Partial<Record<number, DungeonRoomDecoration>>
>;

type Room = {
	center: Cell;
	sketchCell?: number;
	left: number;
	right: number;
	top: number;
	bottom: number;
};

const pitch = 13;

function carvePassage(tiles: Tiles, a: Room, b: Room) {
	const horizontal = a.center.row === b.center.row;
	if (horizontal) {
		const [first, last] = a.center.col < b.center.col ? [a, b] : [b, a];
		for (let col = first.right + 1; col < last.left; col++) {
			tiles[`${col},${a.center.row}`] =
				col === first.right + 1 || col === last.left - 1 ? "door" : "floor";
		}
		return;
	}
	const [first, last] = a.center.row < b.center.row ? [a, b] : [b, a];
	for (let row = first.bottom + 1; row < last.top; row++) {
		tiles[`${a.center.col},${row}`] =
			row === first.bottom + 1 || row === last.top - 1 ? "door" : "floor";
	}
}

function carveRoom(
	tiles: Tiles,
	{ center, left, right, top, bottom }: Room,
	shape: "rectangular" | "chamfered" | "recessed",
	corner: number,
) {
	// Preserve a three-cell cross through the center. Doors, stairs and the
	// spawn point use those axes, regardless of the outer shape.
	for (let row = top; row <= bottom; row++) {
		for (let col = left; col <= right; col++) {
			const nearAxis =
				Math.abs(col - center.col) < 2 || Math.abs(row - center.row) < 2;
			const edgeX = Math.min(col - left, right - col);
			const edgeY = Math.min(row - top, bottom - row);
			const cornerX = corner % 2 === 0 ? col - left : right - col;
			const cornerY = corner < 2 ? row - top : bottom - row;
			const cut =
				shape === "chamfered"
					? edgeX + edgeY < 2
					: shape === "recessed" && cornerX < 2 && cornerY < 2;
			if (nearAxis || !cut) tiles[`${col},${row}`] = "floor";
		}
	}
}

export function createDungeonDraft(
	theme: DungeonTheme,
	count: DungeonRoomCount,
	seed: number,
	layout: DungeonLayout = "exploration",
	withEncounter = false,
	decorVariation = 0,
	sketch?: readonly number[],
	closedPassages?: readonly number[],
	destinationCell?: number,
	roomDecorations?: DungeonRoomDecorations,
	options: StudioGeneratorOptions = {},
): StudioMap {
	const { density } = options;
	if (theme === "canal")
		return createCanalDraft(count, seed, undefined, undefined, density);
	if (theme === "fort") return createFortDraft(count, seed, options);
	if (theme === "inn") return createInnDraft(count, seed, density);
	if (theme === "house")
		return createHouseDraft(count, seed, undefined, density);
	if (theme === "temple") return createTempleDraft(count, seed, options);
	if (theme === "cavern") return createCavernDraft(count, seed, options);
	if (theme === "volcano") return createVolcanoDraft(count, seed, options);
	const { map, rooms, goal } = createStoneDungeon(
		theme,
		count,
		seed,
		layout,
		sketch,
		closedPassages,
		destinationCell,
	);
	if (theme === "crypt") map.props.push(surfaceStair(map, rooms[0]));
	return furnishDungeon(map, rooms, goal, seed, theme, {
		withEncounter,
		decorVariation,
		roomDecorations,
		density,
	});
}

function cryptStair(
	map: StudioMap,
	landing: MapProp["point"],
	angle: number,
): MapProp {
	return {
		id: "crypt-level-stair",
		name: "Escada de pedra",
		asset: "stone-stair",
		point: { x: landing.x, y: landing.y - 1.55 / map.height },
		size: 2.05,
		angle,
		layer: "objects",
		audience: "everyone",
		visible: true,
	};
}

/**
 * A escada da superfície encosta numa parede sem porta da sala de entrada. Se os
 * quatro lados tiverem porta, ela ocupa um canto fora do eixo das passagens.
 */
function surfaceStair(
	map: StudioMap,
	{ center, left, right, top, bottom }: Room,
): MapProp {
	const size = 1.9;
	const inset = size / 2;
	const x = center.col + 0.5;
	const y = center.row + 0.5;
	const sides = [
		{ door: [center.col, top - 1], point: [x, top + inset], angle: 0 },
		{ door: [left - 1, center.row], point: [left + inset, y], angle: 270 },
		{
			door: [right + 1, center.row],
			point: [right + 1 - inset, y],
			angle: 90,
		},
		{
			door: [center.col, bottom + 1],
			point: [x, bottom + 1 - inset],
			angle: 180,
		},
	];
	const free = sides.find(
		({ door: [col, row] }) => map.tiles[`${col},${row}`] !== "door",
	);
	const [stairX, stairY] = free?.point ?? [left + inset, top + inset];
	return {
		id: "crypt-surface-stair",
		name: "Escada para a superfície",
		asset: "stone-stair",
		point: { x: stairX / map.width, y: stairY / map.height },
		size,
		angle: free?.angle ?? 0,
		layer: "objects",
		audience: "everyone",
		visible: true,
	};
}

export function createCryptLevels(
	count: DungeonRoomCount,
	seed: number,
	[upperId, lowerId]: readonly [string, string] = [
		"crypt-upper-preview",
		"crypt-lower-preview",
	],
	layout: DungeonLayout = "exploration",
	withEncounter = false,
	[upperDecor, lowerDecor]: readonly [number, number] = [0, 0],
	upperSketch?: readonly number[],
	lowerSketch?: readonly number[],
	[upperClosed, lowerClosed]: readonly [
		upper?: readonly number[],
		lower?: readonly number[],
	] = [],
	[upperDestination, lowerDestination]: readonly [
		upper?: number,
		lower?: number,
	] = [],
	[upperRooms, lowerRooms]: readonly [
		upper?: DungeonRoomDecorations,
		lower?: DungeonRoomDecorations,
	] = [],
	{ density }: StudioGeneratorOptions = {},
): [StudioMap, StudioMap] {
	const lowerSeed = (seed + 0x9e3779b9) >>> 0;
	const upper = createStoneDungeon(
		"crypt",
		count,
		seed,
		layout,
		upperSketch,
		upperClosed,
		upperDestination,
	);
	const lower = createStoneDungeon(
		"crypt",
		count,
		lowerSeed,
		layout,
		lowerSketch,
		lowerClosed,
		lowerDestination,
	);
	const upperStair = cryptStair(upper.map, upper.deepRoom, 180);
	const lowerStair = cryptStair(lower.map, lower.map.token, 0);
	const upperMap: StudioMap = {
		...upper.map,
		id: upperId,
		locationGroup: upperId,
		props: [upperStair, surfaceStair(upper.map, upper.rooms[0])],
		doors: [
			attachStudioPassage(
				upper.map,
				{
					id: `${upperId}-descent`,
					label: "Descer ao ossuário",
					point: upper.deepRoom,
					target: { mapId: lowerId },
				},
				upperStair,
			),
		],
	};
	const lowerMap: StudioMap = {
		...lower.map,
		id: lowerId,
		locationGroup: upperId,
		name: "Ossuário inferior",
		props: [lowerStair],
		doors: [
			attachStudioPassage(
				lower.map,
				{
					id: `${lowerId}-ascent`,
					label: "Subir para a cripta",
					point: lower.map.token,
					target: { mapId: upperId },
				},
				lowerStair,
			),
		],
	};
	return [
		furnishDungeon(upperMap, upper.rooms, upper.goal, seed, "crypt", {
			withDescentClue: withEncounter,
			decorVariation: upperDecor,
			roomDecorations: upperRooms,
			density,
		}),
		furnishDungeon(lowerMap, lower.rooms, lower.goal, lowerSeed, "crypt", {
			ossuary: true,
			withEncounter,
			decorVariation: lowerDecor,
			roomDecorations: lowerRooms,
			density,
		}),
	];
}

const keepRooms: readonly RoomFurnishing[] = [
	"barracks",
	"command",
	"smithy",
	"innPantry",
];
const cryptRooms: readonly RoomFurnishing[] = ["chapel", "crypt", "ossuary"];
const ossuaryRooms: readonly RoomFurnishing[] = [
	"ossuary",
	"chapel",
	"ossuary",
];

function furnishDungeon(
	map: StudioMap,
	rooms: readonly Room[],
	goal: number,
	seed: number,
	theme: "crypt" | "keep",
	{
		ossuary = false,
		withEncounter = false,
		withDescentClue = false,
		decorVariation = 0,
		roomDecorations,
		density,
	}: {
		density?: StudioGeneratorOptions["density"];
		ossuary?: boolean;
		withEncounter?: boolean;
		withDescentClue?: boolean;
		decorVariation?: number;
		roomDecorations?: DungeonRoomDecorations;
	} = {},
) {
	const keep = theme === "keep";
	const entry = keep ? "guard" : "cryptVestibule";
	const destination = keep ? "vault" : "cryptSanctum";
	const sideThemes = keep ? keepRooms : ossuary ? ossuaryRooms : cryptRooms;
	let sideRoom = 0;
	map.roomLabels = [];
	for (const [index, { center, sketchCell }] of rooms.entries()) {
		const room = findStudioRoom(map, center);
		if (!room) continue;
		const automatic =
			index === 0
				? entry
				: index === goal
					? destination
					: sideThemes[sideRoom++ % sideThemes.length];
		const purpose =
			index !== 0 && index !== goal && sketchCell !== undefined
				? (roomDecorations?.[sketchCell] ?? automatic)
				: automatic;

		if (purpose === "barracks" || purpose === "command") {
			for (const { col, row } of room.cells)
				map.tiles[`${col},${row}`] = "wood";
		} else if (purpose === "vault") {
			for (const { col, row } of room.cells) {
				if (
					col > room.left &&
					col < room.right &&
					row > room.top &&
					row < room.bottom
				)
					map.tiles[`${col},${row}`] = "pavers";
			}
		}

		map.roomLabels.push(studioRoomLabel(map, center, purpose));
		const hasPreparedContent =
			(withDescentClue && index === 0) || (withEncounter && index === goal);
		const roomSeed = seed + Math.imul(index + 1, 0x9e3779b9);
		const decorSeed = hasPreparedContent
			? roomSeed
			: roomSeed + Math.imul(decorVariation, 0x85ebca6b);
		const { props, effects } = furnishStudioRoom(
			map,
			room,
			purpose,
			decorSeed >>> 0,
			furnishingDensity(density),
			undefined,
			withDescentClue && index === 0
				? cryptDescentClue.asset
				: withEncounter && index === goal
					? studioEncounterClueAsset(theme)
					: undefined,
		);
		const intensity = keep
			? purpose === "vault" || purpose === "command"
				? 68
				: purpose === "barracks"
					? 47
					: 56
			: purpose === "cryptSanctum"
				? 75
				: purpose === "chapel"
					? 61
					: 46;
		map.props.push(...props);
		map.effects.push(...effects.map((effect) => ({ ...effect, intensity })));
		if (purpose === "cryptSanctum") {
			if (props.some(({ asset }) => asset === "crypt-bell"))
				map.ambiencePreset = "crypt";
			map.effects.push({
				id: ossuary ? "ossuary-mist" : "sanctum-mist",
				kind: "mist",
				layer: EFFECTS.mist.layer,
				visible: true,
				audience: "everyone",
				points: [
					[-1, -1.9],
					[1, -1.9],
					[1.9, -1],
					[1.9, 1],
					[1, 1.9],
					[-1, 1.9],
					[-1.9, 1],
					[-1.9, -1],
				].map(([x, y]) => ({
					x: (center.col + 0.5 + x) / map.width,
					y: (center.row + 0.5 + y) / map.height,
				})),
				name: ossuary ? "Bruma do ossuário" : "Bruma do santuário",
				intensity: ossuary ? 44 : 32,
				speed: 22,
			});
		}
		if (withDescentClue && index === 0) {
			const basin = props.find(({ asset }) => asset === cryptDescentClue.asset);
			if (basin)
				map.generatedClue = { kind: "crypt-descent", propId: basin.id };
		}
		if (withEncounter && index === goal) {
			const clue = props.find(
				({ asset }) => asset === studioEncounterClueAsset(theme),
			);
			const roomAnchor = {
				x: (center.col + 0.5) / map.width,
				y: (center.row + 0.5) / map.height,
			};
			const enemyPoints = initialStudioEncounterPoints(
				map,
				room,
				roomAnchor,
				clue?.point,
			);
			map.generatedEncounter = {
				theme,
				cluePropId: clue?.id,
				roomAnchor,
				enemyPoints,
			};
		}
	}
	map.effects.push(...passageLights(map, rooms));
	return map;
}

/** Uma arandela no meio de cada corredor conduz o olhar de uma sala à outra. */
function passageLights(map: StudioMap, rooms: readonly Room[]) {
	const passage = (col: number, row: number) =>
		map.tiles[`${col},${row}`] === "floor" &&
		!rooms.some(
			({ left, right, top, bottom }) =>
				col >= left && col <= right && row >= top && row <= bottom,
		);
	const lights: StudioMap["effects"] = [];
	for (let row = 0; row < map.height; row++)
		for (let col = 0; col < map.width; col++) {
			if (!passage(col, row)) continue;
			for (const [dx, dy] of [
				[1, 0],
				[0, 1],
			]) {
				// Comece na ponta do corredor, logo depois da porta.
				if (map.tiles[`${col - dx},${row - dy}`] !== "door") continue;
				let length = 1;
				while (passage(col + dx * length, row + dy * length)) length++;
				const middle = Math.floor(length / 2);
				const cell = { col: col + dx * middle, row: row + dy * middle };
				const wall = { col: cell.col - dy, row: cell.row - dx };
				if (length < 3 || map.tiles[`${wall.col},${wall.row}`] !== "wall")
					continue;
				lights.push({
					id: `passage-light-${lights.length}`,
					kind: "lantern",
					name: EFFECTS.lantern.label,
					points: [
						{
							x: ((cell.col + wall.col) / 2 + 0.5) / map.width,
							y: ((cell.row + wall.row) / 2 + 0.5) / map.height,
						},
					],
					layer: EFFECTS.lantern.layer,
					visible: true,
					audience: "everyone",
					intensity: 38,
					speed: 42,
				});
			}
		}
	return lights;
}

function createStoneDungeon(
	theme: "crypt" | "keep",
	count: DungeonRoomCount,
	seed: number,
	layout: DungeonLayout,
	sketch?: readonly number[],
	closedPassages?: readonly number[],
	destinationCell?: number,
) {
	const random = harborRandom(seed);
	const range = (limit: number) => Math.floor(random() * limit);
	const drawnLayout = sketch && dungeonSketchLayout(sketch, closedPassages);
	const { slots, connections } =
		drawnLayout ?? dungeonLayout(count, range, layout);
	const startCol = Math.min(...slots.map(({ col }) => col));
	const startRow = Math.min(...slots.map(({ row }) => row));
	const stretchCol = Math.max(...slots.map(({ col }) => col)) - startCol;
	const stretchRow = Math.max(...slots.map(({ row }) => row)) - startRow;
	const width = stretchCol * pitch + pitch;
	const height = stretchRow * pitch + pitch;
	const rooms = slots.map(({ col, row }, index): Room => {
		const center = {
			col: (col - startCol) * pitch + 6,
			row: (row - startRow) * pitch + 6,
		};
		return {
			center,
			sketchCell: drawnLayout ? sketch?.[index] : undefined,
			left: center.col - 2 - range(3),
			right: center.col + 2 + range(3),
			top: center.row - 2 - range(3),
			bottom: center.row + 2 + range(3),
		};
	});
	const chosenGoal =
		drawnLayout && destinationCell !== undefined
			? (sketch?.indexOf(destinationCell) ?? -1)
			: -1;
	const goal =
		chosenGoal > 0 ? chosenGoal : farthestRoom(rooms.length, connections);
	const tiles: Tiles = {};
	for (const [index, room] of rooms.entries()) {
		const shape =
			index === goal
				? "chamfered"
				: index === 0 || range(3) === 0
					? "rectangular"
					: "recessed";
		carveRoom(tiles, room, shape, range(4));
	}
	for (const [a, b] of connections) carvePassage(tiles, rooms[a], rooms[b]);

	encloseDungeon(tiles);

	const centerOf = (col: number, row: number) => ({
		x: (col + 0.5) / width,
		y: (row + 0.5) / height,
	});
	const entry = rooms[0].center;
	const crypt = theme === "crypt";
	const map: StudioMap = {
		id: "dungeon-preview",
		name: crypt ? "Cripta esquecida" : "Posto de guarda",
		width,
		height,
		tiles,
		props: [],
		effects: [],
		finish: { style: crypt ? "crypt" : "stonework", seed },
		ambiencePreset: crypt ? "cave" : "hearth",
		grid: true,
		layers: defaultLayers,
		token: centerOf(entry.col, entry.row),
	};
	const { col, row } = rooms[goal].center;
	return { map, rooms, goal, deepRoom: centerOf(col, row) };
}
