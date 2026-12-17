import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { exportCampaign } from "./export";
import {
	type CampaignContent,
	MARK,
	PORTABLE_TABLES,
	type PortableRow,
	type PortableTable,
} from "./format";
import { type CampaignPack, readCampaignFile } from "./read";

/** Dados fictícios compartilhados pelos testes do pacote de campanha. */

export type TestClient = SupabaseClient<Database>;
export type Rows = Partial<Record<string, PortableRow[]>>;

export const uid = (n: number) =>
	`a0000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
export const GM = uid(1);
export const PLAYER = uid(2);
export const GM_EMAIL = "mestre.portatil@example.invalid";
export const PLAYER_EMAIL = "jogador.portatil@example.invalid";
export const WORLD_ID = uid(10);
export const CAMPAIGN_ID = uid(11);
export const OTHER_CAMPAIGN = uid(12);
export const IMAGES = "https://imagens.test";

const when = (minute: number) =>
	new Date(Date.UTC(2026, 10, 1, 12, minute))
		.toISOString()
		.replace("Z", "+00:00");
const times = (minute: number) => ({
	created_at: when(minute),
	updated_at: when(minute + 1),
});
const owned = { user_id: GM, created_by: GM };
const scoped = {
	world_id: WORLD_ID,
	campaign_id: CAMPAIGN_ID,
	publication_scope: "restricted",
	visibility: "public",
	campaign_ids: [CAMPAIGN_ID, OTHER_CAMPAIGN],
};

export const imageUrl = (n: number) =>
	`${IMAGES}/${GM}/campanha/${1_700_000_000_000 + n}-${uid(900 + n)}.webp`;

/** Um WebP mínimo para o conferidor: cabeçalho certo e miolo diferente. */
export function webp(seed: number, size = 64) {
	const bytes = new Uint8Array(size).fill(seed);
	bytes.set(new TextEncoder().encode("RIFF"), 0);
	bytes.set(new TextEncoder().encode("WEBP"), 8);
	return new Blob([bytes], { type: "image/webp" });
}

export function seedRows(): Rows {
	const scene = {
		campaign_id: CAMPAIGN_ID,
		grid_type: "square",
		grid_size: 70,
		grid_color: "#ffffff",
		grid_opacity: 0.2,
		grid_scale_distance: 1.5,
		grid_scale_unit: "m",
		grid_offset_x: 3,
		grid_offset_y: 4,
		map_scale: 1,
		width: 2800,
		height: 2100,
		fog_enabled: true,
		fog_exploration: true,
		light_level: "dark",
		ambience_preset: "shore",
		combat_ambience_preset: "tension",
		arrival_x_ratio: 0.25,
		arrival_y_ratio: 0.5,
		studio_entry_x_ratio: null,
		studio_entry_y_ratio: null,
		studio_environment: null,
		studio_crypt_floor: null,
		studio_furniture: null,
		studio_water: null,
		studio_surface_effects: null,
	};
	const npcData = {
		id: uid(30),
		name: "Faroleira",
		worldId: WORLD_ID,
		campaignIds: [CAMPAIGN_ID],
		createdBy: GM,
		share: "chosen",
		sharedWith: [PLAYER],
		description: `Contato: ${PLAYER_EMAIL}. <3 o mar.`,
		imageUrl: imageUrl(1),
		entityLinks: [
			{ id: uid(600), entityKind: "location", entityId: uid(40) },
			{ id: uid(601), entityKind: "npc", entityId: uid(777) },
		],
	};
	return {
		worlds: [{ id: WORLD_ID, owner_user_id: GM, name: "Arquipélago" }],
		campaigns: [
			{
				id: CAMPAIGN_ID,
				owner_id: GM,
				world_id: WORLD_ID,
				name: "O Farol da Maré Morta",
				description: "Uma luz que não devia estar acesa.",
				system: "dnd5e",
			},
			{
				id: OTHER_CAMPAIGN,
				owner_id: GM,
				world_id: WORLD_ID,
				name: "Outra mesa",
				description: "",
				system: "dnd5e",
			},
		],
		factions: [
			{
				id: uid(20),
				world_id: WORLD_ID,
				name: "Vigias da Costa",
				leader: "Ilka",
				seat: "Cais",
				goals: "Manter o farol apagado",
				alignment: "",
				influence: "",
				description: "",
				image_url: "https://rastreio.example/pixel.png",
				data: {},
				...times(1),
			},
		],
		faction_reputations: [
			{ faction_id: uid(20), campaign_id: CAMPAIGN_ID, status: "hostile" },
		],
		npcs: [
			{
				id: uid(30),
				...owned,
				...scoped,
				name: "Faroleira",
				importance: "major",
				data: npcData,
				...times(2),
			},
			{
				id: uid(31),
				...owned,
				...scoped,
				campaign_id: OTHER_CAMPAIGN,
				campaign_ids: [OTHER_CAMPAIGN],
				name: "Segredo de outra mesa",
				importance: "major",
				data: { id: uid(31) },
				...times(3),
			},
		],
		locations: [
			{
				id: uid(40),
				...owned,
				...scoped,
				name: "Farol",
				location_type: "Ruína",
				region: "Norte",
				data: { id: uid(40), name: "Farol", parentLocation: "", imageUrl: "" },
				...times(4),
			},
		],
		items: [
			{
				id: uid(50),
				...owned,
				...scoped,
				publication_scope: "global",
				campaign_ids: [],
				name: "Lança de sal",
				item_type: "Arma",
				rarity: "raro",
				data: { id: uid(50), name: "Lança de sal", imageUrl: imageUrl(2) },
				...times(5),
			},
		],
		lores: [
			{
				id: uid(60),
				...owned,
				...scoped,
				visibility: "master_secret",
				title: "A primeira maré",
				category: "Mito",
				importance: "core",
				is_secret: true,
				data: { id: uid(60), title: "A primeira maré", content: "…" },
				...times(6),
			},
		],
		world_news: [
			{
				id: uid(70),
				world_id: WORLD_ID,
				author_id: GM,
				title: "Barcos perdidos",
				body: "Três nesta semana.",
				category: "Aviso",
				audience: "restricted",
				campaign_ids: [CAMPAIGN_ID],
				visibility: "public",
				comments_locked: false,
				...times(7),
			},
		],
		custom_templates: [
			{
				id: uid(80),
				...owned,
				campaign_id: CAMPAIGN_ID,
				name: "Ficha curta",
				description: "",
				data: { id: uid(80), name: "Ficha curta", baseSystem: "dnd5e" },
				...times(8),
			},
		],
		image_assets: [
			{
				id: uid(90),
				campaign_id: CAMPAIGN_ID,
				created_by: GM,
				name: "Mapa do farol",
				url: imageUrl(3),
				storage_key: imageUrl(3).slice(IMAGES.length + 1),
				mime_type: "image/webp",
				size_bytes: 64,
				width: 2800,
				height: 2100,
				is_private: true,
				visible_to_co_gms: true,
				visible_to_players: false,
				visible_user_ids: [PLAYER],
				...times(9),
			},
		],
		characters: [
			{
				id: uid(100),
				user_id: PLAYER,
				created_by: PLAYER,
				campaign_id: CAMPAIGN_ID,
				name: "Téo",
				system: "dnd5e",
				data: {
					id: uid(100),
					characterName: "Téo",
					customTemplateId: uid(80),
					imageUrl: imageUrl(1),
					notes: "Deve um favor à Faroleira.\nMáx. 2 por dia.",
					inventoryList: [
						{
							id: uid(602),
							name: "Lança de sal",
							quantity: 1,
							campaignItemId: uid(50),
						},
					],
					familyRelations: [
						{ id: uid(603), relatedCharacterId: uid(101), kind: "sibling" },
					],
				},
				...times(10),
			},
			{
				id: uid(101),
				...owned,
				campaign_id: CAMPAIGN_ID,
				name: "Nara",
				system: "dnd5e",
				data: { id: uid(101), characterName: "Nara" },
				...times(11),
			},
		],
		sessions: [
			{
				id: uid(110),
				...owned,
				campaign_id: CAMPAIGN_ID,
				title: "Noite de névoa",
				session_number: 1,
				session_date: "2026-11-01",
				data: { id: uid(110), title: "Noite de névoa", dmNotes: "Sino às 3h." },
				...times(12),
			},
		],
		vtt_scene_folders: [
			{
				// O VTT cria a pasta de uma aventura com o id da primeira cena.
				id: uid(130),
				campaign_id: CAMPAIGN_ID,
				name: "Ato 1",
				order_index: 0,
				...times(13),
			},
		],
		vtt_scenes: [
			{
				...scene,
				id: uid(130),
				folder_id: uid(130),
				name: "Praia",
				order_index: 0,
				map_image_url: imageUrl(3),
				studio_furniture: [
					{ kind: "boat", point: { x: 0.5, y: 0.5 }, size: 0.1, angle: 15 },
				],
				...times(14),
			},
			{
				...scene,
				id: uid(131),
				folder_id: null,
				name: "Interior do farol",
				order_index: 1,
				map_image_url: null,
				...times(15),
			},
		],
		vtt_token_size_presets: [
			{
				campaign_id: CAMPAIGN_ID,
				tiny: 0.5,
				small: 1,
				medium: 1,
				large: 2,
				huge: 3,
				gargantuan: 4,
				colossal: 5,
			},
		],
		vtt_notes: [
			{
				id: uid(140),
				campaign_id: CAMPAIGN_ID,
				author_id: GM,
				title: "Preparação",
				body: "Acender a luz no turno 3.",
				...times(16),
			},
		],
		vtt_tokens: [
			{
				id: uid(150),
				scene_id: uid(130),
				character_id: uid(100),
				npc_id: null,
				placed_by: GM,
				controlled_by: [PLAYER],
				name: "Téo",
				avatar_url: imageUrl(1),
				layer: "token",
				x: 210,
				y: 280,
				size_cells: 1,
				rotation: 90,
				hp_current: 7,
				hp_max: 12,
				temp_hp: 0,
				elevation: 0,
				conditions: ["prone"],
				auras: [],
				vision_range: 6,
				is_locked: false,
				is_hidden: false,
				has_independent_sheet: false,
				miniature_style: "traveler",
				...times(17),
			},
			{
				id: uid(151),
				scene_id: uid(131),
				character_id: null,
				npc_id: null,
				placed_by: GM,
				controlled_by: [],
				name: "Lobo do sal",
				avatar_url: null,
				layer: "gm",
				x: 700,
				y: 700,
				size_cells: 2,
				rotation: 0,
				hp_current: 20,
				hp_max: 20,
				temp_hp: 0,
				elevation: 0,
				conditions: [],
				auras: [],
				vision_range: 0,
				is_locked: true,
				is_hidden: true,
				has_independent_sheet: true,
				miniature_style: "wolf",
				...times(18),
			},
		],
		vtt_token_sheets: [
			{
				token_id: uid(151),
				scene_id: uid(131),
				data: { characterName: "Lobo do sal", armorClass: 13 },
			},
		],
		vtt_walls: [
			{
				id: uid(160),
				scene_id: uid(130),
				x1: 0,
				y1: 0,
				x2: 700,
				y2: 0,
				kind: "wall",
				is_open: false,
			},
			{
				id: uid(161),
				scene_id: uid(130),
				x1: 700,
				y1: 0,
				x2: 840,
				y2: 0,
				kind: "door",
				is_open: true,
			},
		],
		vtt_light_zones: [
			{
				id: uid(170),
				scene_id: uid(131),
				shape: "circle",
				level: "dim",
				geometry: { x: 100, y: 100, radius: 300, source: "torch" },
				created_at: when(19),
			},
		],
		vtt_fog_states: [
			{
				scene_id: uid(130),
				revealed_paths: [
					{ type: "rect", x: 0, y: 0, width: 400, height: 400, mode: "reveal" },
				],
			},
		],
		vtt_scene_discoveries: [
			{
				id: uid(180),
				scene_id: uid(130),
				kind: "letter",
				x_ratio: 0.2,
				y_ratio: 0.3,
				radius_cells: 1.65,
				label: "Garrafa",
				hint: "Algo brilha na areia",
				skill: "Percepção",
				difficulty: 12,
				title: "Carta molhada",
				body: "Não acenda.",
				entity_links: [{ id: uid(604), entityKind: "npc", entityId: uid(30) }],
				reward_name: null,
				reward_quantity: 1,
				reward_item_id: null,
				trap_consequence: null,
				trap_damage: null,
				shared_letter: { title: "Carta molhada", body: "Não acenda." },
				created_at: when(20),
			},
			{
				id: uid(181),
				scene_id: uid(131),
				kind: "treasure",
				x_ratio: 0.8,
				y_ratio: 0.8,
				radius_cells: 1,
				label: "Baú",
				hint: "",
				skill: "Investigação",
				difficulty: 0,
				title: "Baú do faroleiro",
				body: "Está destrancado.",
				entity_links: [],
				reward_name: "Lança de sal",
				reward_quantity: 1,
				reward_item_id: uid(50),
				trap_consequence: null,
				trap_damage: null,
				shared_letter: null,
				created_at: when(21),
			},
		],
		vtt_scene_passages: [
			{
				id: uid(190),
				scene_id: uid(130),
				destination_scene_id: uid(131),
				label: "Porta do farol",
				x_ratio: 0.9,
				y_ratio: 0.1,
				player_visible: true,
			},
		],
	};
}

export const QUEST = {
	id: uid(200),
	createdAt: 1,
	worldId: WORLD_ID,
	publicationScope: "restricted" as const,
	campaignIds: [CAMPAIGN_ID],
	visibility: "master_secret" as const,
	title: "Apagar o farol",
	description: "Antes da maré cheia.",
	status: "active" as const,
	category: "main" as const,
};
export const LOOT = {
	id: uid(210),
	createdAt: 2,
	name: "Moedas úmidas",
	quantity: 30,
	campaignId: CAMPAIGN_ID,
};

/** Armazenamento de imagens em memória, com os mesmos endereços do app. */
export function imageStore() {
	const files = new Map<string, Blob>([
		[imageUrl(1), webp(1)],
		[imageUrl(2), webp(2)],
		[imageUrl(3), webp(3, 5000)],
	]);
	let next = 100;
	return {
		files,
		read: async (url: string) => {
			const blob = files.get(url);
			if (!blob) throw new Error("404");
			return blob;
		},
		upload: async (file: File) => {
			const url = imageUrl(next++);
			files.set(url, file.slice(0, file.size, file.type));
			return url;
		},
		remove: async (url: string) => {
			files.delete(url);
		},
	};
}

export function exportFrom(
	client: TestClient,
	images: ReturnType<typeof imageStore>,
	campaignId = CAMPAIGN_ID,
	extras: Partial<Parameters<typeof exportCampaign>[0]> = {},
) {
	return exportCampaign({
		client,
		campaignId,
		quests: campaignId === CAMPAIGN_ID ? [QUEST] : [],
		loot: campaignId === CAMPAIGN_ID ? [LOOT] : [],
		readImage: images.read,
		isOwnImage: (url) => url.startsWith(`${IMAGES}/`),
		...extras,
	});
}

export async function openPack(file: Blob): Promise<CampaignPack> {
	const reading = await readCampaignFile(file);
	if (!reading.ok) throw new Error(reading.issues.join(" "));
	return reading.pack;
}

/**
 * O conteúdo sem os ids: cada marca vira a posição do registro numa ordem que
 * só depende do conteúdo. Duas campanhas iguais dão o mesmo valor.
 */
export function comparable(content: CampaignContent) {
	const blind = (value: unknown) =>
		JSON.stringify(value).replace(MARK, (mark, kind) =>
			kind === "asset" ? mark : `{{${kind}}}`,
		);
	const names = new Map<string, string>();
	const sorted = (rows: readonly PortableRow[]) =>
		[...rows].sort((a, b) => (blind(a) < blind(b) ? -1 : 1));
	const tables: Partial<
		Record<PortableTable | "quests" | "loot", PortableRow[]>
	> = { quests: sorted(content.quests), loot: sorted(content.loot) };
	for (const { name } of PORTABLE_TABLES)
		if (content.tables[name]) tables[name] = sorted(content.tables[name]);
	for (const [name, rows] of Object.entries(tables))
		rows.forEach(({ id }, index) => {
			if (id) names.set(String(id), `${name}#${index}`);
		});
	let other = 0;
	return JSON.parse(
		JSON.stringify({
			campaign: content.campaign,
			world: content.world,
			tables,
		}).replace(MARK, (mark, kind) => {
			if (kind === "asset") return mark;
			const known = names.get(mark);
			if (known) return known;
			const label = kind === "x" ? `x#${other++}` : kind;
			names.set(mark, label);
			return label;
		}),
	);
}
