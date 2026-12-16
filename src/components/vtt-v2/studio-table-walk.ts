import { findSquareWalk } from "@/lib/vtt/square-walk";
import { studioFurnitureObstacles } from "@/lib/vtt/studio-furniture-obstacles";
import { movementBlockingWalls, type WallPoint } from "@/lib/vtt/walls";
import { type StudioTableScene, tableMoveIssue } from "./studio-table-model";

// Um mapa inteiro de aventura cabe nesta busca.
const MAX_VISITED = 1600;
const MAX_ATTEMPTS = 6;

type WalkScene = Pick<
	StudioTableScene,
	"cell" | "top" | "bottom" | "width" | "walls" | "furniture"
>;

const distance = (a: WallPoint, b: WallPoint) =>
	Math.hypot(a.x - b.x, a.y - b.y);

function finder({ cell, top, bottom, width, walls, furniture }: WalkScene) {
	const local = ({ x, y }: WallPoint) => ({ x, y: y - top });
	const board = {
		cell,
		sizeCells: 1,
		width,
		height: bottom - top,
		walls: movementBlockingWalls(walls).map((wall) => ({
			...wall,
			y1: wall.y1 - top,
			y2: wall.y2 - top,
		})),
		obstacles: studioFurnitureObstacles(
			(furniture ?? []).map((item) => ({ ...item, point: local(item.point) })),
		),
		canSee: () => true,
		maxVisited: MAX_VISITED,
	};
	return (from: WallPoint, to: WallPoint) =>
		findSquareWalk({ ...board, from: local(from), to: local(to) })?.map(
			({ x, y }) => ({ x, y: y + top }),
		);
}

/** Caminho fora de combate até uma casa, dando a volta no que estiver no meio. */
export function walkToPoint(
	scene: StudioTableScene,
	from: WallPoint,
	to: WallPoint,
) {
	if (!tableMoveIssue(scene, from, to)) return [from, to];
	const { cell, top } = scene;
	const center = {
		x: (Math.floor(to.x / cell) + 0.5) * cell,
		y: top + (Math.floor((to.y - top) / cell) + 0.5) * cell,
	};
	return finder(scene)(from, center) ?? null;
}

/** Caminho até a casa livre mais próxima de onde `arrives` já vale. */
export function walkNear(
	scene: StudioTableScene,
	from: WallPoint,
	target: WallPoint,
	reach: number,
	arrives: (point: WallPoint) => boolean,
) {
	if (arrives(from)) return [from];
	const { cell, top, tokens } = scene;
	const col = Math.floor(target.x / cell);
	const row = Math.floor((target.y - top) / cell);
	const span = Math.ceil(reach);
	const spots: WallPoint[] = [];
	for (let dy = -span; dy <= span; dy++)
		for (let dx = -span; dx <= span; dx++) {
			const spot = {
				x: (col + dx + 0.5) * cell,
				y: top + (row + dy + 0.5) * cell,
			};
			if (
				arrives(spot) &&
				tokens.every(({ point }) => distance(point, spot) >= cell * 0.65)
			)
				spots.push(spot);
		}
	spots.sort((a, b) => distance(from, a) - distance(from, b));
	const find = finder(scene);
	for (const spot of spots.slice(0, MAX_ATTEMPTS)) {
		const path = find(from, spot);
		if (path) return path;
	}
	return null;
}
