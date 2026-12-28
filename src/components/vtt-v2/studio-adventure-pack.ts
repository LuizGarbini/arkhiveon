import { z } from "zod";
import type { AdventureHero } from "@/lib/adventures/heroes";
import { VTT_AMBIENCES } from "@/lib/vtt/ambience-audio";
import { TOKEN_FIGURES } from "@/lib/vtt/token-figure";
import { LIGHT_LEVELS } from "@/lib/vtt/vision";
import { MAP_CATALOG } from "./map-catalog";
import { EFFECTS } from "./scene-preview";
import { type AdventureStory, adventureStory } from "./studio-adventure-story";
import { ASSETS } from "./studio-assets";
import { FINISH_STYLES } from "./studio-finish";
import { floorMotifs } from "./studio-floor-inlays";
import type { StudioLessonStep } from "./studio-lesson";
import { MAX_STUDIO_GRID_SIZE, type StudioMap, TERRAIN } from "./studio-model";
import { CLASSIC_FURNISHINGS } from "./studio-room-furnishing";
import { THEMED_FURNISHINGS } from "./studio-themed-furnishing";

export const ADVENTURE_FORMAT = "arkhiveon-aventura";
export const MAX_ADVENTURE_SCENES = 10;
export const MAX_ADVENTURE_FILE = 12 * 1024 * 1024;

type AdventureDetails = {
	format: typeof ADVENTURE_FORMAT;
	version: 1;
	id: string;
	title: string;
	hook: string;
	language: string;
	environment: string;
	levels: string;
	players: string;
	minutes: readonly [number, number];
	authors: readonly string[];
	license: string;
	guide: readonly { title: string; text: string }[];
	story?: AdventureStory;
};

/** Uma aventura pronta. Os mapas só são desenhados quando alguém os abre. */
export type StudioAdventurePack = AdventureDetails & {
	maps: () => StudioMap[];
	/** Guia da primeira partida. Não vai para o arquivo. */
	lesson?: readonly StudioLessonStep[];
	/** Heróis prontos, criados com as cenas. Não vão para o arquivo. */
	heroes?: readonly AdventureHero[];
};

type AdventureFile = AdventureDetails & { maps: StudioMap[] };

const keys = <T extends object>(record: T) =>
	Object.keys(record) as [keyof T & string, ...(keyof T & string)[]];
const idsOf = <T extends string>(items: readonly { id: T }[]) =>
	items.map(({ id }) => id) as [T, ...T[]];

const text = (limit: number) => z.string().trim().min(1).max(limit);
const id = z.string().min(1).max(120);
const number = z.number().finite();
const ratio = number.min(0).max(1);
const point = z.object({ x: ratio, y: ratio });
// Efeitos como chuva podem passar um pouco da borda.
const loosePoint = z.object({
	x: number.min(-1).max(2),
	y: number.min(-1).max(2),
});
const cellKey = z.string().regex(/^\d{1,3},\d{1,3}$/);
const seed = z.number().int().min(0).max(0xffffffff);
const audience = z.enum(["everyone", "gm"]);
const size = number.min(0.1).max(MAX_STUDIO_GRID_SIZE);
const light = z.enum(LIGHT_LEVELS as ["bright", "dim", "dark"]);
const asset = z.enum(idsOf(ASSETS));

// Vínculos e itens pertencem à campanha de origem e ficam de fora.
const discovery = z
	.object({
		kind: z.enum(["letter", "treasure", "trap"]).optional(),
		label: text(80),
		hint: z.string().max(300).optional(),
		skill: text(60),
		difficulty: z.number().int().min(0).max(99),
		radius_cells: number.min(0.5).max(20),
		title: text(120),
		body: text(5000),
		reward_name: text(120).optional(),
		reward_quantity: z.number().int().min(1).max(999).optional(),
		trap_consequence: text(1000).optional(),
		trap_damage: z.number().int().min(1).max(999).optional(),
	})
	.refine(({ kind, reward_name }) => kind !== "treasure" || reward_name, {
		message: "Um tesouro precisa dizer o que contém.",
	})
	.refine(({ kind, trap_consequence }) => kind !== "trap" || trap_consequence, {
		message: "Uma armadilha precisa dizer o que acontece.",
	})
	.refine(({ kind, difficulty }) => difficulty > 0 || kind === "treasure", {
		message: "Só baús podem abrir sem teste.",
	});

const combat = z.object({
	armorClass: z.number().int().min(1).max(40),
	weaponName: text(80),
	damageType: z.enum([
		"slashing",
		"piercing",
		"bludgeoning",
		"acid",
		"cold",
		"fire",
		"force",
		"lightning",
		"necrotic",
		"poison",
		"psychic",
		"radiant",
		"thunder",
	]),
});

const building = z.object({
	point: loosePoint,
	width: size,
	depth: size,
	angle: number,
});

const map = z
	.object({
		id,
		name: text(120),
		width: z.number().int().min(1).max(MAX_STUDIO_GRID_SIZE),
		height: z.number().int().min(1).max(MAX_STUDIO_GRID_SIZE),
		aspectRatio: number.min(0.05).max(20).optional(),
		ambiencePreset: z.enum(idsOf(VTT_AMBIENCES)).optional(),
		arrivalText: text(240).optional(),
		ambientLight: light.optional(),
		catalogId: id.optional(),
		generatedEncounter: z
			.object({
				theme: z.enum(["crypt", "keep"]),
				cluePropId: id.optional(),
				roomAnchor: point.optional(),
				enemyPoints: z.array(point).max(20),
				creatures: z
					.record(z.coerce.number(), z.enum(["wolf", "spider", "drake"]))
					.optional(),
			})
			.optional(),
		cast: z
			.array(
				z.object({
					id,
					name: text(80),
					side: z.enum(["enemy", "npc"]),
					point,
					figure: z.enum(idsOf(TOKEN_FIGURES)).optional(),
					portrait: z
						.string()
						.regex(/^[a-z-]{1,40}$/)
						.optional(),
					hp: z.number().int().min(1).max(9999),
					visible: z.literal(true).optional(),
					combat: combat.optional(),
					talk: discovery.optional(),
				}),
			)
			.max(40)
			.optional(),
		generatedClue: z
			.object({ kind: z.literal("crypt-descent"), propId: id })
			.optional(),
		generatedClueOverride: z
			.object({ propId: id, content: discovery })
			.optional(),
		objectDiscoveries: z.record(id, discovery).optional(),
		roomLabels: z
			.array(
				z.object({
					name: text(120),
					point,
					purpose: z.enum(keys(CLASSIC_FURNISHINGS)).optional(),
					chamber: z.enum(keys(THEMED_FURNISHINGS)).optional(),
					motif: z.enum([...floorMotifs, "none"]).optional(),
				}),
			)
			.max(200)
			.optional(),
		locationGroup: id.optional(),
		doors: z
			.array(
				z.object({
					id,
					label: text(120),
					point,
					target: z.union([
						z.object({ mapId: id }),
						z.object({ template: z.enum(idsOf(MAP_CATALOG)) }),
					]),
					playerVisible: z.boolean().optional(),
					anchor: z
						.object({
							propId: id,
							offset: z.object({ x: number, y: number }),
						})
						.nullish(),
				}),
			)
			.max(60)
			.optional(),
		roofs: z.array(building).max(200).optional(),
		bridges: z.array(building).max(60).optional(),
		// Endereços externos entregariam a visita de quem abre o arquivo.
		background: z
			.string()
			.regex(/^data:image\/(png|jpeg|webp);base64,/)
			.optional(),
		finish: z
			.object({
				style: z.enum(keys(FINISH_STYLES)),
				seed,
				origin: z.object({ col: number, row: number }).optional(),
				localSeeds: z.record(cellKey, seed).optional(),
				wetArea: z
					.object({ left: number, top: number, right: number, bottom: number })
					.optional(),
			})
			.optional(),
		rockWalls: z.boolean().optional(),
		initialOpenings: z.record(cellKey, z.enum(["door", "window"])).optional(),
		tiles: z.record(cellKey, z.enum(keys(TERRAIN))),
		effects: z
			.array(
				z.object({
					id,
					preserveFurnishing: z.literal(true).optional(),
					kind: z.enum(keys(EFFECTS)),
					name: text(120),
					layer: z.enum(["ground", "objects", "overhead"]),
					points: z.array(loosePoint).min(1).max(200),
					intensity: number.min(0).max(100),
					lightLevel: light.optional(),
					lightRadiusCells: number.min(0).max(60).optional(),
					playerToggle: z.boolean().optional(),
					speed: number.min(0).max(100),
					visible: z.boolean(),
					audience,
				}),
			)
			.max(600),
		props: z
			.array(
				z.object({
					id,
					preserveFurnishing: z.literal(true).optional(),
					asset,
					name: text(120),
					point: loosePoint,
					size,
					angle: number,
					layer: z.enum(["objects", "overhead"]),
					audience,
					visible: z.boolean(),
				}),
			)
			.max(1500),
		removedFurnishings: z
			.array(
				z.object({ id, asset: z.union([asset, z.literal("lantern")]), point }),
			)
			.max(1500)
			.optional(),
		layers: z.object({
			ground: z.boolean(),
			objects: z.boolean(),
			overhead: z.boolean(),
		}),
		grid: z.boolean(),
		token: point,
		entryPoint: point.optional(),
	})
	.superRefine(({ name, width, height, tiles, props, effects, cast }, ctx) => {
		const issue = (message: string) =>
			ctx.addIssue({ code: "custom", message: `${name}: ${message}` });
		if (
			Object.keys(tiles).some((key) => {
				const [col, row] = key.split(",").map(Number);
				return col >= width || row >= height;
			})
		)
			issue("há piso fora do mapa.");
		const ids = [...props, ...effects, ...(cast ?? [])].map(({ id }) => id);
		if (new Set(ids).size !== ids.length) issue("há peças com o mesmo id.");
	});

const adventureFile = z
	.object({
		format: z.literal(ADVENTURE_FORMAT, {
			errorMap: () => ({ message: "Este arquivo não é uma aventura." }),
		}),
		version: z.literal(1, {
			errorMap: () => ({
				message: "A aventura foi feita para outra versão do Arkhiveon.",
			}),
		}),
		id,
		title: text(120),
		hook: text(600),
		language: text(20),
		environment: text(120),
		levels: text(40),
		players: text(40),
		minutes: z.tuple([
			z.number().int().min(1).max(6000),
			z.number().int().min(1).max(6000),
		]),
		authors: z.array(text(120)).min(1).max(20),
		license: text(300),
		guide: z.array(z.object({ title: text(120), text: text(5000) })).max(60),
		story: adventureStory.optional(),
		maps: z
			.array(map)
			.min(1, "A aventura não tem nenhuma cena.")
			.max(
				MAX_ADVENTURE_SCENES,
				`A aventura passa de ${MAX_ADVENTURE_SCENES} cenas.`,
			),
	})
	.superRefine(({ maps }, ctx) => {
		const ids = new Set(maps.map(({ id }) => id));
		if (ids.size !== maps.length)
			ctx.addIssue({
				code: "custom",
				message: "Há duas cenas com o mesmo id.",
			});
		for (const { id, name, doors } of maps)
			for (const { label, target } of doors ?? [])
				if (
					"mapId" in target &&
					(!ids.has(target.mapId) || target.mapId === id)
				)
					ctx.addIssue({
						code: "custom",
						message: `${name}: “${label}” leva a uma cena que não veio no arquivo.`,
					});
	});

export type AdventureReading =
	| { ok: true; adventure: AdventureFile }
	| { ok: false; issues: string[] };

/** Confere um arquivo inteiro antes de qualquer gravação. */
export function readAdventureFile(source: string): AdventureReading {
	if (source.length > MAX_ADVENTURE_FILE)
		return { ok: false, issues: ["O arquivo passa de 12 MB."] };
	let value: unknown;
	try {
		value = JSON.parse(source);
	} catch {
		return {
			ok: false,
			issues: ["O arquivo está incompleto ou não é uma aventura."],
		};
	}
	const result = adventureFile.safeParse(value);
	if (result.success) return { ok: true, adventure: result.data };
	const issues = result.error.issues.map(({ code, message, path }) =>
		code === "custom" || code === "invalid_literal" || path.length < 2
			? message
			: `Dado inválido em ${path.join(" › ")}.`,
	);
	return { ok: false, issues: [...new Set(issues)] };
}

export function adventureFileOf(pack: StudioAdventurePack) {
	const { lesson: _, heroes: _heroes, ...file } = pack;
	return JSON.stringify({ ...file, maps: pack.maps() });
}

/** Uma cópia com ids novos. Abrir o mesmo pacote duas vezes cria duas cópias
 * independentes e nunca toca nos mapas que já existem. */
export function copyAdventureMaps(
	maps: readonly StudioMap[],
	makeId: () => string = () => crypto.randomUUID(),
): StudioMap[] {
	const ids = new Map(maps.map(({ id }) => [id, makeId()]));
	const groups = new Map<string, string>();
	const groupOf = (group: string) => {
		const known = ids.get(group) ?? groups.get(group);
		if (known) return known;
		const created = makeId();
		groups.set(group, created);
		return created;
	};
	return maps.map((map) => ({
		...map,
		id: ids.get(map.id) ?? map.id,
		...(map.locationGroup && { locationGroup: groupOf(map.locationGroup) }),
		...(map.doors && {
			doors: map.doors.map((door) => ({
				...door,
				target:
					"mapId" in door.target
						? { mapId: ids.get(door.target.mapId) ?? door.target.mapId }
						: door.target,
			})),
		}),
	}));
}

export function adventureContents(maps: readonly StudioMap[]) {
	const count = (of: (map: StudioMap) => number) =>
		maps.reduce((total, map) => total + of(map), 0);
	const cast = (map: StudioMap, side: "enemy" | "npc") =>
		map.cast?.filter((member) => member.side === side) ?? [];
	return {
		scenes: maps.length,
		characters: count((map) => cast(map, "npc").length),
		enemies: count((map) => cast(map, "enemy").length),
		discoveries: count(
			(map) =>
				Object.keys(map.objectDiscoveries ?? {}).length +
				cast(map, "npc").filter(({ talk }) => talk).length,
		),
	};
}
