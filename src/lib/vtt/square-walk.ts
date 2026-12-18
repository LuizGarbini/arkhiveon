import { MAX_TOKEN_ROUTE_POINTS } from "./drag-broadcast";
import { wallBlocksRay } from "./line-of-sight";
import {
	type StudioFurnitureObstacle,
	studioFurnitureBlocksStep,
} from "./studio-furniture-obstacles";
import type { VTTDiagonalRule } from "./types";
import { distanceToSegment, type VTTWall, type WallPoint } from "./walls";

const steps = [
	[-1, 0],
	[1, 0],
	[0, -1],
	[0, 1],
	[-1, -1],
	[1, -1],
	[-1, 1],
	[1, 1],
] as const;
const defaultMaxVisited = 384;
// Evite travar o mapa em deslocamentos ou escalas excepcionais. Ao
// atingir o teto, mantém a prévia individual sem exibir uma borda falsa.
const maxRangeVisited = 1200;

function cellKey(col: number, row: number) {
	return `${col},${row}`;
}

type Cell = {
	col: number;
	row: number;
	point: WallPoint;
	cost: number;
	length: number;
	remaining: number;
	parent?: Cell;
};

type WalkBoard = {
	from: WallPoint;
	cell: number;
	sizeCells: number;
	width: number;
	height: number;
	walls: readonly VTTWall[];
	obstacles?: readonly StudioFurnitureObstacle[];
	canSee: (point: WallPoint) => boolean;
	/** Teto da busca até um destino. O padrão cobre um turno comum. */
	maxVisited?: number;
};

function walkRules({
	cell,
	sizeCells,
	width,
	height,
	walls,
	obstacles = [],
	canSee,
}: WalkBoard) {
	const radius = cell * Math.max(1, sizeCells) * 0.36;
	const fits = (p: WallPoint) =>
		p.x >= radius &&
		p.x <= width - radius &&
		p.y >= radius &&
		p.y <= height - radius;
	const blockers = walls.filter(({ x1, x2, y1, y2 }) => x1 !== x2 || y1 !== y2);

	function canStep(a: WallPoint, b: WallPoint) {
		if (
			!fits(b) ||
			!canSee(b) ||
			!canSee({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) ||
			studioFurnitureBlocksStep(obstacles, a, b, radius)
		)
			return false;
		const edge = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
		const left = Math.min(a.x, b.x) - radius;
		const right = Math.max(a.x, b.x) + radius;
		const top = Math.min(a.y, b.y) - radius;
		const bottom = Math.max(a.y, b.y) + radius;
		return !blockers.some((wall) => {
			const { x1, y1, x2, y2 } = wall;
			if (
				Math.max(x1, x2) < left ||
				Math.min(x1, x2) > right ||
				Math.max(y1, y2) < top ||
				Math.min(y1, y2) > bottom
			)
				return false;
			return (
				wallBlocksRay(a, b, wall) ||
				distanceToSegment(b, wall) < radius ||
				distanceToSegment({ x: x1, y: y1 }, edge) < radius ||
				distanceToSegment({ x: x2, y: y2 }, edge) < radius
			);
		});
	}

	return {
		canStep,
		canStop: (point: WallPoint) =>
			fits(point) &&
			canSee(point) &&
			!studioFurnitureBlocksStep(obstacles, point, point, radius),
	};
}

function pathTo(node: Cell) {
	const walk: WallPoint[] = [];
	for (let next: Cell | undefined = node; next; next = next.parent)
		walk.push(next.point);
	walk.reverse();
	const path = walk.filter((p, i) => {
		if (i === 0 || i === walk.length - 1) return true;
		const a = walk[i - 1],
			b = walk[i + 1];
		return (
			Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > 1e-6
		);
	});
	return path.length <= MAX_TOKEN_ROUTE_POINTS ? path : null;
}

// Uma busca para o destino (A*) ou para toda a área do turno (Dijkstra).
// No 5-10-5, cada diagonal vale 1,5 internamente. Arredondar para baixo
// só ao consultar o saldo preserva a meia casa mesmo ao dobrar uma esquina.
function search(board: WalkBoard, anchor: WallPoint, range?: RangeBudget) {
	const rule = range?.rule ?? "euclidean";
	const { from, cell, maxVisited = defaultMaxVisited } = board;
	const { canStep, canStop } = walkRules(board);
	if (!range && !canStop(anchor)) return null;
	const pointAt = (col: number, row: number) => ({
		x: anchor.x + col * cell,
		y: anchor.y + row * cell,
	});
	const col = Math.round((from.x - anchor.x) / cell);
	const row = Math.round((from.y - anchor.y) / cell);
	let visited = 0;
	const start: Cell = {
		col,
		row,
		point: from,
		cost: 0,
		length: 0,
		remaining: range ? 0 : Math.hypot(col, row),
	};
	const queue = [start];
	const best = new Map([[cellKey(col, row), start]]);
	while (queue.length) {
		let index = 0;
		for (let i = 1; i < queue.length; i++) {
			const candidate = queue[i];
			const leading = queue[index];
			const score = candidate.cost + candidate.remaining;
			const current = leading.cost + leading.remaining;
			if (
				score < current ||
				(score === current && candidate.remaining < leading.remaining)
			)
				index = i;
		}
		const node = queue[index];
		queue[index] = queue[queue.length - 1];
		queue.pop();
		if (best.get(cellKey(node.col, node.row)) !== node) continue;
		if (++visited > (range ? maxRangeVisited : maxVisited)) return null;
		if (!range && node.col === 0 && node.row === 0) {
			if (node === start && !canStep(from, anchor)) return null;
			return best;
		}
		for (const [dx, dy] of steps) {
			const col = node.col + dx;
			const row = node.row + dy;
			const key = cellKey(col, row);
			const point = pointAt(col, row);
			const x = Math.abs(point.x - node.point.x) / cell;
			const y = Math.abs(point.y - node.point.y) / cell;
			const length = node.length + Math.hypot(x, y);
			const cost =
				rule === "euclidean"
					? length
					: node.cost +
						(Math.max(Math.round(x), Math.round(y)) +
							(rule === "5105"
								? Math.min(Math.round(x), Math.round(y)) / 2
								: 0));
			const previous = best.get(key);
			if (
				(previous &&
					(cost > previous.cost ||
						(cost === previous.cost && length >= previous.length))) ||
				(range &&
					!range.withinBudget(rule === "5105" ? Math.floor(cost) : cost)) ||
				!canStep(node.point, point)
			)
				continue;
			const next = {
				col,
				row,
				point,
				cost,
				length,
				remaining: range ? 0 : Math.hypot(col, row),
				parent: node,
			};
			best.set(key, next);
			queue.push(next);
		}
	}
	// No caso de uma peça que começa sobre um móvel, pode sair dele,
	// mas uma casa ainda ocupada pelo móvel não vale como destino.
	if (!range) return null;
	for (const [key, node] of best)
		if (node !== start && !canStop(node.point)) best.delete(key);
	return best;
}

export function findSquareWalk(
	input: WalkBoard & { to: WallPoint },
): WallPoint[] | null {
	if (!Number.isFinite(input.cell) || input.cell <= 0) return null;
	const end = search(input, input.to)?.get(cellKey(0, 0));
	if (!end) return null;
	return end.parent ? pathTo(end) : [input.from, input.to];
}

type RangeBudget = {
	rule: VTTDiagonalRule;
	withinBudget: (cells: number) => boolean;
};
export function findSquareWalkRange(
	input: WalkBoard & RangeBudget & { origin: WallPoint },
) {
	const { cell, origin, from } = input;
	if (!Number.isFinite(cell) || cell <= 0 || !input.canSee(from)) return null;
	const reached = search(input, origin, input);
	if (!reached) return null;
	const centers: WallPoint[] = [];
	const routes = new Map<string, WallPoint[]>();
	for (const [key, node] of reached) {
		if (!node.parent) continue;
		const path = pathTo(node);
		if (!path) continue;
		centers.push(node.point);
		routes.set(key, path);
	}
	if (!centers.length) return null;
	if (input.canSee(origin)) centers.push(origin);
	return {
		centers,
		cell,
		pathTo(point: WallPoint) {
			const key = cellKey(
				Math.round((point.x - origin.x) / cell),
				Math.round((point.y - origin.y) / cell),
			);
			return routes.get(key);
		},
	};
}
