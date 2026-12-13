import { snapToGrid } from "./grid-math";
import { hasLineOfSight, segmentsIntersect } from "./line-of-sight";
import { projectStudioFurniture } from "./studio-furniture";
import {
	studioFurnitureObstacles,
	studioFurnitureOccupiesSquare,
} from "./studio-furniture-obstacles";
import type { VTTScene, VTTToken } from "./types";
import { movementBlockingWalls, type VTTWall, type WallPoint } from "./walls";

type Member = Pick<VTTToken, "id" | "sizeCells">;
type Occupant = Member & WallPoint;
export const MAX_PASSAGE_PARTY = 16;

type PassageScene = Pick<
	VTTScene,
	| "width"
	| "height"
	| "mapScale"
	| "gridType"
	| "gridSize"
	| "gridOffsetX"
	| "gridOffsetY"
	| "studioFurniture"
>;

function passagePlanner(
	scene: PassageScene,
	arrival: WallPoint,
	walls: readonly VTTWall[],
) {
	if (!(arrival.x >= 0 && arrival.x <= 1 && arrival.y >= 0 && arrival.y <= 1))
		return null;
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	const cell = Math.max(10, scene.gridSize);
	const entry = { x: arrival.x * width, y: arrival.y * height };
	const offset = { x: scene.gridOffsetX, y: scene.gridOffsetY };
	const blockers = movementBlockingWalls(walls);
	const furniture = studioFurnitureObstacles(
		projectStudioFurniture(scene.studioFurniture ?? [], width, height),
	);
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

	function fits(
		point: WallPoint,
		sizeCells: number,
		occupied: readonly Occupant[],
	) {
		const half = (cell * Math.max(0.25, sizeCells)) / 2;
		if (
			point.x < half ||
			point.y < half ||
			point.x > width - half ||
			point.y > height - half
		)
			return false;
		if (
			occupied.some((other) => {
				const overlap =
					half + (cell * Math.max(0.25, other.sizeCells)) / 2 - 0.01;
				return (
					Math.abs(point.x - other.x) < overlap &&
					Math.abs(point.y - other.y) < overlap
				);
			})
		)
			return false;

		if (studioFurnitureOccupiesSquare(furniture, point, half - 0.02))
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

	return function* freePositions(
		sizeCells: number,
		occupied: readonly Occupant[],
	) {
		const attempted = new Set<string>();
		for (const { x, y } of candidates) {
			const point = snapToGrid(
				{ x: entry.x + x * step, y: entry.y + y * step },
				scene.gridType,
				cell,
				sizeCells,
				offset,
			);
			const key = `${point.x},${point.y}`;
			if (attempted.has(key)) continue;
			attempted.add(key);
			if (fits(point, sizeCells, occupied)) yield point;
		}
	};
}

export function planPassageFormation(
	scene: PassageScene,
	arrival: WallPoint,
	members: readonly Member[],
	occupants: readonly Occupant[],
	walls: readonly VTTWall[],
) {
	const freePositions = passagePlanner(scene, arrival, walls);
	if (!freePositions || !members.length || members.length > MAX_PASSAGE_PARTY)
		return null;

	const placed: Occupant[] = [];
	const existing = [...occupants];
	for (const member of [...members].sort((a, b) => b.sizeCells - a.sizeCells)) {
		const position = freePositions(member.sizeCells, existing).next().value;
		if (!position) return null;
		const moved = { ...member, ...position };
		existing.push(moved);
		placed.push(moved);
	}
	return placed.map(({ id, x, y }) => ({ id, x, y }));
}

export function playerLandingOptions(
	scene: PassageScene,
	arrival: WallPoint,
	occupants: readonly Occupant[],
	walls: readonly VTTWall[],
) {
	const freePositions = passagePlanner(scene, arrival, walls);
	const options: WallPoint[] = [];
	if (freePositions) {
		for (const position of freePositions(1, occupants)) {
			options.push(position);
			if (options.length === 24) break;
		}
	}
	return options;
}
