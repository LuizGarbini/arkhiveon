import { afterEach, describe, expect, it } from "vitest";
import { createCanalDistrict } from "./studio-canal";
import {
	createCryptLevels,
	createDungeonDraft,
	DUNGEON_ROOM_COUNTS,
	DUNGEON_THEMES,
	type DungeonRoomCount,
	type DungeonTheme,
} from "./studio-dungeon";
import {
	hasElaborateArchitecture,
	hasRevisedFurnishing,
	STUDIO_DENSITIES,
	type StudioDensity,
	type StudioGeneratorOptions,
} from "./studio-generator-options";
import { auditStudioMap } from "./studio-map-audit";
import { tileAt } from "./studio-model";
import { findStudioSpace } from "./studio-room-furnishing";

// Testes longos e seguidos não deixariam o Vitest responder a tempo.
afterEach(() => new Promise((resolve) => setTimeout(resolve)));

const seeds = Array.from(
	{ length: 20 },
	(_, index) => Math.imul(index + 1, 0x2545f491) >>> 0,
);
const densities = Object.keys(STUDIO_DENSITIES) as StudioDensity[];
const draft = (
	theme: DungeonTheme,
	count: DungeonRoomCount,
	seed: number,
	options: StudioGeneratorOptions,
	encounter = false,
) =>
	createDungeonDraft(
		theme,
		count,
		seed,
		undefined,
		encounter,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		options,
	);

const plans = (Object.keys(DUNGEON_THEMES) as DungeonTheme[]).flatMap(
	(theme) => [
		{ theme, architecture: undefined },
		...(hasElaborateArchitecture(theme)
			? [{ theme, architecture: "elaborate" as const }]
			: []),
	],
);

describe.each(plans)("$theme, arquitetura $architecture", (plan) => {
	const { theme, architecture } = plan;

	it.each(densities)(
		"mobília %s: sem sobreposição, portas livres e tudo alcançável",
		(density) => {
			for (const count of DUNGEON_ROOM_COUNTS)
				for (const seed of seeds) {
					const map = draft(theme, count, seed, { density, architecture });
					const context = `${count} salas, semente ${seed}`;
					const { problems, reached } = auditStudioMap(map);
					expect(problems, context).toEqual([]);
					// Na mobília rica, o pátio do fortim também é arrumado.
					const named = count + Number(theme === "fort" && density === "rich");
					expect(map.roomLabels, context).toHaveLength(named);
					const rooms = (map.roomLabels ?? []).map(({ name, point }) => {
						const room = findStudioSpace(map, tileAt(point, map));
						if (!room) throw Error(`${context}: ${name} sem contorno`);
						expect(
							[...room.inside].some((key) => reached.has(key)),
							`${context}: ${name}`,
						).toBe(true);
						return room;
					});
					// Duas etiquetas na mesma sala indicariam câmaras fundidas.
					expect(
						new Set(rooms.map(({ cells: [{ col, row }] }) => `${col},${row}`))
							.size,
						context,
					).toBe(named);
				}
		},
		60_000,
	);

	it("repete o mapa com a mesma semente e enche mais a cada densidade", () => {
		const totals = densities.map((density) => {
			let total = 0;
			for (const seed of seeds) {
				const map = draft(theme, 6, seed, { density, architecture });
				expect(draft(theme, 6, seed, { density, architecture })).toEqual(map);
				total += map.props.length;
			}
			return total;
		});
		expect(totals[1]).toBeGreaterThan(totals[0] * 1.15);
		expect(totals[2]).toBeGreaterThan(totals[1] * 1.15);
	}, 60_000);
});

it("nenhuma sala fica vazia com a mobília normal", () => {
	for (const { theme, architecture } of plans)
		for (const seed of seeds) {
			const map = draft(theme, 8, seed, { density: "normal", architecture });
			for (const { name, point } of map.roomLabels ?? []) {
				const room = findStudioSpace(map, tileAt(point, map));
				const inside = map.props.filter((prop) => {
					const { col, row } = tileAt(prop.point, map);
					return room?.inside.has(`${col},${row}`);
				});
				expect(
					inside.length,
					`${theme} ${architecture} ${seed}: ${name}`,
				).toBeGreaterThanOrEqual(hasRevisedFurnishing(theme) ? 2 : 1);
			}
		}
}, 60_000);

it("mantém pistas, encontro e andares jogáveis com a mobília rica", () => {
	for (const seed of seeds) {
		const levels = createCryptLevels(
			6,
			seed,
			undefined,
			"loop",
			true,
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			{ density: "rich" },
		);
		const keep = draft("keep", 6, seed, { density: "rich" }, true);
		for (const map of [...levels, keep])
			expect(auditStudioMap(map).problems, `${map.name} ${seed}`).toEqual([]);
		// A peça da pista vem da lista comum, então a densidade não a tira.
		const [normal] = createCryptLevels(6, seed, undefined, "loop", true);
		expect(levels[0].generatedClue).toEqual(normal.generatedClue);
		for (const { generatedEncounter } of [levels[1], keep]) {
			expect(generatedEncounter?.cluePropId, `${seed}`).toBeDefined();
			expect(generatedEncounter?.enemyPoints, `${seed}`).toHaveLength(2);
		}
	}
}, 60_000);

it("mantém o bairro curvo e os interiores dele livres", () => {
	for (const course of ["straight", "bend", "meander"] as const)
		for (const density of densities)
			for (const seed of seeds) {
				const { map, interiors } = createCanalDistrict(
					8,
					seed,
					"bairro",
					"clear",
					course,
					density,
				);
				for (const scene of [map, ...interiors])
					expect(
						auditStudioMap(scene).problems,
						`${scene.name} ${course} ${density} ${seed}`,
					).toEqual([]);
			}
}, 60_000);
