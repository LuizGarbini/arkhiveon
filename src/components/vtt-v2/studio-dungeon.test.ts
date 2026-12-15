import { expect, it } from "vitest";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import {
	createCryptLevels,
	createDungeonDraft,
	DUNGEON_ROOM_COUNTS,
} from "./studio-dungeon";
import { dungeonSketchLayout } from "./studio-dungeon-layout";
import { studioFurnitureItems } from "./studio-furniture-layout";
import {
	positionStudioEncounterEnemy,
	prepareStudioGeneratedPlay,
	studioEncounterPositions,
	studioGeneratedClue,
	studioGeneratedEnemies,
} from "./studio-generated-play";
import {
	type Cell,
	isStudioRoomFloor,
	resizeStudioMap,
	tileAt,
} from "./studio-model";

import { findStudioRoom } from "./studio-room-furnishing";

const directions = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;
const keyOf = ({ col, row }: Cell) => `${col},${row}`;

it("reproduz uma planta pela mesma semente e varia geometria e decoração", () => {
	const draft = createDungeonDraft("crypt", 6, 159);
	expect(createDungeonDraft("crypt", 6, 159)).toEqual(draft);
	expect(createDungeonDraft("crypt", 6, 1179).tiles).not.toEqual(draft.tiles);
	const keep = createDungeonDraft("keep", 6, 159);
	const floorPlan = (tiles: typeof draft.tiles) =>
		Object.entries(tiles).map(([cell, tile]) => [
			cell,
			isStudioRoomFloor(tile) ? "floor" : tile,
		]);
	expect(floorPlan(keep.tiles)).toEqual(floorPlan(draft.tiles));
	expect(keep.props).not.toEqual(draft.props);
});

it("varia a mobília só no andar escolhido e preserva portas, pistas e posições do encontro", () => {
	const [upper, lower] = createCryptLevels(6, 159, undefined, "loop", true);
	const [sameUpper, variedLower] = createCryptLevels(
		6,
		159,
		undefined,
		"loop",
		true,
		[0, 1],
	);
	expect(sameUpper).toEqual(upper);
	expect(variedLower.tiles).toEqual(lower.tiles);
	expect(variedLower.roomLabels).toEqual(lower.roomLabels);
	expect(variedLower.doors).toEqual(lower.doors);
	expect(variedLower.props).not.toEqual(lower.props);
	expect(variedLower.generatedEncounter).toEqual(lower.generatedEncounter);
	expect(studioGeneratedClue(variedLower)).toEqual(studioGeneratedClue(lower));
	expect(studioGeneratedEnemies(variedLower)).toEqual(
		studioGeneratedEnemies(lower),
	);

	const post = createDungeonDraft("keep", 6, 159, "linear", true);
	const variedPost = createDungeonDraft("keep", 6, 159, "linear", true, 1);
	expect(variedPost.tiles).toEqual(post.tiles);
	expect(variedPost.props).not.toEqual(post.props);
	expect(studioGeneratedClue(variedPost)).toEqual(studioGeneratedClue(post));
	expect(studioGeneratedEnemies(variedPost)).toEqual(
		studioGeneratedEnemies(post),
	);
});

it("gera uma câmara chanfrada e salas com recuos que ainda podem ser mobiliadas", () => {
	const map = createDungeonDraft("crypt", 8, 159, "loop");
	const visited = new Set<string>();
	const cuts: number[] = [];
	for (const [key, tile] of Object.entries(map.tiles)) {
		if (!isStudioRoomFloor(tile) || visited.has(key)) continue;
		const [col, row] = key.split(",").map(Number);
		const room = findStudioRoom(map, { col, row });
		if (!room) continue;
		for (const cell of room.cells) visited.add(keyOf(cell));
		const boxArea = (room.right - room.left + 1) * (room.bottom - room.top + 1);
		cuts.push(boxArea - room.cells.length);
		if (cuts.at(-1)) {
			expect(room.entrances.size).toBeGreaterThan(0);
			expect(
				map.props.some(({ point }) =>
					room.inside.has(keyOf(tileAt(point, map))),
				),
			).toBe(true);
		}
	}
	expect(cuts).toHaveLength(8);
	expect(cuts).toEqual(expect.arrayContaining([0, 4]));
	expect(Math.max(...cuts)).toBeGreaterThan(4);
});

it("mantém os nomes dos cômodos presos ao piso quando a planta cresce", () => {
	for (const theme of ["crypt", "keep", "house", "inn"] as const) {
		const map = createDungeonDraft(theme, 6, 159);
		const rooms = map.roomLabels ?? [];
		expect(rooms).toHaveLength(6);
		const larger = resizeStudioMap(map, map.width + 2, map.height + 3, {
			col: 2,
			row: 3,
		});
		if (!larger) throw new Error("Planta ampliada ausente");
		expect(larger.roomLabels?.map(({ name }) => name)).toEqual(
			rooms.map(({ name }) => name),
		);
		rooms.forEach(({ point }, i) => {
			const before = tileAt(point, map);
			const after = tileAt(larger.roomLabels?.[i].point ?? point, larger);
			expect(after).toEqual({ col: before.col + 2, row: before.row + 3 });
			expect(isStudioRoomFloor(larger.tiles[keyOf(after)])).toBe(true);
		});
	}
});

it.each(["exploration", "linear", "loop"] as const)(
	"mantém salas e portas jogáveis em diferentes tamanhos e sementes (%s)",
	(layout) => {
		for (const count of DUNGEON_ROOM_COUNTS) {
			for (let seed = 0; seed < 40; seed++) {
				const map = createDungeonDraft("crypt", count, seed, layout);
				const entry = tileAt(map.token, map);
				const seen = new Set([keyOf(entry)]);
				const cells = [entry];
				expect(map.tiles[keyOf(entry)]).toBe("floor");
				for (let i = 0; i < cells.length; i++) {
					const { row, col } = cells[i];
					for (const [dx, dy] of directions) {
						const next = { row: row + dy, col: col + dx };
						const key = keyOf(next);
						const tile = map.tiles[key];
						if (seen.has(key) || (tile !== "floor" && tile !== "door"))
							continue;
						seen.add(key);
						cells.push(next);
					}
				}
				expect(seen.size).toBe(
					Object.values(map.tiles).filter((tile) => tile !== "wall").length,
				);
				expect(map.effects.length).toBeGreaterThanOrEqual(count);
				expect(
					map.props.every(
						({ point }) => map.tiles[keyOf(tileAt(point, map))] === "floor",
					),
				).toBe(true);

				const walls = studioMapWalls(map, map.width * 64, map.height * 64);
				const lights = studioMapLights(
					exportableLanterns(map),
					walls,
					map.width * 64,
					map.height * 64,
					64,
				);
				expect(
					lights.filter(({ source }) => source === "sconce").length,
				).toBeGreaterThanOrEqual(count);
				const doors = walls.filter(({ kind }) => kind === "door");
				if (layout === "exploration")
					expect(doors.length).toBeGreaterThanOrEqual(2 * (count - 1));
				else
					expect(doors.length).toBe(
						2 * (layout === "loop" ? count : count - 1),
					);
				for (const { x1, x2, y1, y2 } of doors) {
					const col = Math.floor((x1 + x2) / 128);
					const row = Math.floor((y1 + y2) / 128);
					const horizontal = y1 === y2;
					expect(map.tiles[`${col},${row}`]).toBe("door");
					expect(
						map.tiles[
							`${col - (horizontal ? 1 : 0)},${row - (horizontal ? 0 : 1)}`
						],
					).toBe("wall");
					expect(
						map.tiles[
							`${col + (horizontal ? 1 : 0)},${row + (horizontal ? 0 : 1)}`
						],
					).toBe("wall");
				}
			}
		}
	},
);

it.each(["exploration", "linear", "loop"] as const)(
	"gera andares independentes com passagem em piso livre e marcada nos dois sentidos (%s)",
	(layout) => {
		for (const size of DUNGEON_ROOM_COUNTS) {
			for (const seed of [0, 19, 175, 0xffffffff]) {
				const levels = createCryptLevels(
					size,
					seed,
					["upper", "lower"],
					layout,
				);
				const [upper, lower] = levels;
				expect(
					createCryptLevels(size, seed, ["upper", "lower"], layout),
				).toEqual(levels);
				expect(lower.tiles).not.toEqual(upper.tiles);
				for (const [map, destination] of [
					[upper, lower],
					[lower, upper],
				]) {
					expect(map.doors).toHaveLength(1);
					const [door] = map.doors ?? [];
					const stair = map.props.find(({ asset }) => asset === "stone-stair");
					if (!stair) throw new Error("Escada sem arte na planta");
					const landing = tileAt(door.point, map);
					expect(tileAt(stair.point, map)).toEqual({
						col: landing.col,
						row: landing.row - 2,
					});
					expect(map.tiles[keyOf(tileAt(stair.point, map))]).toBe("floor");
					expect(
						(door.point.y - stair.point.y) * map.height - stair.size / 2,
					).toBeGreaterThan(0.5);
					expect(door.target).toEqual({ mapId: destination.id });
					expect(map.tiles[keyOf(tileAt(door.point, map))]).toBe("floor");
					expect(
						map.props.some(
							({ point }) =>
								keyOf(tileAt(point, map)) === keyOf(tileAt(door.point, map)),
						),
					).toBe(false);
				}
				for (const [map, name] of [
					[upper, "Bruma do santuário"],
					[lower, "Bruma do ossuário"],
				] as const) {
					const mist = map.effects.find(({ kind }) => kind === "mist");
					expect(mist?.name).toBe(name);
					expect(mist?.points).toHaveLength(8);
					expect(
						mist?.points.every((point) =>
							isStudioRoomFloor(map.tiles[keyOf(tileAt(point, map))]),
						),
					).toBe(true);
				}
			}
		}
	},
);

it("modela a capela, as câmaras funerárias e o santuário da cripta para a vista 3D", () => {
	for (const seed of [17, 159, 1439]) {
		const draft = createDungeonDraft("crypt", 6, seed, "loop");
		const modeled = studioFurnitureItems(draft).map(({ kind }) => kind);
		expect(modeled).toEqual(
			expect.arrayContaining([
				"pillar",
				"altar",
				"marble-shrine",
				"crypt-bell",
				"sarcophagus",
				"pew",
			]),
		);
		expect(draft.ambiencePreset).toBe("crypt");
		const landmark = draft.props.find(({ asset }) => asset === "crypt-bell");
		const sanctum = draft.roomLabels?.find(
			({ purpose }) => purpose === "cryptSanctum",
		);
		if (!landmark || !sanctum) throw Error("Santuário sem sino");
		const room = findStudioRoom(draft, tileAt(sanctum.point, draft));
		const key = keyOf(tileAt(landmark.point, draft));
		expect(room?.inside.has(key)).toBe(true);
		expect(room?.entrances.has(key)).toBe(false);
		expect(
			new Set(
				draft.effects
					.filter(
						({ id, kind }) =>
							kind === "lantern" && !id.startsWith("passage-light-"),
					)
					.map(({ intensity }) => intensity),
			),
		).toEqual(new Set([46, 61, 75]));
	}
});

it.each(["exploration", "linear", "loop"] as const)(
	"mobilia o posto de guarda com materiais, luzes e peças para cada função (%s)",
	(layout) => {
		for (const seed of [0, 17, 159, 1439]) {
			const map = createDungeonDraft("keep", 6, seed, layout);
			const surfaces = Object.values(map.tiles);
			expect(surfaces).toEqual(
				expect.arrayContaining(["wood", "pavers", "floor"]),
			);
			expect(map.finish?.style).toBe("stonework");
			expect(map.ambiencePreset).toBe("hearth");
			expect(
				map.effects.filter(({ kind }) => kind === "lantern").length,
			).toBeGreaterThanOrEqual(6);

			const furniture = studioFurnitureItems(map);
			expect(furniture.map(({ kind }) => kind)).toEqual(
				expect.arrayContaining([
					"weapon-rack",
					"bed",
					"table",
					"blacksmith-forge",
					"chest",
				]),
			);
			expect(
				furniture.every(({ point }) =>
					isStudioRoomFloor(map.tiles[keyOf(tileAt(point, map))]),
				),
			).toBe(true);
			expect(
				furniture.some(
					({ point }) =>
						keyOf(tileAt(point, map)) === keyOf(tileAt(map.token, map)),
				),
			).toBe(false);
		}
	},
);

it.each(["crypt", "keep"] as const)(
	"prepara a pista e dois inimigos em casas válidas quando solicitado (%s)",
	(theme) => {
		expect(createDungeonDraft(theme, 4, 17).generatedEncounter).toBeUndefined();
		for (const count of DUNGEON_ROOM_COUNTS) {
			for (const seed of [0, 17, 159, 1439]) {
				const map = createDungeonDraft(theme, count, seed, "exploration", true);
				const play = prepareStudioGeneratedPlay(map, "cena");
				expect(play?.enemies).toHaveLength(2);
				expect(play?.discoveries).toHaveLength(1);
				expect(
					new Set(play?.enemies.map(({ point }) => keyOf(tileAt(point, map))))
						.size,
				).toBe(2);
				expect(play?.discoveries[0].scene_id).toBe("cena");
			}
		}
	},
);

it("recupera na mesma sala um inimigo coberto por mobília e preserva o outro", () => {
	const map = createDungeonDraft("crypt", 4, 159, "loop", true);
	const [guard, acolyte] = studioEncounterPositions(map);
	if (!guard.point || !acolyte.point)
		throw Error("Encontro sem posições iniciais");
	const blocked = {
		...map,
		props: [
			...map.props,
			{
				id: "new-chest",
				name: "Baú",
				asset: "chest" as const,
				point: guard.point,
				size: 1.4,
				angle: 0,
				layer: "objects" as const,
				audience: "everyone" as const,
				visible: true,
			},
		],
	};
	const [next, other] = studioEncounterPositions(blocked);
	if (!next.point) throw Error("O inimigo sumiu depois de mover o baú");
	const room = findStudioRoom(map, tileAt(guard.point, map));
	expect(room?.inside.has(keyOf(tileAt(next.point, map)))).toBe(true);
	expect(next.relocated).toBe(true);
	expect(next.point).not.toEqual(guard.point);
	expect(other.point).toEqual(acolyte.point);
	expect(
		prepareStudioGeneratedPlay(blocked, "mapa")?.enemies.map(
			({ point }) => point,
		),
	).toEqual([next.point, acolyte.point]);
	expect(positionStudioEncounterEnemy(blocked, 0, guard.point)).toBeNull();
	expect(positionStudioEncounterEnemy(blocked, 0, acolyte.point)).toBeNull();
	expect(positionStudioEncounterEnemy(blocked, 0, { x: -1, y: 0 })).toBeNull();
	const placed = positionStudioEncounterEnemy(blocked, 0, next.point);
	if (!placed) throw Error("Piso livre rejeitado");
	expect(studioEncounterPositions(placed)[0]).toMatchObject({
		point: next.point,
		relocated: false,
	});
	expect(placed.generatedEncounter?.enemyPoints[0]).toEqual(next.point);
	expect(blocked.generatedEncounter?.enemyPoints[0]).toEqual(guard.point);
});

it("resolve posições duplicadas e preserva o plano de inimigos salvo antes da âncora", () => {
	const map = createDungeonDraft("keep", 4, 17, "linear", true);
	const encounter = map.generatedEncounter;
	if (!encounter) throw Error("Encontro ausente");
	const [point] = encounter.enemyPoints;
	const legacy = {
		...map,
		generatedEncounter: {
			theme: encounter.theme,
			cluePropId: encounter.cluePropId,
			enemyPoints: [point, point],
		},
	};
	const [first, second] = studioEncounterPositions(legacy);
	expect(first).toMatchObject({ point, relocated: false });
	expect(second.relocated).toBe(true);
	expect(second.point).toBeDefined();
	expect(second.point).not.toEqual(point);
});

it("prepara uma pista de descida em cada cripta conectada com conteúdo jogável", () => {
	for (const count of DUNGEON_ROOM_COUNTS) {
		for (const seed of [0, 17, 159, 1439]) {
			for (const layout of ["linear", "exploration", "loop"] as const) {
				const [upper, lower] = createCryptLevels(
					count,
					seed,
					undefined,
					layout,
					true,
				);
				const basin = upper.props.find(
					({ id }) => id === upper.generatedClue?.propId,
				);
				if (!basin)
					throw new Error(
						`Pia ausente com ${count} salas, semente ${seed} e tipo ${layout}`,
					);
				const play = prepareStudioGeneratedPlay(upper, "superior");
				expect(play?.discoveries).toMatchObject([
					{
						scene_id: "superior",
						title: "Vigília do ossuário",
						x_ratio: basin.point.x,
						y_ratio: basin.point.y,
					},
				]);
				expect(play?.enemies).toEqual([]);
				expect(
					prepareStudioGeneratedPlay(lower, "inferior")?.enemies,
				).toHaveLength(2);
			}
		}
	}
});

it("não publica a pista quando a pia está reservada ao mestre ou quando o conteúdo está desativado", () => {
	const [upper] = createCryptLevels(4, 159, undefined, "exploration", true);
	const cluePropId = upper.generatedClue?.propId;
	expect(cluePropId).toBeDefined();
	const privateBasin = {
		...upper,
		props: upper.props.map((prop) =>
			prop.id === cluePropId ? { ...prop, audience: "gm" as const } : prop,
		),
	};
	expect(prepareStudioGeneratedPlay(privateBasin, "superior")).toBeUndefined();
	const [withoutContent] = createCryptLevels(4, 159);
	expect(
		prepareStudioGeneratedPlay(withoutContent, "superior"),
	).toBeUndefined();
});

it("usa as salas desenhadas, com a entrada marcada e quatro corredores no circuito", () => {
	const sketch = [5, 1, 0, 4];
	const plan = dungeonSketchLayout(sketch);
	expect(plan).toMatchObject({
		slots: [
			{ col: 1, row: 1 },
			{ col: 1, row: 0 },
			{ col: 0, row: 0 },
			{ col: 0, row: 1 },
		],
		connections: [
			[0, 1],
			[0, 3],
			[1, 2],
			[2, 3],
		],
	});
	for (const theme of ["crypt", "keep"] as const) {
		for (const seed of [1, 159, 444]) {
			const map = createDungeonDraft(theme, 8, seed, "linear", true, 0, sketch);
			expect(map.width).toBe(map.height);
			expect(map.roomLabels).toHaveLength(sketch.length);
			expect(
				Object.values(map.tiles).filter((tile) => tile === "door"),
			).toHaveLength(8);
			expect(map.token.x).toBeGreaterThan(0.5);
			expect(map.token.y).toBeGreaterThan(0.5);
			expect(map.generatedEncounter?.enemyPoints).toHaveLength(2);
			expect(
				createDungeonDraft(theme, 4, seed, "loop", true, 0, sketch),
			).toEqual(map);
		}
	}
	expect(dungeonSketchLayout([0, 5])).toBeUndefined();
	expect(dungeonSketchLayout([0, 0])).toBeUndefined();
	expect(dungeonSketchLayout([0, 16])).toBeUndefined();
});
