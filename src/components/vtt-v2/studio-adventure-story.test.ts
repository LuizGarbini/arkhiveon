import { describe, expect, test } from "vitest";
import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import { hitTestDoorIcon, type WallPoint } from "@/lib/vtt/walls";
import { FAROL_ADVENTURE } from "./studio-adventure-farol";
import { FORJA_ADVENTURE } from "./studio-adventure-forja";
import {
	adventureFileOf,
	readAdventureFile,
	type StudioAdventurePack,
} from "./studio-adventure-pack";
import {
	adventureFacts,
	concealDoors,
	reachedEnding,
	revealDoors,
} from "./studio-adventure-story";
import { studioMapWalls } from "./studio-campaign-geometry";
import {
	canInspectDiscovery,
	STUDIO_DISCOVERY_REACH,
} from "./studio-discovery";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { studioMapDiscoveries } from "./studio-generated-play";
import type { StudioMap } from "./studio-model";
import type { StudioTableScene } from "./studio-table-model";
import { walkNear, walkToPoint } from "./studio-table-walk";

const CELL = 20;

/** A geometria de jogo do mapa, sem desenhar nada. */
function sceneOf(map: StudioMap) {
	const width = map.width * CELL;
	const height = map.height * CELL;
	return {
		title: map.name,
		studioMapId: map.id,
		width,
		height,
		top: 0,
		bottom: height,
		cell: CELL,
		walls: studioMapWalls(map, width, height).map((wall, index) => ({
			...wall,
			id: `w${index}`,
			sceneId: map.id,
		})),
		furniture: projectStudioFurniture(studioFurnitureItems(map), width, height),
		tokens: [],
	} as unknown as StudioTableScene;
}

const facts = (over: Partial<Record<string, string[]>>) => {
	const set = (key: string) => new Set(over[key]);
	return {
		lit: set("lit"),
		unlit: set("unlit"),
		found: set("found"),
		defeated: set("defeated"),
	};
};

describe("finais", () => {
	test.each([
		[{ lit: ["Sinal falso"], unlit: ["Luz do farol"] }, undefined],
		[{ lit: ["Luz do farol", "Sinal falso"] }, "duas-luzes"],
		// Quem nunca viu o sinal falso também não o apagou.
		[{ lit: ["Luz do farol"] }, "duas-luzes"],
		[{ lit: ["Luz do farol"], unlit: ["Sinal falso"] }, "barco-seguro"],
		[
			{
				lit: ["Luz do farol"],
				unlit: ["Sinal falso"],
				defeated: ["Irene, a sinaleira"],
			},
			"luz-tomada",
		],
		[
			{
				lit: ["Luz do farol"],
				unlit: ["Sinal falso"],
				found: ["Lâmpada do farol"],
			},
			"porto-inteiro",
		],
	])("o Farol responde às escolhas %#", (happened, id) => {
		expect(reachedEnding(FAROL_ADVENTURE.story, facts(happened))?.id).toBe(id);
	});

	test("a Forja termina pela nota ou pela luta", () => {
		const end = (happened: Partial<Record<string, string[]>>) =>
			reachedEnding(FORJA_ADVENTURE.story, facts(happened))?.id;
		expect(end({})).toBeUndefined();
		expect(end({ found: ["Bigorna da primeira nota"] })).toBe("primeira-nota");
		expect(end({ defeated: ["Draco de brasas"] })).toBe("brasas-frias");
	});
});

test("os fatos juntam luzes, descobertas e vencidos de todas as cenas", () => {
	const visit = (scene: object) => scene as StudioTableScene;
	const result = adventureFacts(
		[
			{
				scene: visit({
					lightSwitches: [{ id: "a", label: "Sinal falso" }],
					lights: [{ id: "a", level: "dark" }],
					discoveries: [
						{ id: "x", label: "Baú" },
						{ id: "y", label: "Vela" },
					],
				}),
				discoveryResults: new Map([
					["x", { outcome: "found", total: 12 }],
					["y", { outcome: "missed", total: 2 }],
				]),
			},
			{
				scene: visit({ preparedEnemies: [{ id: "i", name: "Irene" }] }),
				encounter: {
					actors: [
						{ id: "i", side: "enemy", hp: 0 },
						{ id: "scout", side: "party", hp: 0 },
					],
				} as never,
			},
		],
		new Set(["Vigia"]),
	);
	expect([...result.unlit]).toEqual(["Sinal falso"]);
	expect([...result.lit]).toEqual([]);
	expect([...result.found]).toEqual(["Baú"]);
	expect([...result.defeated]).toEqual(["Vigia", "Irene"]);
});

test.each([FAROL_ADVENTURE, FORJA_ADVENTURE])(
	"$title só cita o que existe nas cenas",
	(pack: StudioAdventurePack) => {
		const maps = pack.maps();
		const labels = new Set(
			maps.flatMap((map) =>
				studioMapDiscoveries(map).map(({ fields }) => fields.label),
			),
		);
		const lights = new Set(
			maps.flatMap(({ effects }) =>
				effects.flatMap(({ name, playerToggle }) =>
					playerToggle ? [name] : [],
				),
			),
		);
		const enemies = new Set(
			maps.flatMap(({ cast }) =>
				(cast ?? []).flatMap(({ name, side }) =>
					side === "enemy" ? [name] : [],
				),
			),
		);
		const { story } = pack;
		for (const { when } of story?.endings ?? []) {
			for (const light of [...(when.lit ?? []), ...(when.unlit ?? [])])
				expect(lights).toContain(light);
			for (const label of when.found ?? []) expect(labels).toContain(label);
			for (const enemy of when.defeated ?? []) expect(enemies).toContain(enemy);
		}
		for (const label of [
			...(story?.truces ?? []),
			...(story?.setbacks ?? []).map((entry) => entry.label),
			...(story?.secretDoors ?? []).map(({ foundBy }) => foundBy),
		])
			expect(labels).toContain(label);
		const reading = readAdventureFile(adventureFileOf(pack));
		expect(reading.ok && reading.adventure.story).toEqual(story);
	},
);

test("a porta dos contrabandistas é parede até alguém achar as pedras", () => {
	const map = FAROL_ADVENTURE.maps()[2];
	const open = sceneOf(map);
	const doors = (scene: StudioTableScene) =>
		scene.walls.filter(({ kind }) => kind === "door");
	expect(doors(open)).toHaveLength(1);
	const spot = { x: 10.5 * CELL, y: 24.5 * CELL };
	const hidden = concealDoors(open, FAROL_ADVENTURE.story);
	expect(doors(hidden)).toHaveLength(0);
	expect(hidden.walls).toHaveLength(open.walls.length);
	expect(hitTestDoorIcon(hidden.walls, spot, CELL)).toBeNull();
	expect(
		doors(revealDoors(hidden, FAROL_ADVENTURE.story, "Engradado pendurado")),
	).toHaveLength(0);
	expect(
		doors(revealDoors(hidden, FAROL_ADVENTURE.story, "Pedras fora do lugar")),
	).toMatchObject([{ isOpen: true }]);
});

test("com as portas abertas, dá para chegar a tudo que se investiga", () => {
	for (const pack of [FAROL_ADVENTURE, FORJA_ADVENTURE])
		for (const map of pack.maps()) {
			const closed = sceneOf(map);
			const scene = {
				...closed,
				walls: closed.walls.map((wall) =>
					wall.kind === "door" ? { ...wall, isOpen: true } : wall,
				),
			};
			const spots = studioMapDiscoveries(map).map(({ point, fields }) => ({
				label: fields.label,
				reach: fields.radius_cells ?? STUDIO_DISCOVERY_REACH,
				x: point.x * scene.width,
				y: point.y * scene.height,
			}));
			const walk = (from: WallPoint, spot: (typeof spots)[number]) =>
				walkNear(scene, from, spot, spot.reach, (point) =>
					canInspectDiscovery(point, spot, CELL, scene.walls, spot.reach),
				);
			const start = {
				x: map.token.x * scene.width,
				y: map.token.y * scene.height,
			};
			// Da chegada e também de cada parada: o lado de onde se vem muda a casa.
			const stops = [
				start,
				...spots.flatMap((spot) => walk(start, spot)?.at(-1) ?? []),
				...Object.keys(map.tiles).flatMap((key) => {
					const [col, row] = key.split(",").map(Number);
					// Fora do centro da casa, como num toque qualquer do mapa.
					const at = { x: (col + 0.3) * CELL, y: (row + 0.7) * CELL };
					const path =
						(col + row) % 4 === 0 ? walkToPoint(scene, start, at) : null;
					return path?.at(-1) ?? [];
				}),
			];
			const unreachable = stops.flatMap((from) =>
				spots
					.filter((spot) => !walk(from, spot))
					.map(({ label }) => ({
						label: `${label} desde ${from.x / CELL}, ${from.y / CELL}`,
					})),
			);
			expect(unreachable.map(({ label }) => label)).toEqual([]);
		}
}, 20_000);
