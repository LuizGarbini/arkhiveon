import { z } from "zod";
import type { StudioDiscoveryResult } from "./studio-discovery";
import type { StudioEncounter } from "./studio-encounter";
import type { StudioTableScene } from "./studio-table-model";

const name = z.string().trim().min(1).max(120);
const names = z.array(name).min(1).max(20).optional();
const prose = z.string().trim().min(1).max(3000);

/** Regras da história, lidas pela mesa. Tudo é citado pelo nome que a pessoa vê. */
export const adventureStory = z.object({
	/** Portas que parecem parede até a descoberta certa. */
	secretDoors: z
		.array(
			z.object({
				mapId: z.string().min(1).max(120),
				cell: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
				foundBy: name,
			}),
		)
		.max(40)
		.optional(),
	/** Testes cuja falha muda a história e não se refaz com calma. */
	setbacks: z
		.array(z.object({ label: name, text: prose }))
		.max(40)
		.optional(),
	/** Descobertas que encerram o confronto da própria cena. */
	truces: names,
	/** O primeiro final cujas condições valem é o que acontece. */
	endings: z
		.array(
			z.object({
				id: name,
				title: name,
				text: prose,
				when: z
					.object({ lit: names, unlit: names, found: names, defeated: names })
					.refine((when) => Object.values(when).some(Boolean), {
						message: "Um final precisa de pelo menos uma condição.",
					}),
			}),
		)
		.max(12)
		.optional(),
});

type DeepReadonly<T> = T extends object
	? { readonly [K in keyof T]: DeepReadonly<T[K]> }
	: T;
export type AdventureStory = DeepReadonly<z.infer<typeof adventureStory>>;
export type AdventureEnding = NonNullable<AdventureStory["endings"]>[number];

type Visit = {
	scene: StudioTableScene;
	encounter?: StudioEncounter | null;
	discoveryResults?: ReadonlyMap<string, StudioDiscoveryResult>;
};

/** O que já aconteceu nas cenas visitadas. Uma cena não vista não conta. */
export function adventureFacts(
	visits: readonly Visit[],
	fallen: ReadonlySet<string> = new Set(),
) {
	const lit = new Set<string>();
	const unlit = new Set<string>();
	const found = new Set<string>();
	const defeated = new Set(fallen);
	for (const { scene, encounter, discoveryResults } of visits) {
		for (const { id, label } of scene.lightSwitches ?? []) {
			const light = scene.lights?.find((entry) => entry.id === id);
			if (light) (light.level === "dark" ? unlit : lit).add(label);
		}
		for (const { id, label } of scene.discoveries ?? [])
			if (discoveryResults?.get(id)?.outcome === "found") found.add(label);
		for (const enemy of fallenEnemies(scene, encounter)) defeated.add(enemy);
	}
	return { lit, unlit, found, defeated };
}

export function fallenEnemies(
	scene: StudioTableScene,
	encounter: StudioEncounter | null | undefined,
) {
	return (encounter?.actors ?? []).flatMap(({ id, side, hp }) => {
		const enemy =
			side === "enemy" && hp === 0
				? scene.preparedEnemies?.find((entry) => entry.id === id)
				: undefined;
		return enemy ? [enemy.name] : [];
	});
}

export function reachedEnding(
	story: AdventureStory | undefined,
	facts: ReturnType<typeof adventureFacts>,
) {
	return story?.endings?.find(({ when }) =>
		(["lit", "unlit", "found", "defeated"] as const).every((fact) =>
			(when[fact] ?? []).every((entry) => facts[fact].has(entry)),
		),
	);
}

function doorsAt(
	scene: StudioTableScene,
	cells: readonly (readonly [number, number])[],
) {
	return new Set(
		scene.walls
			.filter(({ x1, y1, x2, y2 }) =>
				cells.some(
					([col, row]) =>
						Math.hypot(
							(x1 + x2) / 2 - (col + 0.5) * scene.cell,
							(y1 + y2) / 2 - scene.top - (row + 0.5) * scene.cell,
						) <=
						scene.cell * 0.51,
				),
			)
			.map(({ id }) => id),
	);
}

/** A porta secreta entra na mesa como parede. */
export function concealDoors(
	scene: StudioTableScene,
	story: AdventureStory | undefined,
): StudioTableScene {
	const cells = (story?.secretDoors ?? [])
		.filter(({ mapId }) => mapId === scene.studioMapId)
		.map(({ cell }) => cell);
	if (!cells.length) return scene;
	const hidden = doorsAt(scene, cells);
	return {
		...scene,
		walls: scene.walls.map((wall) =>
			wall.kind === "door" && hidden.has(wall.id)
				? { ...wall, kind: "wall", isOpen: false }
				: wall,
		),
	};
}

export function revealDoors(
	scene: StudioTableScene,
	story: AdventureStory | undefined,
	label: string,
): StudioTableScene {
	const cells = (story?.secretDoors ?? [])
		.filter(
			({ mapId, foundBy }) => mapId === scene.studioMapId && foundBy === label,
		)
		.map(({ cell }) => cell);
	if (!cells.length) return scene;
	const shown = doorsAt(scene, cells);
	return {
		...scene,
		walls: scene.walls.map((wall) =>
			wall.kind === "wall" && shown.has(wall.id)
				? { ...wall, kind: "door", isOpen: true }
				: wall,
		),
	};
}
