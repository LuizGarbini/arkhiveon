import type { DungeonRoomCount } from "./studio-dungeon";
import type { Cell, Tiles } from "./studio-model";

type Connection = readonly [number, number];
export const dungeonDirections = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;
const positionKey = ({ col, row }: Cell) => `${col},${row}`;

export function dungeonLayout(
	count: DungeonRoomCount,
	range: (limit: number) => number,
) {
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
