import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import { createInnDraft } from "./studio-inn";
import {
	type Cell,
	defaultLayers,
	type StudioMap,
	type Tiles,
} from "./studio-model";

import { createTempleDraft } from "./studio-temple";

export const DUNGEON_THEMES = {
	crypt: "Cripta",
	keep: "Posto de guarda",
	inn: "Estalagem",
	temple: "Templo",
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

type Connection = readonly [number, number];
const directions = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;
const pitch = 13;
const positionKey = ({ col, row }: Cell) => `${col},${row}`;

function dungeonLayout(
	count: DungeonRoomCount,
	range: (limit: number) => number,
) {
	const limit = count === 8 ? 3 : 2;
	const slots: Cell[] = [{ col: range(2) + 1, row: range(2) }];
	const indexes = new Map([[positionKey(slots[0]), 0]]);
	const connections: Connection[] = [];
	function adjacentSlots({ col, row }: Cell) {
		return directions
			.map(([dc, dr]) => ({ col: col + dc, row: row + dr }))
			.filter(
				(slot) =>
					slot.col >= 0 && slot.col <= limit && slot.row >= 0 && slot.row <= 2,
			);
	}
	while (slots.length < count) {
		const next = slots.flatMap((slot, parent) =>
			adjacentSlots(slot)
				.filter((neighbor) => !indexes.has(positionKey(neighbor)))
				.map((neighbor) => ({ parent, neighbor })),
		);
		const { parent, neighbor } = next[range(next.length)];
		connections.push([parent, slots.length]);
		indexes.set(positionKey(neighbor), slots.length);
		slots.push(neighbor);
	}

	const shortcuts = slots.flatMap((slot, from) =>
		adjacentSlots(slot).flatMap((neighbor) => {
			const to = indexes.get(positionKey(neighbor));
			if (
				to === undefined ||
				to <= from ||
				connections.some(
					([a, b]) => (a === from && b === to) || (a === to && b === from),
				)
			)
				return [];
			return [[from, to] as const];
		}),
	);
	// Um atalho quando o contorno permite, sem desconectar as salas extremas.
	if (shortcuts.length) connections.push(shortcuts[range(shortcuts.length)]);
	return { slots, connections };
}

function farthestRoom(count: number, connections: readonly Connection[]) {
	const seen = new Set([0]);
	const queue = [0];
	for (let i = 0; i < queue.length; i++) {
		const here = queue[i];
		for (const [a, b] of connections) {
			const next = a === here ? b : b === here ? a : undefined;
			if (next !== undefined && !seen.has(next)) {
				seen.add(next);
				queue.push(next);
			}
		}
	}
	return queue[count - 1];
}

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
): StudioMap {
	if (theme === "inn") return createInnDraft(count, seed);
	if (theme === "temple") return createTempleDraft(count, seed);
	const random = harborRandom(seed);
	const range = (limit: number) => Math.floor(random() * limit);
	const { slots, connections } = dungeonLayout(count, range);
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

	// Marca paredes e cantos em volta do espaço caminhável. Os segmentos
	// exportados pelo Studio seguem a mesma grade e as portas ficam nos vãos.
	for (const key of Object.keys(tiles)) {
		const [col, row] = key.split(",").map(Number);
		for (let dy = -1; dy <= 1; dy++) {
			for (let dx = -1; dx <= 1; dx++) {
				const wall = `${col + dx},${row + dy}`;
				tiles[wall] ??= "wall";
			}
		}
	}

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
	const props: readonly AssetId[] = crypt
		? ["sarcophagus", "pillar", "altar", "rocks"]
		: ["barrels", "weapon-rack", "workbench", "chest"];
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
		const row = range(2) ? top + 1 : bottom - 1;
		const type =
			index === goal ? (crypt ? "altar" : "chest") : props[range(props.length)];
		furnish(type, col, row, index === goal ? 2.1 : 1.8, range(4) * 90);
		if (index !== 0 && index % 2 === 0) {
			furnish(
				crypt ? "pillar" : "barrels",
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
	return map;
}
