import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import {
	studioFurnitureBlocksStep,
	studioFurnitureObstacles,
	studioFurnitureOccupiesSquare,
} from "@/lib/vtt/studio-furniture-obstacles";
import { studioFurnitureItems } from "./studio-furniture-layout";
import {
	isStudioRoomFloor,
	type MapProp,
	type StudioMap,
	tileAt,
} from "./studio-model";
import { FLAT_ASSETS } from "./studio-room-space";

const beside = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;

type Box = { x: number; y: number; cos: number; sin: number } & {
	halfWidth: number;
	halfDepth: number;
};

/** O contorno que a vista 3D usa; sem modelo próprio, o miolo da arte. */
function boxesOf(map: StudioMap, prop: MapProp): Box[] {
	const solid = studioFurnitureObstacles(
		projectStudioFurniture(
			studioFurnitureItems({
				...map,
				props: [prop],
				bridges: undefined,
				roofs: undefined,
			}),
			map.width,
			map.height,
		),
	);
	if (solid.length) return solid;
	const angle = (prop.angle * Math.PI) / 180;
	return [
		{
			x: prop.point.x * map.width,
			y: prop.point.y * map.height,
			cos: Math.cos(angle),
			sin: Math.sin(angle),
			halfWidth: prop.size * 0.4,
			halfDepth: prop.size * 0.4,
		},
	];
}

function overlaps(a: Box, b: Box) {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const reach = (box: Box, x: number, y: number) =>
		box.halfWidth * Math.abs(box.cos * x + box.sin * y) +
		box.halfDepth * Math.abs(-box.sin * x + box.cos * y);
	return [a, b].every(({ cos, sin }) =>
		[
			[cos, sin],
			[-sin, cos],
		].every(
			([x, y]) =>
				Math.abs(dx * x + dy * y) < reach(a, x, y) + reach(b, x, y) - 0.02,
		),
	);
}

/** Confere uma planta como a mesa a usa e descreve cada problema. Só os testes
 * usam este módulo. */
export function auditStudioMap(map: StudioMap) {
	const problems: string[] = [];
	const obstacles = studioFurnitureObstacles(
		projectStudioFurniture(studioFurnitureItems(map), map.width, map.height),
	);
	const walkable = (key: string) =>
		map.tiles[key] === "door" || isStudioRoomFloor(map.tiles[key]);
	const free = (col: number, row: number) =>
		!studioFurnitureOccupiesSquare(
			obstacles,
			{ x: col + 0.5, y: row + 0.5 },
			0.45,
		);
	const start = tileAt(map.token, map);
	const reached = new Set([`${start.col},${start.row}`]);
	const queue = [start];
	for (const { col, row } of queue)
		for (const [dx, dy] of beside) {
			const next = { col: col + dx, row: row + dy };
			const key = `${next.col},${next.row}`;
			if (
				reached.has(key) ||
				!walkable(key) ||
				studioFurnitureBlocksStep(
					obstacles,
					{ x: col + 0.5, y: row + 0.5 },
					{ x: next.col + 0.5, y: next.row + 0.5 },
					0.5,
				)
			)
				continue;
			reached.add(key);
			queue.push(next);
		}

	const solid = map.props
		.filter(
			({ layer, asset }) => layer === "objects" && !FLAT_ASSETS.has(asset),
		)
		.map((prop) => ({ prop, boxes: boxesOf(map, prop) }));
	// A sobra de casa atrás de um móvel encostado não é caminho.
	const behindFurniture = (col: number, row: number) =>
		solid.some(
			({ prop: { point, size } }) =>
				Math.abs(point.x * map.width - col - 0.5) < size / 2 + 0.5 &&
				Math.abs(point.y * map.height - row - 0.5) < size / 2 + 0.5,
		);
	if (!free(start.col, start.row)) problems.push("entrada ocupada");
	for (const key of Object.keys(map.tiles)) {
		if (!walkable(key)) continue;
		const [col, row] = key.split(",").map(Number);
		if (map.tiles[key] === "door") {
			if (!reached.has(key)) problems.push(`porta ${key} fora de alcance`);
			for (const [dx, dy] of beside)
				if (
					isStudioRoomFloor(map.tiles[`${col + dx},${row + dy}`]) &&
					!free(col + dx, row + dy)
				)
					problems.push(`soleira da porta ${key} ocupada`);
		} else if (!behindFurniture(col, row) && !reached.has(key))
			problems.push(`piso livre ${key} fora de alcance`);
	}

	for (const [index, { prop, boxes }] of solid.entries()) {
		const cell = tileAt(prop.point, map);
		if (prop.asset !== "boat" && !walkable(`${cell.col},${cell.row}`))
			problems.push(`${prop.name} fora do piso`);
		for (const other of solid.slice(index + 1))
			if (boxes.some((a) => other.boxes.some((b) => overlaps(a, b))))
				problems.push(`${prop.name} sobre ${other.prop.name}`);
	}
	const ids = [...map.props, ...map.effects].map(({ id }) => id);
	if (new Set(ids).size < ids.length) problems.push("ids repetidos");
	return { problems, reached };
}
