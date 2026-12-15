import { describe, expect, it } from "vitest";
import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import {
	studioFurnitureBlocksStep,
	studioFurnitureObstacles,
	studioFurnitureOccupiesSquare,
} from "@/lib/vtt/studio-furniture-obstacles";
import { ASSETS } from "./studio-assets";
import { createCryptLevels, createDungeonDraft } from "./studio-dungeon";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { studioEncounterPositions } from "./studio-generated-play";
import {
	isStudioRoomFloor,
	type MapProp,
	makeProp,
	type StudioMap,
	tileAt,
} from "./studio-model";
import {
	detectRoomFurnishing,
	findStudioRoom,
	keepStudioFurnishing,
	nextStudioRoomVariation,
	type RoomFurnishing,
	rearrangeStudioRoom,
	studioRoomFurnishings,
} from "./studio-room-furnishing";

type Room = NonNullable<ReturnType<typeof findStudioRoom>>;
const cases = (
	[
		["crypt", 6],
		["inn", 4],
	] as const
).flatMap(([theme, count]) =>
	[37, 187, 23].map((seed) => [theme, count, seed] as const),
);
const beside = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;

function labelledRooms(map: StudioMap) {
	return (map.roomLabels ?? []).map(({ name, point, purpose }) => {
		const room = findStudioRoom(map, tileAt(point, map));
		if (!room || !purpose) throw Error(`Sala ${name} sem contorno ou função`);
		return { name, room, theme: purpose };
	});
}

function rearrange(
	map: StudioMap,
	room: Room,
	theme: RoomFurnishing,
	after = 0,
	replaceManual = false,
) {
	const variation = nextStudioRoomVariation(
		map,
		room,
		{ theme, replaceManual },
		after,
	);
	if (variation === null) return null;
	return {
		variation,
		map: rearrangeStudioRoom(map, room, { theme, variation, replaceManual }),
	};
}

function obstaclesOf(map: StudioMap, props = map.props) {
	return studioFurnitureObstacles(
		projectStudioFurniture(
			studioFurnitureItems({ ...map, props }),
			map.width,
			map.height,
		),
	);
}

/** Caminha como um token de uma casa a partir da Batedora. */
function reachable(map: StudioMap) {
	const obstacles = obstaclesOf(map);
	const start = tileAt(map.token, map);
	const reached = new Set([`${start.col},${start.row}`]);
	const queue = [start];
	for (const { col, row } of queue)
		for (const [dx, dy] of beside) {
			const next = { col: col + dx, row: row + dy };
			const key = `${next.col},${next.row}`;
			const tile = map.tiles[key];
			if (
				reached.has(key) ||
				(tile !== "door" && !isStudioRoomFloor(tile)) ||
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
	return reached;
}

function expectOpenPaths(map: StudioMap, context: string) {
	const reached = reachable(map);
	const obstacles = obstaclesOf(map);
	const free = (col: number, row: number) =>
		!studioFurnitureOccupiesSquare(
			obstacles,
			{ x: col + 0.5, y: row + 0.5 },
			0.45,
		);
	const entry = tileAt(map.token, map);
	expect(free(entry.col, entry.row), `${context}: entrada`).toBe(true);
	for (const key of Object.keys(map.tiles)) {
		if (map.tiles[key] !== "door") continue;
		expect(reached.has(key), `${context}: porta ${key}`).toBe(true);
		const [col, row] = key.split(",").map(Number);
		for (const [dx, dy] of beside)
			if (isStudioRoomFloor(map.tiles[`${col + dx},${row + dy}`]))
				expect(free(col + dx, row + dy), `${context}: soleira ${key}`).toBe(
					true,
				);
	}
}

function expectOnlyRoomChanged(
	before: StudioMap,
	after: StudioMap,
	room: Room,
) {
	const { generated } = studioRoomFurnishings(before, room);
	const replaced = new Set<unknown>([...generated.props, ...generated.effects]);
	const { props, effects, ...rest } = after;
	const { props: oldProps, effects: oldEffects, ...oldRest } = before;
	expect(rest).toEqual(oldRest);
	expect(after.tiles).toBe(before.tiles);
	const old = new Set<unknown>([...oldProps, ...oldEffects]);
	// As mesmas peças, na mesma ordem de desenho.
	expect(props.filter((item) => old.has(item))).toEqual(
		oldProps.filter((item) => !replaced.has(item)),
	);
	expect(effects.filter((item) => old.has(item))).toEqual(
		oldEffects.filter((item) => !replaced.has(item)),
	);
	for (const { id, point } of props.filter((item) => !old.has(item))) {
		const { col, row } = tileAt(point, after);
		expect(room.inside.has(`${col},${row}`), id).toBe(true);
	}
	const ids = [...props, ...effects].map(({ id }) => id);
	expect(new Set(ids).size).toBe(ids.length);
}

function expectNoOverlap(map: StudioMap, kept: MapProp, added: MapProp[]) {
	const [a, b] = [obstaclesOf(map, [kept]), obstaclesOf(map, added)];
	const x = kept.point.x * map.width;
	const y = kept.point.y * map.height;
	for (let dx = -2; dx <= 2; dx += 0.1)
		for (let dy = -2; dy <= 2; dy += 0.1) {
			const point = { x: x + dx, y: y + dy };
			expect(
				studioFurnitureOccupiesSquare(a, point, 0.01) &&
					studioFurnitureOccupiesSquare(b, point, 0.01),
				`${kept.name} em ${point.x}, ${point.y}`,
			).toBe(false);
		}
}

describe.each(cases)("%s de %i salas, semente %i", (theme, count, seed) => {
	const map = createDungeonDraft(theme, count, seed);

	it("rearruma cada sala sem mexer no resto e com os caminhos livres", () => {
		for (const { name, room, theme: purpose } of labelledRooms(map)) {
			let after = 0;
			let shown = map;
			for (let turn = 0; turn < 3; turn++) {
				const result = rearrange(map, room, purpose, after);
				if (!result) throw Error(`${name} sem outra arrumação`);
				expect(result.map.props).not.toEqual(shown.props);
				shown = result.map;
				after = result.variation;
				expectOnlyRoomChanged(map, result.map, room);
				expectOpenPaths(result.map, `${name}, variação ${after}`);
			}
		}
	});

	it("repete o resultado para a mesma semente e variação, também ao reabrir", () => {
		const reopened: StudioMap = JSON.parse(JSON.stringify(map));
		for (const { room, theme: purpose } of labelledRooms(map)) {
			const first = rearrange(map, room, purpose);
			const again = rearrange(reopened, room, purpose);
			expect(first).not.toBeNull();
			expect(again).toEqual(first);
		}
	});

	it("mantém o que foi movido, girado e colocado à mão, sem sobrepor", () => {
		const chest = ASSETS.find(({ id }) => id === "chest");
		if (!chest) throw Error("Baú ausente");
		for (const { name, room, theme: purpose } of labelledRooms(map)) {
			const [turned] = studioRoomFurnishings(map, room).generated.props;
			const [lamp] = studioRoomFurnishings(map, room).generated.effects;
			const corner = room.cells.find(
				(cell) =>
					!room.entrances.has(`${cell.col},${cell.row}`) &&
					!studioFurnitureOccupiesSquare(
						obstaclesOf(map),
						{ x: cell.col + 0.5, y: cell.row + 0.5 },
						0.5,
					),
			);
			if (!turned || !lamp || !corner) throw Error(`${name} sem mobília`);
			const rotated = keepStudioFurnishing({ ...turned, angle: 45 });
			const dimmed = keepStudioFurnishing({ ...lamp, intensity: 20 });
			const placed = {
				...makeProp(chest, {
					x: (corner.col + 0.5) / map.width,
					y: (corner.row + 0.5) / map.height,
				}),
				size: 0.9,
			};
			const edited: StudioMap = {
				...map,
				props: [
					...map.props.map((prop) => (prop === turned ? rotated : prop)),
					placed,
				],
				effects: map.effects.map((item) => (item === lamp ? dimmed : item)),
			};
			const result = rearrange(edited, room, purpose);
			if (!result) continue;
			expectOnlyRoomChanged(edited, result.map, room);
			expect(result.map.props).toContain(rotated);
			expect(result.map.props).toContain(placed);
			expect(result.map.effects).toContain(dimmed);
			const added = result.map.props.filter(
				(prop) => !edited.props.includes(prop),
			);
			expect(added.length, name).toBeGreaterThan(0);
			for (const kept of [rotated, placed])
				expectNoOverlap(result.map, kept, added);

			const all = rearrange(edited, room, purpose, 0, true);
			if (!all) throw Error(`${name} sem arrumação completa`);
			for (const item of [rotated, placed])
				expect(all.map.props).not.toContain(item);
			expect(all.map.effects).not.toContain(dimmed);
			expectOpenPaths(all.map, `${name}, tudo trocado`);
		}
	});
});

it("mantém um móvel levado para outra sala e repõe o lugar dele", () => {
	const map = createDungeonDraft("inn", 4, 37);
	const [hall, bedroom] = labelledRooms(map);
	const [hearth] = studioRoomFurnishings(map, hall.room).generated.props;
	const { col, row } = bedroom.room.cells[0];
	const moved = keepStudioFurnishing({
		...hearth,
		point: { x: (col + 0.5) / map.width, y: (row + 0.5) / map.height },
	});
	const edited = {
		...map,
		props: map.props.map((prop) => (prop === hearth ? moved : prop)),
	};
	const next = rearrange(edited, hall.room, hall.theme)?.map;
	expect(next?.props).toContain(moved);
	expect(
		next?.props.filter(({ asset }) => asset === hearth.asset),
	).toHaveLength(2);
	expect(new Set(next?.props.map(({ id }) => id)).size).toBe(
		next?.props.length,
	);
});

it("deixa livres a escada, a chegada marcada, a passagem e o encontro", () => {
	for (const seed of [37, 187, 23])
		for (const level of createCryptLevels(6, seed, undefined, "loop", true))
			for (const { name, room, theme } of labelledRooms(level)) {
				const spot = room.cells.find(
					({ col, row }) =>
						!studioFurnitureOccupiesSquare(
							obstaclesOf(level),
							{ x: col + 0.5, y: row + 0.5 },
							0.5,
						),
				);
				if (!spot) throw Error("Sala sem piso livre");
				const map: StudioMap = {
					...level,
					entryPoint: {
						x: (spot.col + 0.5) / level.width,
						y: (spot.row + 0.5) / level.height,
					},
				};
				const before = reachable(map);
				let after = 0;
				for (let turn = 0; turn < 3; turn++) {
					const result = rearrange(map, room, theme, after, true);
					if (!result) break;
					after = result.variation;
					const next = result.map;
					const context = `${level.name}, ${name}, ${seed}, ${after}`;
					const reached = reachable(next);
					expect(reached.has(`${spot.col},${spot.row}`), context).toBe(
						before.has(`${spot.col},${spot.row}`),
					);
					for (const door of next.doors ?? []) {
						const { col, row } = tileAt(door.point, next);
						expect(reached.has(`${col},${row}`), context).toBe(
							before.has(`${col},${row}`),
						);
					}
					for (const stair of map.props.filter(
						({ asset }) => asset === "stone-stair",
					))
						expect(next.props).toContain(stair);
					const clueId =
						map.generatedClue?.propId ?? map.generatedEncounter?.cluePropId;
					expect(next.props.find(({ id }) => id === clueId)).toBe(
						map.props.find(({ id }) => id === clueId),
					);
					expect(studioEncounterPositions(next)).toEqual(
						studioEncounterPositions(map),
					);
				}
			}
});

it("reconhece a função da sala pelos móveis em mapas sem nomes de sala", () => {
	const map = createDungeonDraft("inn", 4, 187);
	for (const { room, theme } of labelledRooms(map))
		expect(
			detectRoomFurnishing({ ...map, roomLabels: undefined }, room),
		).toMatchObject({ generated: true, theme });
});
