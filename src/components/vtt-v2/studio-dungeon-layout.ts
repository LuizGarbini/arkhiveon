import type { DungeonRoomCount } from "./studio-dungeon";
import type { Cell, Tiles } from "./studio-model";

type Connection = readonly [number, number];

export type DungeonLayout = "exploration" | "linear" | "loop";
export const dungeonDirections = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;
const positionKey = ({ col, row }: Cell) => `${col},${row}`;

function orderedDungeonLayout(
	count: DungeonRoomCount,
	range: (limit: number) => number,
	layout: "linear" | "loop",
) {
	let path: Cell[];
	if (layout === "loop") {
		// An even number of rooms fits around a small rectangular perimeter.
		const maxCol = count === 4 ? 1 : 2;
		const maxRow = count === 8 ? 2 : 1;
		path = [];
		for (let col = 0; col < maxCol; col++) path.push({ col, row: 0 });
		for (let row = 0; row < maxRow; row++) path.push({ col: maxCol, row });
		for (let col = maxCol; col > 0; col--) path.push({ col, row: maxRow });
		for (let row = maxRow; row > 0; row--) path.push({ col: 0, row });
		const entrance = range(count);
		path = [...path.slice(entrance), ...path.slice(0, entrance)];
	} else {
		const turn = 1 + range(count - 2);
		path = Array.from({ length: count }, (_, index) => ({
			col: Math.min(index, turn),
			row: Math.max(0, index - turn),
		}));
	}
	const flipCol = range(2) ? -1 : 1;
	const flipRow = range(2) ? -1 : 1;
	const transpose = range(2) === 1;
	const slots = path.map(({ col, row }) =>
		transpose
			? { col: row * flipCol, row: col * flipRow }
			: { col: col * flipCol, row: row * flipRow },
	);
	const connections: Connection[] = Array.from(
		{ length: count - 1 },
		(_, index) => [index, index + 1],
	);
	if (layout === "loop") connections.push([count - 1, 0]);
	return { slots, connections };
}

export function dungeonLayout(
	count: DungeonRoomCount,
	range: (limit: number) => number,
	layout: DungeonLayout = "exploration",
) {
	if (layout !== "exploration")
		return orderedDungeonLayout(count, range, layout);
	const limit = count === 8 ? 3 : 2;
	const slots: Cell[] = [{ col: range(2) + 1, row: range(2) }];
	const indexes = new Map([[positionKey(slots[0]), 0]]);
	const connections: Connection[] = [];
	function adjacentSlots({ col, row }: Cell) {
		return dungeonDirections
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

export const DUNGEON_SKETCH_SIDE = 4;
export const DUNGEON_SKETCH_MAX_ROOMS = 8;

export function dungeonSketchCell(index: number): Cell {
	return {
		col: index % DUNGEON_SKETCH_SIDE,
		row: Math.floor(index / DUNGEON_SKETCH_SIDE),
	};
}

function sketchNeighbors(a: Cell, b: Cell) {
	return Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1;
}

export function sketchPassageKey(a: number, b: number) {
	return Math.min(a, b) * DUNGEON_SKETCH_SIDE ** 2 + Math.max(a, b);
}

export function dungeonSketchLayout(
	cells: readonly number[],
	closed: readonly number[] = [],
) {
	if (
		cells.length < 1 ||
		cells.length > DUNGEON_SKETCH_MAX_ROOMS ||
		new Set(cells).size !== cells.length ||
		cells.some(
			(cell) =>
				!Number.isInteger(cell) || cell < 0 || cell >= DUNGEON_SKETCH_SIDE ** 2,
		)
	)
		return;

	const slots = cells.map(dungeonSketchCell);
	const connections: Connection[] = [];
	const essential: Connection[] = [];
	const blocked = new Set(closed);
	const seen = new Set([0]);
	const queue = [0];
	for (const here of queue) {
		for (const [next, slot] of slots.entries()) {
			if (
				!sketchNeighbors(slots[here], slot) ||
				blocked.has(sketchPassageKey(cells[here], cells[next]))
			)
				continue;
			if (here < next) connections.push([here, next]);
			if (seen.has(next)) continue;
			seen.add(next);
			queue.push(next);
			essential.push([Math.min(here, next), Math.max(here, next)]);
		}
	}
	if (seen.size === slots.length) return { slots, connections, essential };
}

export function farthestRoom(
	count: number,
	connections: readonly Connection[],
) {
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

export function encloseDungeon(tiles: Tiles) {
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
}
