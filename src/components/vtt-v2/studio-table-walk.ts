import { findSquareWalk } from "@/lib/vtt/square-walk";
import {
	studioFurnitureBlocksStep,
	studioFurnitureObstacles,
} from "@/lib/vtt/studio-furniture-obstacles";
import { movementBlockingWalls, type WallPoint } from "@/lib/vtt/walls";
import { type StudioTableScene, tableMoveIssue } from "./studio-table-model";

// Um mapa inteiro de aventura cabe nesta busca.
const MAX_VISITED = 1600;
const MAX_ATTEMPTS = 24;

const distance = (a: WallPoint, b: WallPoint) =>
	Math.hypot(a.x - b.x, a.y - b.y);

function finder(scene: StudioTableScene) {
	const { cell, top, bottom, width, walls, furniture } = scene;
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
	const find = (from: WallPoint, to: WallPoint) =>
		findSquareWalk({ ...board, from: local(from), to: local(to) })?.map(
			({ x, y }) => ({ x, y: y + top }),
		);
	const radius = cell * 0.36;
	return {
		/** Nenhum móvel ocupa a linha reta entre os dois pontos. */
		clear: (from: WallPoint, to: WallPoint) =>
			!studioFurnitureBlocksStep(
				board.obstacles,
				local(from),
				local(to),
				radius,
			),
		path(from: WallPoint, to: WallPoint) {
			const direct = find(from, to);
			if (direct) return direct;
			// Quem parou encostado num móvel sai primeiro para uma casa livre.
			const col = Math.floor(from.x / cell);
			const row = Math.floor((from.y - top) / cell);
			const exits = [-1, 0, 1]
				.flatMap((dx) =>
					[-1, 0, 1].map((dy) => ({
						x: (col + dx + 0.5) * cell,
						y: top + (row + dy + 0.5) * cell,
					})),
				)
				.filter((exit) => !tableMoveIssue(scene, from, exit))
				.sort((a, b) => distance(from, a) - distance(from, b));
			for (const exit of exits) {
				const path = find(exit, to);
				if (path) return [from, ...path];
			}
		},
	};
}

/** Caminho fora de combate até uma casa, dando a volta no que estiver no meio. */
export function walkToPoint(
	scene: StudioTableScene,
	from: WallPoint,
	to: WallPoint,
) {
	const walk = finder(scene);
	if (!tableMoveIssue(scene, from, to) && walk.clear(from, to))
		return [from, to];
	const { cell, top } = scene;
	const center = {
		x: (Math.floor(to.x / cell) + 0.5) * cell,
		y: top + (Math.floor((to.y - top) / cell) + 0.5) * cell,
	};
	return walk.path(from, center) ?? null;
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
	const walk = finder(scene);
	for (const spot of spots.slice(0, MAX_ATTEMPTS)) {
		const path = walk.path(from, spot);
		if (path) return path;
	}
	return null;
}
