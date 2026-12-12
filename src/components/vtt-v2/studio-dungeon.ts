import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import { createCanalDraft } from "./studio-canal";
import { createCavernDraft } from "./studio-cavern";
import {
	type DungeonLayout,
	dungeonLayout,
	encloseDungeon,
	farthestRoom,
} from "./studio-dungeon-layout";
import { createFortDraft } from "./studio-fort";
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

type Room = {
	center: Cell;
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

export function createDungeonDraft(
	theme: DungeonTheme,
	count: DungeonRoomCount,
	seed: number,
	layout: DungeonLayout = "exploration",
): StudioMap {
	if (theme === "canal") return createCanalDraft(count, seed);
	if (theme === "fort") return createFortDraft(count, seed);
	if (theme === "inn") return createInnDraft(count, seed);
	if (theme === "house") return createHouseDraft(count, seed);
	if (theme === "temple") return createTempleDraft(count, seed);
	if (theme === "cavern") return createCavernDraft(count, seed);
	if (theme === "volcano") return createVolcanoDraft(count, seed);
	const { map, rooms, goal } = createStoneDungeon(theme, count, seed, layout);
	return theme === "crypt" ? furnishCrypt(map, rooms, goal, seed) : map;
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

export function createCryptLevels(
	count: DungeonRoomCount,
	seed: number,
	[upperId, lowerId]: readonly [string, string] = [
		"crypt-upper-preview",
		"crypt-lower-preview",
	],
	layout: DungeonLayout = "exploration",
): [StudioMap, StudioMap] {
	const lowerSeed = (seed + 0x9e3779b9) >>> 0;
	const upper = createStoneDungeon("crypt", count, seed, layout);
	const lower = createStoneDungeon("crypt", count, lowerSeed, layout, true);
	const upperStair = cryptStair(upper.map, upper.deepRoom, 180);
	const lowerStair = cryptStair(lower.map, lower.map.token, 0);
	const upperMap: StudioMap = {
		...upper.map,
		id: upperId,
		locationGroup: upperId,
		props: [upperStair],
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
		furnishCrypt(upperMap, upper.rooms, upper.goal, seed),
		furnishCrypt(lowerMap, lower.rooms, lower.goal, lowerSeed, true),
	];
}

function furnishCrypt(
	map: StudioMap,
	rooms: readonly Room[],
	goal: number,
	seed: number,
	ossuary = false,
) {
	const sideThemes: readonly RoomFurnishing[] = ossuary
		? ["ossuary", "chapel", "ossuary"]
		: ["chapel", "crypt", "ossuary"];
	let sideRoom = 0;
	for (const [index, { center }] of rooms.entries()) {
		const room = findStudioRoom(map, center);
		if (!room) continue;
		const theme =
			index === 0
				? "cryptVestibule"
				: index === goal
					? "cryptSanctum"
					: sideThemes[sideRoom++ % sideThemes.length];
		const { props, effects } = furnishStudioRoom(
			map,
			room,
			theme,
			(seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0,
		);
		map.props.push(...props);
		map.effects.push(
			...effects.map((effect) => ({
				...effect,
				intensity: theme === "cryptSanctum" ? 75 : theme === "chapel" ? 61 : 46,
			})),
		);
	}
	return map;
}

function createStoneDungeon(
	theme: "crypt" | "keep",
	count: DungeonRoomCount,
	seed: number,
	layout: DungeonLayout,
	ossuary = false,
) {
	const random = harborRandom(seed);
	const range = (limit: number) => Math.floor(random() * limit);
	const { slots, connections } = dungeonLayout(count, range, layout);
	const startCol = Math.min(...slots.map(({ col }) => col));
	const startRow = Math.min(...slots.map(({ row }) => row));
	const stretchCol = Math.max(...slots.map(({ col }) => col)) - startCol;
	const stretchRow = Math.max(...slots.map(({ row }) => row)) - startRow;
	const width = stretchCol * pitch + pitch;
	const height = stretchRow * pitch + pitch;
	const rooms = slots.map(({ col, row }): Room => {
		const center = {
			col: (col - startCol) * pitch + 6,
			row: (row - startRow) * pitch + 6,
		};
		return {
			center,
			left: center.col - 2 - range(3),
			right: center.col + 2 + range(3),
			top: center.row - 2 - range(3),
			bottom: center.row + 2 + range(3),
		};
	});
	const tiles: Tiles = {};
	for (const { left, right, top, bottom } of rooms) {
		for (let row = top; row <= bottom; row++)
			for (let col = left; col <= right; col++)
				tiles[`${col},${row}`] = "floor";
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
		finish: { style: "cavern", seed },
		grid: true,
		layers: defaultLayers,
		token: centerOf(entry.col, entry.row),
	};
	const goal = farthestRoom(rooms.length, connections);
	if (!crypt) {
		const props: readonly AssetId[] = [
			"barrels",
			"weapon-rack",
			"workbench",
			"chest",
		];
		function furnish(
			id: AssetId,
			col: number,
			row: number,
			size: number,
			angle: number,
		) {
			const asset = ASSETS.find((item) => item.id === id);
			if (!asset) return;
			map.props.push({
				id: `dungeon-prop-${map.props.length}`,
				name: asset.name,
				asset: id,
				point: centerOf(col, row),
				size,
				angle,
				layer: "objects",
				audience: "everyone",
				visible: true,
			});
		}
		rooms.forEach(({ center, left, right, top, bottom }, index) => {
			const col = range(2) ? left + 1 : right - 1;
			const nearNorth = range(2) !== 0;
			const row = nearNorth ? top + 1 : bottom - 1;
			const type = index === goal ? "chest" : props[range(props.length)];
			furnish(type, col, row, index === goal ? 2.1 : 1.8, range(4) * 90);
			if (index !== 0 && index % 2 === 0) {
				furnish(
					"barrels",
					col === left + 1 ? right - 1 : left + 1,
					row,
					1.3,
					0,
				);
			}
			const leftWall = col === left + 1;
			const lamp = centerOf(leftWall ? left : right, center.row + 1);
			lamp.x += (leftWall ? -0.45 : 0.45) / width;
			map.effects.push({
				name: EFFECTS.lantern.label,
				layer: EFFECTS.lantern.layer,
				visible: true,
				audience: "everyone",
				speed: 42,
				id: `dungeon-light-${index}`,
				kind: "lantern",
				points: [lamp],
				intensity: index === goal ? 68 : 54,
			});
		});
	}
	const { col, row } = rooms[goal].center;
	if (ossuary) {
		map.effects.push({
			id: "ossuary-mist",
			kind: "mist",
			layer: EFFECTS.mist.layer,
			visible: true,
			audience: "everyone",
			points: [
				centerOf(col - 2, row - 2),
				centerOf(col + 2, row - 2),
				centerOf(col + 2, row + 2),
				centerOf(col - 2, row + 2),
			],
			name: "Bruma do ossuário",
			intensity: 35,
			speed: 22,
		});
	}
	return { map, rooms, goal, deepRoom: centerOf(col, row) };
}
