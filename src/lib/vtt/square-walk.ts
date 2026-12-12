import { MAX_TOKEN_ROUTE_POINTS } from "./drag-broadcast";
import { wallBlocksRay } from "./line-of-sight";
import {
	type StudioFurnitureObstacle,
	studioFurnitureBlocksStep,
} from "./studio-furniture-obstacles";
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
const maxVisited = 384;

function cellKey(col: number, row: number) {
	return `${col},${row}`;
}

type Cell = {
	col: number;
	row: number;
	point: WallPoint;
	cost: number;
	remaining: number;
	parent?: Cell;
};

export function findSquareWalk({
	from,
	to,
	cell,
	sizeCells,
	width,
	height,
	walls,
	obstacles = [],
	canSee,
}: {
	from: WallPoint;
	to: WallPoint;
	cell: number;
	sizeCells: number;
	width: number;
	height: number;
	walls: readonly VTTWall[];
	obstacles?: readonly StudioFurnitureObstacle[];
	canSee: (point: WallPoint) => boolean;
}): WallPoint[] | null {
	if (!Number.isFinite(cell) || cell <= 0) return null;
	const radius = cell * Math.max(1, sizeCells) * 0.36;
	const fits = (p: WallPoint) =>
		p.x >= radius &&
		p.x <= width - radius &&
		p.y >= radius &&
		p.y <= height - radius;
	if (
		!fits(to) ||
		!canSee(to) ||
		studioFurnitureBlocksStep(obstacles, to, to, radius)
	)
		return null;
	const col = Math.round((from.x - to.x) / cell);
	const row = Math.round((from.y - to.y) / cell);
	const pointAt = (col: number, row: number) => ({
		x: to.x + col * cell,
		y: to.y + row * cell,
	});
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

	const start: Cell = {
		col,
		row,
		point: from,
		cost: 0,
		remaining: Math.hypot(col, row),
	};
	const queue = [start];
	const best = new Map([[cellKey(col, row), start]]);
	for (let count = 0; queue.length && count < maxVisited; count++) {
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
		if (node.col === 0 && node.row === 0) {
			if (node === start) return canStep(from, to) ? [from, to] : null;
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
		for (const [dx, dy] of steps) {
			const col = node.col + dx;
			const row = node.row + dy;
			const key = cellKey(col, row);
			const point = pointAt(col, row);
			const cost =
				node.cost +
				Math.hypot(point.x - node.point.x, point.y - node.point.y) / cell;
			if (
				cost >= (best.get(key)?.cost ?? Infinity) ||
				!canStep(node.point, point)
			)
				continue;
			const next = {
				col,
				row,
				point,
				cost,
				remaining: Math.hypot(col, row),
				parent: node,
			};
			best.set(key, next);
			queue.push(next);
		}
	}
	return null;
}
