import { snapToGrid } from "./grid-math";
import { hasLineOfSight, segmentsIntersect } from "./line-of-sight";
import type { VTTScene, VTTToken } from "./types";
import { movementBlockingWalls, type VTTWall, type WallPoint } from "./walls";

type Member = Pick<VTTToken, "id" | "sizeCells">;
type Occupant = Member & WallPoint;
export const MAX_PASSAGE_PARTY = 16;

export function planPassageFormation(
	scene: Pick<
		VTTScene,
		| "width"
		| "height"
		| "mapScale"
		| "gridType"
		| "gridSize"
		| "gridOffsetX"
		| "gridOffsetY"
	>,
	arrival: WallPoint,
	members: readonly Member[],
	occupants: readonly Occupant[],
	walls: readonly VTTWall[],
) {
	if (
		!members.length ||
		members.length > MAX_PASSAGE_PARTY ||
		!(arrival.x >= 0 && arrival.x <= 1 && arrival.y >= 0 && arrival.y <= 1)
	)
		return null;
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	const cell = Math.max(10, scene.gridSize);
	const entry = { x: arrival.x * width, y: arrival.y * height };
	const offset = { x: scene.gridOffsetX, y: scene.gridOffsetY };
	const blockers = movementBlockingWalls(walls);
	const placed: Occupant[] = [];
	const existing = [...occupants];
	const hex = scene.gridType === "hex_flat" || scene.gridType === "hex_pointy";
	const radius = hex ? 16 : 8;
	const step = hex ? cell / 2 : cell;
	const steps = Array.from(
		{ length: radius * 2 + 1 },
		(_, index) => index - radius,
	);
	const candidates = steps
		.flatMap((x) => steps.map((y) => ({ x, y })))
		.sort((a, b) => a.x ** 2 + a.y ** 2 - b.x ** 2 - b.y ** 2);

	function fits(point: WallPoint, member: Member) {
		const half = (cell * Math.max(0.25, member.sizeCells)) / 2;
		if (
			point.x < half ||
			point.y < half ||
			point.x > width - half ||
			point.y > height - half
		)
			return false;
		if (
			existing.some((other) => {
				const overlap =
					half + (cell * Math.max(0.25, other.sizeCells)) / 2 - 0.01;
				return (
					Math.abs(point.x - other.x) < overlap &&
					Math.abs(point.y - other.y) < overlap
				);
			})
		)
			return false;

		const left = point.x - half + 0.02;
		const right = point.x + half - 0.02;
		const top = point.y - half + 0.02;
		const bottom = point.y + half - 0.02;
		const corners = [
			{ x: left, y: top },
			{ x: right, y: top },
			{ x: right, y: bottom },
			{ x: left, y: bottom },
		];
		return (
			hasLineOfSight(entry, point, blockers) &&
			!blockers.some((wall) => {
				const a = { x: wall.x1, y: wall.y1 };
				const b = { x: wall.x2, y: wall.y2 };
				return (
					(a.x > left && a.x < right && a.y > top && a.y < bottom) ||
					(b.x > left && b.x < right && b.y > top && b.y < bottom) ||
					corners.some((corner, index) =>
						segmentsIntersect(corner, corners[(index + 1) % 4], a, b),
					)
				);
			})
		);
	}

	for (const member of [...members].sort((a, b) => b.sizeCells - a.sizeCells)) {
		const attempted = new Set<string>();
		let position: WallPoint | undefined;
		for (const { x, y } of candidates) {
			const point = snapToGrid(
				{ x: entry.x + x * step, y: entry.y + y * step },
				scene.gridType,
				cell,
				member.sizeCells,
				offset,
			);
			const key = `${point.x},${point.y}`;
			if (attempted.has(key)) continue;
			attempted.add(key);
			if (fits(point, member)) {
				position = point;
				break;
			}
		}
		if (!position) return null;
		const moved = { ...member, ...position };
		existing.push(moved);
		placed.push(moved);
	}
	return placed.map(({ id, x, y }) => ({ id, x, y }));
}
