import { expect, it } from "vitest";
import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import {
	studioFurnitureBlocksStep,
	studioFurnitureObstacles,
	studioFurnitureOccupiesSquare,
} from "@/lib/vtt/studio-furniture-obstacles";
import { createDungeonDraft } from "./studio-dungeon";
import { studioFurnitureItems } from "./studio-furniture-layout";
import {
	isStudioRoomFloor,
	paintTiles,
	type StudioMap,
	tileAt,
} from "./studio-model";

const seeds = [37, 187, 23];
const plans = [
	["crypt", 6],
	["inn", 4],
] as const;
const cases = plans.flatMap(([theme, rooms]) =>
	seeds.map((seed) => [theme, rooms, seed] as const),
);
const beside = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;

/** Caminha como um token de uma casa, desviando dos móveis da vista 3D. */
function survey(map: StudioMap) {
	const obstacles = studioFurnitureObstacles(
		projectStudioFurniture(studioFurnitureItems(map), map.width, map.height),
	);
	const walkable = (key: string) =>
		map.tiles[key] === "door" || isStudioRoomFloor(map.tiles[key]);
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
	return { obstacles, reached, walkable };
}

function expectPlayable(map: StudioMap, rooms: number) {
	const { obstacles, reached, walkable } = survey(map);
	const free = (col: number, row: number) =>
		!studioFurnitureOccupiesSquare(
			obstacles,
			{ x: col + 0.5, y: row + 0.5 },
			0.45,
		);
	expect(map.roomLabels).toHaveLength(rooms);
	// Cada sala tem uma casa livre alcançada a partir da entrada.
	for (const label of map.roomLabels ?? []) {
		const { col, row } = tileAt(label.point, map);
		const around = [[0, 0], ...beside].map(
			([dx, dy]) => `${col + dx},${row + dy}`,
		);
		expect(
			around.some((key) => reached.has(key)),
			label.name,
		).toBe(true);
	}
	const doors = Object.keys(map.tiles).filter(
		(key) => map.tiles[key] === "door",
	);
	expect(doors.length).toBeGreaterThanOrEqual(rooms - 1);
	for (const key of doors) {
		const [col, row] = key.split(",").map(Number);
		expect(reached.has(key), `porta ${key}`).toBe(true);
		for (const [dx, dy] of beside)
			if (walkable(`${col + dx},${row + dy}`))
				expect(free(col + dx, row + dy), `soleira ${key}`).toBe(true);
	}
	const entry = tileAt(map.token, map);
	expect(free(entry.col, entry.row), "entrada").toBe(true);
}

it.each(cases)(
	"%s de %i salas, semente %i: salas alcançáveis, portas e entrada livres",
	(theme, rooms, seed) => {
		expectPlayable(createDungeonDraft(theme, rooms, seed), rooms);
	},
);

it.each(cases)(
	"%s de %i salas, semente %i: repete a planta e preserva a edição ao reabrir",
	(theme, rooms, seed) => {
		const map = createDungeonDraft(theme, rooms, seed);
		expect(createDungeonDraft(theme, rooms, seed)).toEqual(map);
		const entry = tileAt(map.token, map);
		const moved = map.props.at(-1);
		if (!moved) throw new Error("Planta sem objetos");
		const edited: StudioMap = {
			...map,
			tiles: paintTiles(map.tiles, entry, entry, "pavers", map),
			name: "Planta editada",
			props: map.props.map((prop) =>
				prop.id === moved.id ? { ...prop, angle: prop.angle + 45 } : prop,
			),
		};
		const reopened: StudioMap = JSON.parse(JSON.stringify(edited));
		expect(reopened).toEqual(edited);
		expect(reopened.tiles[`${entry.col},${entry.row}`]).toBe("pavers");
		expect(reopened.props.at(-1)?.angle).toBe(moved.angle + 45);
		expect(survey(reopened).reached).toEqual(survey(edited).reached);
	},
);

it.each(plans)(
	"%s: cada semente desenha uma planta própria",
	(theme, rooms) => {
		const drawn = seeds.map((seed) =>
			JSON.stringify(createDungeonDraft(theme, rooms, seed).tiles),
		);
		expect(new Set(drawn).size).toBe(seeds.length);
	},
);

it("encosta a escada da cripta fora do eixo das portas em qualquer semente", () => {
	for (const count of [4, 6, 8] as const)
		for (const layout of ["exploration", "linear", "loop"] as const)
			for (let seed = 0; seed < 60; seed++) {
				const map = createDungeonDraft("crypt", count, seed, layout);
				const stair = map.props.find(({ asset }) => asset === "stone-stair");
				if (!stair) throw new Error("Cripta sem saída");
				const entry = tileAt(map.token, map);
				const x = stair.point.x * map.width;
				const y = stair.point.y * map.height;
				const half = stair.size / 2 - 0.01;
				const context = `${count} salas, ${layout}, semente ${seed}`;
				for (const [cx, cy] of [
					[x - half, y - half],
					[x + half, y - half],
					[x - half, y + half],
					[x + half, y + half],
				]) {
					const key = `${Math.floor(cx)},${Math.floor(cy)}`;
					expect(isStudioRoomFloor(map.tiles[key]), context).toBe(true);
					expect(key, context).not.toBe(`${entry.col},${entry.row}`);
				}
				for (const key of Object.keys(map.tiles)) {
					if (map.tiles[key] !== "door") continue;
					const [col, row] = key.split(",").map(Number);
					expect(
						Math.max(Math.abs(col + 0.5 - x), Math.abs(row + 0.5 - y)),
						context,
					).toBeGreaterThan(half + 0.4);
				}
			}
});

it.each(seeds)("cripta %i: cada corredor tem luz na parede", (seed) => {
	const map = createDungeonDraft("crypt", 6, seed);
	const lights = map.effects.filter(({ id }) =>
		id.startsWith("passage-light-"),
	);
	const { reached } = survey(map);
	expect(lights.length).toBeGreaterThanOrEqual(5);
	for (const { points } of lights) {
		const x = points[0].x * map.width;
		const y = points[0].y * map.height;
		// A arandela fica na divisa entre uma parede e uma casa alcançável.
		const sides = Number.isInteger(y)
			? [`${Math.floor(x)},${y - 1}`, `${Math.floor(x)},${y}`]
			: [`${x - 1},${Math.floor(y)}`, `${x},${Math.floor(y)}`];
		expect(map.tiles[sides[0]]).toBe("wall");
		expect(reached.has(sides[1])).toBe(true);
	}
});
