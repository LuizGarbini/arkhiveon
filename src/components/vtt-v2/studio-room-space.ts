import type { AssetId } from "./studio-assets";
import {
	type Cell,
	hasStudioRockWalls,
	isStudioRoomFloor,
	type MapProp,
	type StudioMap,
} from "./studio-model";

/** Arte rente ao chão: há gente e móvel por cima. */
export const FLAT_ASSETS: ReadonlySet<AssetId> = new Set([
	"rug",
	"royal-carpet",
	"temple-mosaic",
	"summoning-circle",
	"autumn-leaves",
	"molten-crack",
	"barred-hatch",
]);

export const directions = [
	{ col: 1, row: 0 },
	{ col: 0, row: 1 },
	{ col: -1, row: 0 },
	{ col: 0, row: -1 },
] as const;
export const keyOf = ({ col, row }: Cell) => `${col},${row}`;
export const shift = (cell: Cell, toward: Cell) => ({
	col: cell.col + toward.col,
	row: cell.row + toward.row,
});

export function findStudioRoom(map: StudioMap, start: Cell) {
	if (!isStudioRoomFloor(map.tiles[keyOf(start)])) return null;

	const cells = [start];
	const inside = new Set([keyOf(start)]);
	const entrances = new Set<string>();
	const edges: { cell: Cell; wall: Cell; side: number }[] = [];
	let left = start.col;
	let right = start.col;
	let top = start.row;
	let bottom = start.row;
	for (let index = 0; index < cells.length; index++) {
		const cell = cells[index];
		left = Math.min(left, cell.col);
		right = Math.max(right, cell.col);
		top = Math.min(top, cell.row);
		bottom = Math.max(bottom, cell.row);
		for (const [side, direction] of directions.entries()) {
			const neighbor = shift(cell, direction);
			const neighborKey = keyOf(neighbor);
			if (inside.has(neighborKey)) continue;
			if (
				neighbor.col < 0 ||
				neighbor.col >= map.width ||
				neighbor.row < 0 ||
				neighbor.row >= map.height
			)
				return null;
			const tile = map.tiles[neighborKey];
			if (tile === "wall") edges.push({ cell, wall: neighbor, side });
			else if (tile === "door") entrances.add(keyOf(cell));
			else if (tile === "window") continue;
			else if (isStudioRoomFloor(tile)) {
				cells.push(neighbor);
				inside.add(neighborKey);
			} else return null;
		}
	}
	if (cells.length < 9 || right - left < 2 || bottom - top < 2) return null;
	return { cells, inside, entrances, edges, left, right, top, bottom };
}

export type StudioRoom = NonNullable<ReturnType<typeof findStudioRoom>>;
export type FloorPoint = { x: number; y: number };

export function footprint(point: FloorPoint, radius: number) {
	const cells: string[] = [];
	for (
		let row = Math.floor(point.y - radius);
		row <= Math.floor(point.y + radius);
		row++
	) {
		for (
			let col = Math.floor(point.x - radius);
			col <= Math.floor(point.x + radius);
			col++
		)
			cells.push(keyOf({ col, row }));
	}
	return cells;
}

/** Meia largura da área que a peça ocupa na grade, também quando está girada
 * fora dos ângulos retos. */
export function propReach({ size, angle }: Pick<MapProp, "size" | "angle">) {
	if (!Number.isFinite(angle) || angle % 90 === 0) return size * 0.5;
	const radians = (angle * Math.PI) / 180;
	return (
		size * 0.5 * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)))
	);
}

export function walk(
	room: Pick<StudioRoom, "inside">,
	blocked: ReadonlySet<string>,
	start: Cell,
) {
	if (blocked.has(keyOf(start))) return new Set<string>();
	const seen = new Set([keyOf(start)]);
	const queue = [start];
	for (let index = 0; index < queue.length; index++) {
		for (const direction of directions) {
			const cell = shift(queue[index], direction);
			const key = keyOf(cell);
			if (seen.has(key) || blocked.has(key) || !room.inside.has(key)) continue;
			seen.add(key);
			queue.push(cell);
		}
	}
	return seen;
}

function disc(radius: number) {
	const cells: Cell[] = [];
	for (let row = -Math.floor(radius); row <= radius; row++)
		for (let col = -Math.floor(radius); col <= radius; col++)
			if (Math.hypot(col, row) <= radius) cells.push({ col, row });
	return cells;
}

// O disco menor cabe numa câmara e não cabe num túnel de três casas. Os maiores
// separam salões ligados por uma boca larga.
const roomyDisc = disc(2.3);
const hallDiscs = [disc(3.2), disc(3.7), disc(4.2)];
const HALL_CELLS = 150;
const MAX_COLUMN_CELLS = 4;
const MAX_NOOK_CELLS = 12;

/** Agrupa casas vizinhas, até a distância dada em cada eixo. */
function clusters(keys: ReadonlySet<string>, reach = 1) {
	const seen = new Set<string>();
	const groups: Cell[][] = [];
	for (const key of keys) {
		if (seen.has(key)) continue;
		const [col, row] = key.split(",").map(Number);
		const group = [{ col, row }];
		seen.add(key);
		for (const cell of group)
			for (let dy = -reach; dy <= reach; dy++)
				for (let dx = -reach; dx <= reach; dx++) {
					const next = { col: cell.col + dx, row: cell.row + dy };
					const nextKey = keyOf(next);
					if (seen.has(nextKey) || !keys.has(nextKey)) continue;
					seen.add(nextKey);
					group.push(next);
				}
		groups.push(group);
	}
	return groups;
}

/**
 * Grutas não têm portas: o piso todo é um espaço só, e a água fica no meio
 * dele. A câmara é o trecho largo em volta da casa tocada; os túneis que saem
 * dela contam como entradas.
 */
function findStudioChamber(
	map: StudioMap,
	start: Cell,
): StudioRoom | null | undefined {
	const open = new Set([keyOf(start)]);
	const region = [start];
	const rock = new Set<string>();
	for (const cell of region)
		for (const direction of directions) {
			const next = shift(cell, direction);
			const key = keyOf(next);
			const tile = map.tiles[key];
			if (tile === "wall") rock.add(key);
			else if (tile === "door" || tile === "window" || open.has(key)) continue;
			else if (!tile) return null;
			else {
				open.add(key);
				region.push(next);
			}
		}
	// A câmara não depende de onde nela a pessoa tocou.
	region.sort((a, b) => a.row - b.row || a.col - b.col);
	// Uma coluna solta não divide a câmara em duas.
	const columns = new Set(
		clusters(rock)
			.filter((group) => group.length <= MAX_COLUMN_CELLS)
			.flatMap((group) => group.map(keyOf)),
	);
	const roomy = (cells: readonly Cell[], shape: readonly Cell[]) =>
		new Set(
			cells
				.filter((cell) =>
					shape.every((step) => {
						const key = keyOf(shift(cell, step));
						return open.has(key) || columns.has(key);
					}),
				)
				.map(keyOf),
		);
	const core = roomy(region, roomyDisc);
	if (core.size === 0) return undefined;
	/** Reparte as casas: cada uma fica com o centro mais próximo a pé. */
	function divide(cells: readonly Cell[], centers: readonly Cell[][]) {
		const own = new Set(cells.map(keyOf));
		const nearest = new Map<string, number>();
		const queue = centers.flat();
		for (const [index, center] of centers.entries())
			for (const cell of center) nearest.set(keyOf(cell), index);
		for (const cell of queue)
			for (const direction of directions) {
				const next = shift(cell, direction);
				const key = keyOf(next);
				if (!own.has(key) || nearest.has(key)) continue;
				nearest.set(key, nearest.get(keyOf(cell)) ?? 0);
				queue.push(next);
			}
		return centers.map((_, index) =>
			cells.filter((cell) => nearest.get(keyOf(cell)) === index),
		);
	}
	/** Separa salões fundidos por uma boca larga. */
	function partition(cells: Cell[], level = 0): Cell[][] {
		if (cells.length <= HALL_CELLS || level === hallDiscs.length)
			return [cells];
		const halls = clusters(roomy(cells, hallDiscs[level]), 2);
		if (halls.length < 2) return partition(cells, level + 1);
		return divide(cells, halls).flatMap((part) => partition(part, level + 1));
	}
	const named = (map.roomLabels ?? []).map(({ point }) => ({
		col: Math.floor(point.x * map.width),
		row: Math.floor(point.y * map.height),
	}));
	/** Dois nomes no mesmo vão são duas câmaras, mesmo sem gargalo entre elas. */
	function splitByName(cells: Cell[]) {
		const own = new Set(cells.map(keyOf));
		const centers = named.filter((cell) => own.has(keyOf(cell)));
		return centers.length < 2
			? [cells]
			: divide(
					cells,
					centers.map((cell) => [cell]),
				);
	}
	const owner = new Map<string, number>();
	let chambers = 0;
	for (const group of clusters(core, 2)) {
		const cells = new Map<string, Cell>();
		for (const cell of group)
			for (const step of roomyDisc) {
				const next = shift(cell, step);
				const key = keyOf(next);
				if (open.has(key) && !owner.has(key)) cells.set(key, next);
			}
		for (const part of partition([...cells.values()]).flatMap(splitByName)) {
			const index = chambers++;
			for (const cell of part) owner.set(keyOf(cell), index);
		}
	}
	const rest = new Set([...open].filter((key) => !owner.has(key)));
	while (rest.size > 0) {
		const [first] = rest;
		const [col, row] = first.split(",").map(Number);
		const nook = [...walk({ inside: rest }, new Set(), { col, row })];
		const touches = new Set<number | "door">();
		for (const key of nook) {
			rest.delete(key);
			const [x, y] = key.split(",").map(Number);
			for (const direction of directions) {
				const next = keyOf(shift({ col: x, row: y }, direction));
				const chamber = owner.get(next);
				if (chamber !== undefined) touches.add(chamber);
				else if (map.tiles[next] === "door") touches.add("door");
			}
		}
		const [only] = touches;
		if (touches.size === 1 && only !== "door" && nook.length <= MAX_NOOK_CELLS)
			for (const key of nook) owner.set(key, only);
	}

	const chosen = owner.get(keyOf(start));
	if (chosen === undefined) return null;
	const cells = region.filter(
		(cell) =>
			owner.get(keyOf(cell)) === chosen &&
			isStudioRoomFloor(map.tiles[keyOf(cell)]),
	);
	if (cells.length < 9) return null;
	const entrances = new Set<string>();
	const edges: StudioRoom["edges"] = [];
	for (const cell of cells)
		for (const [side, direction] of directions.entries()) {
			const neighbor = shift(cell, direction);
			const key = keyOf(neighbor);
			const tile = map.tiles[key];
			if (tile === "wall") edges.push({ cell, wall: neighbor, side });
			else if (
				tile === "door" ||
				(tile !== "window" && owner.get(key) !== chosen)
			)
				entrances.add(keyOf(cell));
		}
	const cols = cells.map(({ col }) => col);
	const rows = cells.map(({ row }) => row);
	return {
		cells,
		inside: new Set(cells.map(keyOf)),
		entrances,
		edges,
		left: Math.min(...cols),
		right: Math.max(...cols),
		top: Math.min(...rows),
		bottom: Math.max(...rows),
	};
}

/** A sala fechada por portas ou, na rocha, a câmara em volta da casa. Um túnel
 * entre câmaras não é sala. */
export function findStudioSpace(map: StudioMap, start: Cell) {
	if (!isStudioRoomFloor(map.tiles[keyOf(start)])) return null;
	// Sem nenhum trecho largo, o espaço todo é uma salinha comum.
	const chamber = hasStudioRockWalls(map)
		? findStudioChamber(map, start)
		: undefined;
	return chamber === undefined ? findStudioRoom(map, start) : chamber;
}
