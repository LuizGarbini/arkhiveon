import { z } from "zod";
import { readStudioCryptFloor } from "@/lib/vtt/studio-crypt-floor";
import { readStudioFurniture } from "@/lib/vtt/studio-furniture";
import { readStudioSurfaceEffects } from "@/lib/vtt/studio-surface-effects";
import { readStudioWater } from "@/lib/vtt/studio-water";

/**
 * Formato nativo de campanha, versão 1.
 *
 * Um ZIP com extensão `.arkhiveon`:
 * - `manifesto.json`: versão, contagens, imagens com sha256, o que ficou de fora;
 * - `campanha.json`: os registros, com as mesmas colunas do banco;
 * - `imagens/<sha256>.<ext>`: cada imagem uma vez só.
 *
 * Nenhum id do banco sai no arquivo. Cada registro leva uma marca local
 * `{{tabela:hash}}`, igual toda vez que a mesma campanha é exportada, e quem o
 * cita usa a mesma marca. Imagens são `{{asset:sha256}}`.
 */
export const CAMPAIGN_FORMAT = "arkhiveon-campanha";
export const CAMPAIGN_FORMAT_VERSION = 1;
export const CAMPAIGN_EXTENSION = ".arkhiveon";
export const MANIFEST_PATH = "manifesto.json";
export const CONTENT_PATH = "campanha.json";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES = 3000;
export const MAX_MANIFEST_BYTES = 4 * 1024 * 1024;
export const MAX_CONTENT_BYTES = 96 * 1024 * 1024;
export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_ROWS = 60_000;

export const IMAGE_EXTENSIONS = {
	"image/webp": "webp",
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/gif": "gif",
} as const;

export const WORLD = "{{world}}";
export const CAMPAIGN = "{{campaign}}";
export const MARK = /\{\{([a-z_]+)(?::([0-9a-f]{16,64}))?\}\}/g;
const mark = (kind: string) =>
	z.string().regex(new RegExp(`^\\{\\{${kind}:[0-9a-f]{16}\\}\\}$`));

/** Caminho de arte que já vem no aplicativo. */
export const BUILT_IN_IMAGE = /^\/(?!\/)[\w/-]+\.(webp|png|jpe?g|svg)$/i;
const ASSET = /^\{\{asset:[0-9a-f]{64}\}\}$/;
const asset = z.string().regex(ASSET);
export const isPackImage = (value: string) =>
	!value || ASSET.test(value) || BUILT_IN_IMAGE.test(value);
const image = z.string().refine(isPackImage);

const text = (max: number, min = 0) =>
	z
		.string()
		.max(max)
		.refine((value) => value.trim().length >= min);
const name = text(500);
const number = z.number().finite().min(-1e9).max(1e9);
const int = number.int();
const ratio = number.min(0).max(1);
const date = z.string().datetime({ offset: true });
const times = { created_at: date, updated_at: date };
const json = z.unknown();
const list = (max: number) => z.array(json).max(max);
/** A coluna `data`: a ficha inteira, com tamanho que o banco aceita bem. */
const data = z
	.record(json)
	.refine((value) => JSON.stringify(value).length <= 2_000_000);
const studio = (read: (value: unknown) => unknown, bytes: number) =>
	json.nullable().refine(
		(value) =>
			value === null ||
			(Array.isArray(value) && !value.length) ||
			// jsonb separa itens com espaço: a folga evita recusa no meio da gravação.
			(read(value) !== undefined && JSON.stringify(value).length <= bytes),
	);

const scoped = {
	publication_scope: z.enum(["global", "restricted"]),
	campaign_ids: z.array(z.literal(CAMPAIGN)).max(1),
	visibility: z.enum(["public", "master_secret"]),
};
const ambience = z
	.enum(["rain", "hearth", "cave", "shore", "crypt", "tension"])
	.nullable();
const presetSize = number.min(0.5).max(10).multipleOf(0.5);
const scene = { scene_id: mark("vtt_scenes") };

const schemas = {
	factions: z.object({
		id: mark("factions"),
		name,
		leader: name,
		seat: name,
		goals: text(50_000),
		alignment: name,
		influence: text(50_000),
		description: text(200_000),
		image_url: image,
		data,
		...times,
	}),
	faction_reputations: z.object({
		faction_id: mark("factions"),
		status: z.enum(["ally", "neutral", "hostile", "unfriendly"]),
	}),
	npcs: z.object({
		id: mark("npcs"),
		name,
		importance: name,
		data,
		...scoped,
		...times,
	}),
	locations: z.object({
		id: mark("locations"),
		name,
		location_type: name,
		region: name,
		data,
		...scoped,
		...times,
	}),
	items: z.object({
		id: mark("items"),
		name,
		item_type: name,
		rarity: name,
		data,
		...scoped,
		...times,
	}),
	lores: z.object({
		id: mark("lores"),
		title: name,
		category: name,
		importance: name,
		is_secret: z.boolean(),
		data,
		...scoped,
		...times,
	}),
	world_news: z.object({
		id: mark("world_news"),
		title: name,
		body: text(200_000),
		category: name,
		audience: scoped.publication_scope,
		campaign_ids: scoped.campaign_ids,
		visibility: scoped.visibility,
		comments_locked: z.boolean(),
		...times,
	}),
	custom_templates: z.object({
		id: mark("custom_templates"),
		name,
		description: text(50_000).nullable(),
		data,
		...times,
	}),
	image_assets: z.object({
		id: mark("image_assets"),
		name,
		url: asset,
		mime_type: name,
		size_bytes: int.min(0),
		width: int.nullable(),
		height: int.nullable(),
		is_private: z.boolean(),
		visible_to_co_gms: z.boolean(),
		visible_to_players: z.boolean(),
		...times,
	}),
	characters: z.object({
		id: mark("characters"),
		name,
		system: name,
		data,
		...times,
	}),
	sessions: z.object({
		id: mark("sessions"),
		title: name,
		session_number: int,
		session_date: name,
		data,
		...times,
	}),
	vtt_scene_folders: z.object({
		id: mark("vtt_scene_folders"),
		name: text(80, 1),
		order_index: int,
		...times,
	}),
	vtt_scenes: z
		.object({
			id: mark("vtt_scenes"),
			folder_id: mark("vtt_scene_folders").nullable(),
			name: text(500),
			map_image_url: image.nullable(),
			width: int.min(1).max(100_000),
			height: int.min(1).max(100_000),
			map_scale: number.gt(0).max(8),
			grid_type: z.enum(["square", "hex_pointy", "hex_flat", "none"]),
			grid_size: number.min(10).max(400),
			grid_color: text(40),
			grid_opacity: ratio,
			grid_offset_x: number.min(0),
			grid_offset_y: number.min(0),
			grid_scale_distance: number,
			grid_scale_unit: z.enum(["m", "ft", "sq"]),
			fog_enabled: z.boolean(),
			fog_exploration: z.boolean(),
			light_level: z.enum(["bright", "dim", "dark"]),
			order_index: int,
			ambience_preset: ambience,
			combat_ambience_preset: ambience,
			// Arquivos feitos antes da frase de chegada não a trazem.
			arrival_text: text(240, 1).nullish(),
			arrival_x_ratio: ratio.nullable(),
			arrival_y_ratio: ratio.nullable(),
			studio_entry_x_ratio: ratio.nullable(),
			studio_entry_y_ratio: ratio.nullable(),
			studio_environment: z.enum(["crypt", "tavern", "cavern"]).nullable(),
			studio_crypt_floor: studio(readStudioCryptFloor, 200_000),
			studio_furniture: studio(readStudioFurniture, 88_000),
			studio_water: studio(readStudioWater, 230_000),
			studio_surface_effects: studio(readStudioSurfaceEffects, 480_000),
			...times,
		})
		.refine(
			(row) =>
				row.grid_offset_x < row.grid_size &&
				row.grid_offset_y < row.grid_size &&
				(row.arrival_x_ratio === null) === (row.arrival_y_ratio === null) &&
				(row.studio_entry_x_ratio === null) ===
					(row.studio_entry_y_ratio === null),
		),
	vtt_token_size_presets: z.object({
		tiny: presetSize,
		small: presetSize,
		medium: presetSize,
		large: presetSize,
		huge: presetSize,
		gargantuan: presetSize,
		colossal: presetSize,
	}),
	vtt_notes: z.object({
		id: mark("vtt_notes"),
		title: text(120),
		body: text(20_000),
		...times,
	}),
	vtt_tokens: z
		.object({
			id: mark("vtt_tokens"),
			...scene,
			character_id: mark("characters").nullable(),
			npc_id: mark("npcs").nullable(),
			name,
			avatar_url: image.nullable(),
			layer: z.enum(["map", "token", "gm"]),
			x: number,
			y: number,
			size_cells: number.gt(0).max(100),
			rotation: number,
			hp_current: int.nullable(),
			hp_max: int.nullable(),
			temp_hp: int.nullable(),
			elevation: number,
			conditions: list(100),
			auras: list(100),
			vision_range: number,
			is_locked: z.boolean(),
			is_hidden: z.boolean(),
			has_independent_sheet: z.boolean(),
			miniature_style: z
				.enum([
					"traveler",
					"scout",
					"guard",
					"mystic",
					"wolf",
					"spider",
					"drake",
				])
				.nullable(),
			...times,
		})
		.refine(
			(row) => !row.has_independent_sheet || (!row.character_id && !row.npc_id),
		),
	vtt_token_sheets: z.object({ token_id: mark("vtt_tokens"), ...scene, data }),
	vtt_walls: z
		.object({
			id: mark("vtt_walls"),
			...scene,
			x1: number,
			y1: number,
			x2: number,
			y2: number,
			kind: z.enum(["wall", "door", "window"]),
			is_open: z.boolean(),
		})
		.refine(
			(row) =>
				(row.x1 !== row.x2 || row.y1 !== row.y2) &&
				(!row.is_open || row.kind !== "wall"),
		),
	vtt_light_zones: z.object({
		id: mark("vtt_light_zones"),
		...scene,
		shape: z.enum(["circle", "rect", "polygon"]),
		level: z.enum(["bright", "dim", "dark"]),
		geometry: z.union([
			z.object({ x: number, y: number, radius: number }).passthrough(),
			z
				.object({ x: number, y: number, width: number, height: number })
				.passthrough(),
			z
				.object({
					points: z
						.array(z.object({ x: number, y: number }))
						.min(3)
						.max(64),
				})
				.passthrough(),
		]),
		created_at: date,
	}),
	vtt_fog_states: z.object({ ...scene, revealed_paths: list(20_000) }),
	vtt_scene_discoveries: z
		.object({
			id: mark("vtt_scene_discoveries"),
			...scene,
			kind: z.enum(["letter", "treasure", "trap"]),
			x_ratio: ratio,
			y_ratio: ratio,
			radius_cells: number.min(0.5).max(6),
			label: text(80, 1),
			hint: text(280),
			skill: text(60, 1),
			difficulty: int.min(0).max(99),
			title: text(120, 1),
			body: text(6000, 1),
			entity_links: list(32),
			reward_name: text(120, 1).nullable(),
			reward_quantity: int.min(1).max(99),
			reward_item_id: mark("items").nullable(),
			trap_consequence: text(6000, 1).nullable(),
			trap_damage: int.min(1).max(9999).nullable(),
			shared_letter: z
				.object({
					title: text(120),
					body: text(6000),
					entity_links: list(32).optional(),
					shared_by: text(120).optional(),
				})
				.nullable(),
			created_at: date,
		})
		.refine(
			(row) =>
				(row.difficulty > 0 || row.kind === "treasure") &&
				(row.kind !== "treasure" || row.reward_name !== null) &&
				(row.kind !== "trap" || row.trap_consequence !== null) &&
				(row.reward_item_id === null || row.kind === "treasure") &&
				(row.trap_damage === null || row.kind === "trap"),
		),
	vtt_scene_passages: z
		.object({
			id: mark("vtt_scene_passages"),
			...scene,
			destination_scene_id: mark("vtt_scenes"),
			label: text(80, 1),
			x_ratio: ratio,
			y_ratio: ratio,
			player_visible: z.boolean(),
		})
		.refine((row) => row.scene_id !== row.destination_scene_id),
} as const;

export type PortableTable = keyof typeof schemas;
export type PortableRow = Record<string, unknown>;

/** `world`: do mundo. `both`: do mundo e da campanha. Na ordem de gravação. */
export const PORTABLE_TABLES: readonly {
	name: PortableTable;
	scope: "world" | "both" | "campaign" | "scene";
	label: readonly [one: string, many: string];
	/** Tabelas que chegaram depois: podem faltar num banco antigo. */
	optional?: true;
	perScene?: number;
	max?: number;
}[] = [
	{ name: "factions", scope: "world", label: ["facção", "facções"] },
	{
		name: "faction_reputations",
		scope: "campaign",
		label: ["reputação de facção", "reputações de facção"],
	},
	{ name: "npcs", scope: "both", label: ["NPC", "NPCs"] },
	{ name: "locations", scope: "both", label: ["local", "locais"] },
	{ name: "items", scope: "both", label: ["item", "itens"] },
	{ name: "lores", scope: "both", label: ["lore", "lores"] },
	{
		name: "world_news",
		scope: "world",
		label: ["notícia do mural", "notícias do mural"],
	},
	{
		name: "custom_templates",
		scope: "campaign",
		label: ["layout de ficha", "layouts de ficha"],
	},
	{
		name: "image_assets",
		scope: "campaign",
		label: ["imagem da galeria", "imagens da galeria"],
		optional: true,
	},
	{
		name: "characters",
		scope: "campaign",
		label: ["personagem", "personagens"],
	},
	{ name: "sessions", scope: "campaign", label: ["sessão", "sessões"] },
	{
		name: "vtt_scene_folders",
		scope: "campaign",
		label: ["pasta de cenas", "pastas de cenas"],
		optional: true,
	},
	{ name: "vtt_scenes", scope: "campaign", label: ["cena", "cenas"] },
	{
		name: "vtt_token_size_presets",
		scope: "campaign",
		label: ["tabela de tamanhos", "tabelas de tamanhos"],
		optional: true,
		max: 1,
	},
	{
		name: "vtt_notes",
		scope: "campaign",
		label: ["nota sua", "notas suas"],
		optional: true,
		max: 200,
	},
	{ name: "vtt_tokens", scope: "scene", label: ["token", "tokens"] },
	{
		name: "vtt_token_sheets",
		scope: "scene",
		label: ["ficha de token", "fichas de token"],
		optional: true,
	},
	{
		name: "vtt_walls",
		scope: "scene",
		label: ["parede ou porta", "paredes e portas"],
		optional: true,
	},
	{
		name: "vtt_light_zones",
		scope: "scene",
		label: ["luz", "luzes"],
		optional: true,
		perScene: 200,
	},
	{
		name: "vtt_fog_states",
		scope: "scene",
		label: ["névoa de cena", "névoas de cena"],
		perScene: 1,
	},
	{
		name: "vtt_scene_discoveries",
		scope: "scene",
		label: ["descoberta", "descobertas"],
		optional: true,
		perScene: 64,
	},
	{
		name: "vtt_scene_passages",
		scope: "scene",
		label: ["passagem", "passagens"],
		optional: true,
	},
];

export function portableColumns(table: PortableTable): string[] {
	const schema = schemas[table];
	return Object.keys(
		"shape" in schema ? schema.shape : schema.innerType().shape,
	);
}

export const rowSchema = (table: PortableTable): z.ZodTypeAny => schemas[table];

const mission = z
	.object({
		id: mark("quests"),
		title: text(500),
		status: z.enum(["active", "completed", "failed"]),
		category: z.enum(["main", "side"]),
	})
	.passthrough();
const loot = z
	.object({
		id: mark("loot"),
		name: text(500),
		quantity: number,
	})
	.passthrough();

const rows = z.array(z.record(json)).max(MAX_ROWS);
export const contentSchema = z
	.object({
		campaign: z
			.object({
				name: text(100, 1),
				description: text(20_000),
				system: text(80, 1),
			})
			.strict(),
		world: z.object({ name: text(120, 1) }).strict(),
		tables: z.record(rows),
		quests: z.array(mission).max(2000),
		loot: z.array(loot).max(2000),
	})
	.strict();
export type CampaignContent = {
	campaign: { name: string; description: string; system: string };
	world: { name: string };
	tables: Partial<Record<PortableTable, PortableRow[]>>;
	quests: PortableRow[];
	loot: PortableRow[];
};

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const omitted = z.object({
	what: text(300, 1),
	reason: text(600, 1),
	count: int.min(1).optional(),
	/** Era para ir e não foi: o arquivo não serve como única cópia. */
	lost: z.boolean().optional(),
});
export type Omitted = z.infer<typeof omitted>;

export const manifestSchema = z.object({
	format: z.literal(CAMPAIGN_FORMAT),
	version: z.literal(CAMPAIGN_FORMAT_VERSION),
	exportedAt: date,
	title: text(100, 1),
	content: z.object({
		path: z.literal(CONTENT_PATH),
		sha256,
		bytes: int.min(2).max(MAX_CONTENT_BYTES),
	}),
	assets: z
		.array(
			z.object({
				path: z.string().regex(/^imagens\/[0-9a-f]{64}\.(webp|png|jpg|gif)$/),
				sha256,
				type: z.enum(["image/webp", "image/png", "image/jpeg", "image/gif"]),
				bytes: int.min(1).max(MAX_IMAGE_BYTES),
			}),
		)
		.max(MAX_IMAGES),
	/** Contagens por tabela: conferidas contra o conteúdo. */
	counts: z.record(int.min(0)),
	omitted: z.array(omitted).max(200),
});
export type CampaignManifest = z.infer<typeof manifestSchema>;
export type PackAsset = CampaignManifest["assets"][number];

export async function sha256Hex(
	value: Uint8Array<ArrayBuffer> | ArrayBuffer | string,
) {
	const bytes =
		typeof value === "string" ? new TextEncoder().encode(value) : value;
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
}

/** Refaz um valor JSON trocando os textos. `undefined` tira a chave ou o item. */
export function mapJson(
	value: unknown,
	text: (value: string, path: readonly string[]) => unknown,
	path: readonly string[] = [],
): unknown {
	if (typeof value === "string") return text(value, path);
	if (Array.isArray(value))
		return value
			.map((item) => mapJson(item, text, path))
			.filter((item) => item !== undefined);
	if (value && typeof value === "object") {
		const next: Record<string, unknown> = {};
		for (const [key, item] of Object.entries(value)) {
			const label = text(key, ["#"]);
			const mapped = mapJson(item, text, [...path, key]);
			if (typeof label === "string" && mapped !== undefined)
				next[label] = mapped;
		}
		return next;
	}
	return value;
}

const IMAGE_KEY =
	/(image|avatar|map|portrait|photo|picture|banner|cover|icon|logo|thumb|thumbnail)(_?ur[il]|_?src)?$|^(url|src)$/i;

/** Campos que a interface carrega sozinha, ou seja, que fariam uma visita. */
export function loadsImage(path: readonly string[]) {
	return (
		IMAGE_KEY.test(path.at(-1) ?? "") ||
		path.includes("customFields") ||
		path.includes("systemFields")
	);
}

export const isWebAddress = (value: string) =>
	/^\s*(https?:)?\/\//i.test(value);

export function contentCounts(content: CampaignContent) {
	const counts: Record<string, number> = {};
	for (const { name } of PORTABLE_TABLES) {
		const total = content.tables[name]?.length ?? 0;
		if (total) counts[name] = total;
	}
	if (content.quests.length) counts.quests = content.quests.length;
	if (content.loot.length) counts.loot = content.loot.length;
	return counts;
}

const EXTRA_LABELS: Record<string, readonly [string, string]> = {
	quests: ["missão", "missões"],
	loot: ["espólio", "espólios"],
};

/** "3 personagens", na ordem do formato. */
export function describeCounts(counts: Record<string, number>) {
	return [
		...PORTABLE_TABLES.map(({ name, label }) => [name, label] as const),
		...Object.entries(EXTRA_LABELS),
	].flatMap(([name, [one, many]]) => {
		const total = counts[name];
		return total ? [{ name, total, label: total === 1 ? one : many }] : [];
	});
}
