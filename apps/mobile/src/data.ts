import { useQuery, useQueryClient } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { useEffect, useMemo } from "react";
import { characterDefaults } from "@/lib/character-defaults";
import { canViewCharacter } from "@/lib/content-audience";
import type { Json } from "@/lib/database.types";
import {
	createDefaultSheetLayout,
	normalizeSheetLayout,
} from "@/lib/sheet-modules";
import type {
	Campaign,
	Character,
	Faction,
	Item,
	RpgSystem,
	Session,
	WorldNews,
} from "@/lib/store/types";
import {
	defaultWorldEntityFields,
	filterVisibleContent,
} from "@/lib/worldbuilding/visibility";
import {
	LIBRARY_MAX_BYTES,
	LIBRARY_PDF_MIME,
	LIBRARY_TITLE_MAX,
	validateLibraryTitle,
} from "../../../supabase/functions/_shared/library-guard";
import { db, safeUrl } from "./backend";
import { useCampaign } from "./campaign";
import {
	type Entity,
	type EntityTypes,
	entityTitle,
	type Kind,
	kinds,
	read,
	type WorldKind,
} from "./entities";
import { useUserId } from "./session";

const tables = {
	character: "characters",
	session: "sessions",
	npc: "npcs",
	item: "items",
	location: "locations",
	lore: "lores",
	faction: "factions",
	news: "world_news",
} as const;

type Row = Record<string, unknown>;
type DataKind = Exclude<Kind, "faction" | "news">;

const record = (value: unknown): Row =>
	typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Row)
		: {};
const time = (value: unknown) =>
	typeof value === "string" ? Date.parse(value) || 0 : 0;

/**
 * Nome de tabela e colunas variam por registro, e o tipo gerado exige uma
 * tabela literal. As linhas passam por `record` antes de virar entidade.
 */
function table(kind: Kind) {
	return db().from(tables[kind] as "npcs");
}

function fromRow(kind: DataKind, row: Row): Row {
	const entity: Row = {
		id: row.id,
		createdAt: time(row.created_at),
		updatedAt: time(row.updated_at),
		...record(row.data),
	};
	// Quem criou vem só da coluna: o campo dentro de `data` não é confiável.
	delete entity.createdBy;
	if (row.created_by) entity.createdBy = row.created_by;
	if (kind === "character" || kind === "session") return entity;
	const visibility =
		row.visibility ??
		(kind === "lore" && row.is_secret ? "master_secret" : "public");
	return {
		...entity,
		worldId: row.world_id,
		publicationScope: row.publication_scope ?? "restricted",
		visibility,
		campaignIds: Array.isArray(row.campaign_ids) ? row.campaign_ids : [],
	};
}

async function loadSessions(campaignId: string, staff: boolean) {
	const { data, error } = await table("session")
		.select("id,data,created_at,updated_at,created_by")
		.eq("campaign_id", campaignId);
	if (error) throw error;
	const sessions = (data as unknown as Row[]).map((row) =>
		fromRow("session", row),
	) as unknown as Session[];
	if (staff && sessions.length > 0) {
		const ids = sessions.map((s) => s.id);
		for (let from = 0; from < ids.length; from += 80) {
			const notes = await db()
				.from("session_dm_notes")
				.select("session_id,notes")
				.in("session_id", ids.slice(from, from + 80));
			// Servidor sem a tabela: a nota continua dentro da própria sessão.
			if (notes.error?.code === "42P01" || notes.error?.code === "PGRST205")
				break;
			if (notes.error) throw notes.error;
			for (const row of notes.data) {
				const session = sessions.find((s) => s.id === row.session_id);
				if (session) session.dmNotes = row.notes;
			}
		}
	}
	return sessions.sort(
		(a, b) => (b.number || 0) - (a.number || 0) || b.createdAt - a.createdAt,
	);
}

async function load(
	kind: Kind,
	campaign: Campaign,
	staff: boolean,
): Promise<unknown[]> {
	if (kind === "session") return loadSessions(campaign.id, staff);
	if (kind === "character") {
		const { data, error } = await table(kind)
			.select("id,data,created_at,updated_at,created_by")
			.eq("campaign_id", campaign.id)
			// Ordem fixa: se fosse pela última mudança, cada dano trocaria todos de lugar.
			.order("name");
		if (error) throw error;
		return (data as unknown as Row[]).map((row) => fromRow(kind, row));
	}
	if (kind === "faction") {
		const { data, error } = await db()
			.from("factions")
			.select("*")
			.eq("world_id", campaign.worldId)
			.order("name");
		if (error) throw error;
		return data.map(
			(row): Faction => ({
				id: row.id,
				worldId: row.world_id,
				name: row.name,
				leader: row.leader,
				seat: row.seat,
				goals: row.goals,
				alignment: row.alignment,
				influence: row.influence,
				description: row.description,
				imageUrl: row.image_url,
				createdAt: time(row.created_at),
				updatedAt: time(row.updated_at),
			}),
		);
	}
	if (kind === "news") {
		const { data, error } = await db()
			.from("world_news")
			.select("*")
			.eq("world_id", campaign.worldId)
			.order("created_at", { ascending: false });
		if (error) throw error;
		return data.map(
			(row): WorldNews => ({
				id: row.id,
				worldId: row.world_id,
				authorId: row.author_id ?? "",
				title: row.title,
				body: row.body,
				category: row.category,
				audience: row.audience as WorldNews["audience"],
				campaignIds: row.campaign_ids ?? [],
				visibility: row.visibility as WorldNews["visibility"],
				commentsLocked: row.comments_locked,
				createdAt: time(row.created_at),
				updatedAt: time(row.updated_at),
			}),
		);
	}
	const { data, error } = await table(kind)
		.select(
			`id,data,created_at,updated_at,created_by,world_id,publication_scope,visibility,campaign_ids${kind === "lore" ? ",is_secret" : ""}`,
		)
		.eq("world_id", campaign.worldId)
		.order("updated_at", { ascending: false });
	if (error) throw error;
	return (data as unknown as Row[]).map((row) => fromRow(kind, row));
}

const entitiesKey = (kind: Kind, campaign: Campaign | null) => [
	"entities",
	kind,
	campaign?.id ?? "",
	campaign?.myRole ?? "",
];

/** Registros da campanha ativa que esta pessoa pode ver, com as regras da web. */
export function useEntities<K extends Kind>(kind: K) {
	const { active, campaigns, isStaff } = useCampaign();
	const userId = useUserId();
	const query = useQuery({
		queryKey: entitiesKey(kind, active),
		enabled: active !== null,
		queryFn: () => load(kind, active as Campaign, isStaff),
	});
	const rows = query.data as EntityTypes[K][] | undefined;
	const items = useMemo<EntityTypes[K][]>(() => {
		if (!rows || !active) return [];
		if (kind === "character")
			return rows.filter((row) =>
				canViewCharacter(row as Character, { userId, role: active.myRole }),
			);
		if (kind === "session" || kind === "faction") return rows;
		return filterVisibleContent(
			rows as EntityTypes["npc"][],
			active,
			active.myRole,
			campaigns,
			userId,
		) as EntityTypes[K][];
	}, [active, campaigns, kind, rows, userId]);
	return { ...query, items };
}

export function useEntity<K extends Kind>(kind: K, id: string) {
	const query = useEntities(kind);
	return { ...query, entity: query.items.find((item) => item.id === id) };
}

/**
 * Baixa por trás o que ainda não foi aberto, para a campanha inteira estar no
 * aparelho quando faltar internet.
 */
export function useWholeCampaign() {
	const client = useQueryClient();
	const { active, isStaff } = useCampaign();
	useEffect(() => {
		if (!active) return;
		// Depois do Painel, para não disputar a conexão com ele.
		const timer = setTimeout(() => {
			for (const kind of ["character", ...Object.keys(kinds)] as Kind[])
				void client.prefetchQuery({
					queryKey: entitiesKey(kind, active),
					queryFn: () => load(kind, active, isStaff),
					staleTime: 10 * 60_000,
				});
		}, 2500);
		return () => clearTimeout(timer);
	}, [active, client, isStaff]);
}

export function useItemsById(): ReadonlyMap<string, Item> {
	const { items } = useEntities("item");
	return useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
}

const worldFields = (entity: Row) => ({
	world_id: entity.worldId,
	publication_scope: entity.publicationScope,
	visibility: entity.visibility,
	campaign_ids: entity.campaignIds,
});

/** Colunas de busca que acompanham o JSON de cada registro. */
function toRow(kind: Kind, entity: Row, campaign: Campaign): Row {
	if (kind === "faction")
		return {
			id: entity.id,
			world_id: campaign.worldId,
			name: read(entity, "name"),
			leader: read(entity, "leader"),
			seat: read(entity, "seat"),
			goals: read(entity, "goals"),
			alignment: read(entity, "alignment"),
			influence: read(entity, "influence"),
			description: read(entity, "description"),
			image_url: read(entity, "imageUrl"),
		};
	if (kind === "news")
		return {
			id: entity.id,
			world_id: campaign.worldId,
			title: read(entity, "title"),
			body: read(entity, "body"),
			category: read(entity, "category") || "rumor",
			audience: entity.audience ?? "restricted",
			campaign_ids: entity.campaignIds ?? [campaign.id],
			visibility: entity.visibility ?? "public",
			comments_locked: entity.commentsLocked === true,
		};
	const { createdBy: _createdBy, ...data } = entity;
	const base = { id: entity.id, campaign_id: campaign.id, data };
	const title = entityTitle(kind, entity);
	if (kind === "character")
		return { ...base, name: title, system: entity.system ?? "generic" };
	if (kind === "session")
		return {
			...base,
			title,
			session_number: Number(entity.number) || 1,
			session_date: read(entity, "date"),
		};
	const world = { ...base, ...worldFields(entity) };
	if (kind === "npc")
		return { ...world, name: title, importance: entity.importance };
	if (kind === "item")
		return {
			...world,
			name: title,
			item_type: read(entity, "type"),
			rarity: read(entity, "rarity") || "comum",
		};
	if (kind === "location")
		return {
			...world,
			name: title,
			location_type: read(entity, "type"),
			region: read(entity, "region"),
		};
	return {
		...world,
		title,
		category: read(entity, "category"),
		importance: entity.importance,
		is_secret: entity.visibility === "master_secret",
	};
}

export const FREE_LIMIT = 20;

/** Registros de todas as campanhas de quem paga o plano. */
export async function countRecords(ownerId: string): Promise<number> {
	const owned = await db()
		.from("campaigns")
		.select("id")
		.eq("owner_id", ownerId);
	const ids = owned.data?.map((row) => row.id) ?? [];
	if (ids.length === 0) return 0;
	const counts = await Promise.all(
		(["character", "npc", "session", "item", "location", "lore"] as const).map(
			(kind) =>
				table(kind)
					.select("id", { count: "exact", head: true })
					.in("campaign_id", ids),
		),
	);
	return counts.reduce((sum, { count }) => sum + (count ?? 0), 0);
}

/** Mesma regra da web: no plano grátis, 20 registros somando as campanhas do mestre. */
async function assertCanCreate(campaign: Campaign) {
	const plan = await db()
		.from("user_plans")
		.select("plan")
		.eq("user_id", campaign.ownerId)
		.maybeSingle();
	if (plan.data?.plan === "pro") return;
	if ((await countRecords(campaign.ownerId)) >= FREE_LIMIT)
		throw new Error(
			`A campanha chegou ao limite de ${FREE_LIMIT} registros do plano grátis.`,
		);
}

/** A linha do tempo é um complemento: a falha dela não desfaz o que foi salvo. */
async function logActivity(
	action: "create" | "update" | "delete",
	kind: Kind,
	entity: Row,
	campaign: Campaign,
) {
	if (kind === "faction" || kind === "news") return;
	await db()
		.from("activity_log")
		.insert({
			action,
			campaign_id: campaign.id,
			entity_kind: kind,
			entity_id: String(entity.id),
			entity_name: entityTitle(kind, entity),
		});
}

const blocked = () =>
	new Error(
		"Sua conta não pode alterar este registro, ou ele foi removido da campanha.",
	);

function newEntity(
	kind: Kind,
	values: Row,
	campaign: Campaign,
	userId: string,
): Row {
	const base = { id: crypto.randomUUID(), createdAt: Date.now() };
	if (kind === "character")
		return {
			...characterDefaults,
			...values,
			sheetLayout: createDefaultSheetLayout(
				(values.system ?? campaign.system ?? "dnd5e") as RpgSystem,
			),
			...base,
		};
	const blanks = Object.fromEntries(
		kinds[kind].steps.flatMap((step) =>
			step.fields.map((field) => [field.key, ""]),
		),
	);
	const entity = { ...blanks, ...kinds[kind].defaults, ...values, ...base };
	if (kind === "session") return entity;
	const scope = defaultWorldEntityFields(campaign.worldId, campaign.id);
	if (kind === "news")
		return { ...entity, ...scope, audience: "restricted", authorId: userId };
	return { ...scope, ...entity };
}

/**
 * Junta só o que mudou à versão atual do banco. Assim um celular com a cópia
 * antiga não apaga o que outra pessoa acabou de salvar.
 */
async function patchEntity(
	kind: Kind,
	current: Row,
	patch: Row,
	campaign: Campaign,
): Promise<Row> {
	if (kind === "character" && campaign.myRole === "viewer") {
		const { data, error } = await db().rpc("patch_own_character_sheet", {
			p_character_id: String(current.id),
			p_campaign_id: campaign.id,
			p_changes: patch as Json,
			p_removed_keys: Object.keys(patch).filter(
				(key) => patch[key] === undefined,
			),
		});
		if (error) throw error;
		return { ...current, ...record(data) };
	}
	let latest = current;
	if (kind !== "faction" && kind !== "news") {
		const { data, error } = await table(kind)
			.select("data")
			.eq("id", String(current.id))
			.maybeSingle();
		if (error) throw error;
		if (!data) throw blocked();
		latest = { ...current, ...record(data.data) };
	}
	const { dmNotes: _dmNotes, ...withoutNotes } = latest;
	const merged: Row = {
		...(kind === "session" ? withoutNotes : latest),
		...patch,
		updatedAt: Date.now(),
	};
	// O banco separa as notas do mestre e precisa saber que o texto é intencional.
	if (kind === "session" && "dmNotes" in patch) merged.dmNotesChanged = true;
	const {
		id: _id,
		campaign_id: _campaign,
		...row
	} = toRow(kind, merged, campaign);
	const { data, error } = await table(kind)
		.update(row as never)
		.eq("id", String(current.id))
		.select("id");
	if (error) throw error;
	if (!data?.length) throw blocked();
	return merged;
}

export function useSaveEntity() {
	const client = useQueryClient();
	const { active } = useCampaign();
	const userId = useUserId();

	function put(kind: Kind, campaign: Campaign, next: Row) {
		client.setQueryData<Row[]>(entitiesKey(kind, campaign), (rows) =>
			rows?.some((row) => row.id === next.id)
				? rows.map((row) => (row.id === next.id ? { ...row, ...next } : row))
				: [next, ...(rows ?? [])],
		);
	}

	const campaign = () => {
		if (!active) throw new Error("Escolha uma campanha primeiro.");
		return active;
	};

	return {
		async create(kind: Kind, values: Row): Promise<string> {
			const target = campaign();
			if (kind !== "faction" && kind !== "news") await assertCanCreate(target);
			const entity = newEntity(kind, values, target, userId);
			const row = toRow(kind, entity, target);
			if (kind === "news") row.author_id = userId;
			const { error } = await table(kind).insert(row as never);
			if (error) throw error;
			put(kind, target, { ...entity, createdBy: userId });
			void logActivity("create", kind, entity, target);
			void client.invalidateQueries({ queryKey: ["entities", kind] });
			return String(entity.id);
		},

		/** Cópia completa em outra campanha, sem os laços que só existem nesta. */
		async copyTo(character: Character, target: Campaign) {
			await assertCanCreate(target);
			const now = Date.now();
			const copy: Row = {
				...character,
				id: crypto.randomUUID(),
				createdAt: now,
				updatedAt: now,
				sheetLayout: normalizeSheetLayout(character),
				familyRelations: [],
				entityLinks: [],
			};
			const { error } = await table("character").insert(
				toRow("character", copy, target) as never,
			);
			if (error) throw error;
			void logActivity("create", "character", copy, target);
			void client.invalidateQueries({ queryKey: ["entities", "character"] });
		},

		async update(kind: Kind, current: object, patch: Row, quiet = false) {
			const target = campaign();
			const before = current as Row;
			// A tela muda na hora e volta atrás se o servidor recusar.
			put(kind, target, { ...before, ...patch });
			try {
				const saved = await patchEntity(kind, before, patch, target);
				put(kind, target, { ...saved, ...patch });
				if (!quiet) void logActivity("update", kind, saved, target);
			} catch (error) {
				const previous = Object.fromEntries(
					Object.keys(patch).map((key) => [key, before[key]]),
				);
				put(kind, target, { id: before.id, ...previous });
				void client.invalidateQueries({ queryKey: ["entities", kind] });
				throw error;
			}
		},

		async remove(kind: Kind, entity: { id: string }) {
			const target = campaign();
			const { data, error } = await table(kind)
				.delete()
				.eq("id", entity.id)
				.select("id");
			if (error) throw error;
			if (!data?.length) throw blocked();
			client.setQueryData<Row[]>(entitiesKey(kind, target), (rows) =>
				rows?.filter((row) => row.id !== entity.id),
			);
			void logActivity("delete", kind, entity as unknown as Row, target);
		},
	};
}

/** Quem pode editar: mestre, co-mestre ou quem criou (ficha e item). */
export function useCanEdit(
	kind: Kind,
	entity?: { createdBy?: string } | object,
): boolean {
	const { isStaff, isWorldStaff } = useCampaign();
	const userId = useUserId();
	if (kind === "session") return isStaff;
	const own =
		Boolean(userId) &&
		(entity as { createdBy?: string } | undefined)?.createdBy === userId;
	if (kind === "character") return isStaff || own;
	if (kind === "item") return isWorldStaff || own;
	return isWorldStaff;
}

/** Todo mundo da mesa cria ficha e item; o resto é de quem mestra. */
export function useCanCreate(kind: Kind): boolean {
	const { active, isStaff, isWorldStaff } = useCampaign();
	if (!active) return false;
	if (kind === "item") return true;
	return kind === "session" || kind === "character" ? isStaff : isWorldStaff;
}

/** Ficha e sessão só o dono da campanha apaga; o resto, quem edita. */
export function useCanDelete(kind: Kind, entity?: object): boolean {
	const { active } = useCampaign();
	const canEdit = useCanEdit(kind, entity);
	return kind === "session" || kind === "character"
		? active?.myRole === "owner"
		: canEdit;
}

/** Quantos registros há em cada tipo e os nomes dos mais novos. */
export function useWorldOverview(): Record<
	WorldKind,
	{ count: number | null; latest: string[] }
> {
	const npc = useEntities("npc");
	const item = useEntities("item");
	const location = useEntities("location");
	const lore = useEntities("lore");
	const faction = useEntities("faction");
	const news = useEntities("news");
	const overview = (
		kind: WorldKind,
		query: { data: unknown; items: Entity[] },
	) => ({
		count: query.data ? query.items.length : null,
		latest: [...query.items]
			.sort((a, b) => b.createdAt - a.createdAt)
			.slice(0, 2)
			.map((entity) => entityTitle(kind, entity)),
	});
	return {
		npc: overview("npc", npc),
		item: overview("item", item),
		location: overview("location", location),
		lore: overview("lore", lore),
		faction: overview("faction", faction),
		news: overview("news", news),
	};
}

// ── PV ───────────────────────────────────────────────────────────────

/** PV pela função do banco, que trava a linha: a mesa mexe neles ao mesmo tempo. */
export function useSaveHp() {
	const { active } = useCampaign();
	const client = useQueryClient();
	const save = useSaveEntity();
	return async (
		character: Character,
		next: { current: number; temp: number },
	) => {
		const tempChanged = next.temp !== (character.tempHealth || 0);
		// A função do banco limita ao máximo salvo, que não conta talentos como Robusto.
		const aboveSaved =
			character.healthMax > 0 && next.current > character.healthMax;
		if (character.system === "ordem" || aboveSaved || !active) {
			await save.update(
				"character",
				character,
				{ health: next.current, tempHealth: next.temp },
				true,
			);
			return;
		}
		const key = entitiesKey("character", active);
		const put = (patch: Partial<Character>) =>
			client.setQueryData<Character[]>(key, (rows) =>
				rows?.map((row) =>
					row.id === character.id ? { ...row, ...patch } : row,
				),
			);
		put({ health: next.current });
		if (next.current !== character.health) {
			const { error } = await db().rpc("set_character_hp", {
				p_character_id: character.id,
				p_current: next.current,
			});
			if (error) {
				put({ health: character.health });
				throw error;
			}
		}
		if (tempChanged)
			await save.update(
				"character",
				character,
				{ tempHealth: next.temp },
				true,
			);
	};
}

// ── Biblioteca ───────────────────────────────────────────────────────

export interface LibraryFile {
	id: string;
	title: string;
	sizeBytes: number;
	cover: string | null;
}

async function callLibrary<T>(body: Record<string, unknown>): Promise<T> {
	const { data, error } = await db().functions.invoke("library-r2", { body });
	if (error) throw new Error("Não foi possível falar com a Biblioteca.");
	return data as T;
}

/** A Biblioteca é liberada por campanha: erro ou ausência contam como fechada. */
export function useLibraryEnabled(): boolean {
	const { active } = useCampaign();
	return (
		useQuery({
			queryKey: ["library-pilot", active?.id],
			enabled: active !== null,
			queryFn: async () => {
				const { data } = await db()
					.from("campaign_library_pilot_campaigns")
					.select("campaign_id")
					.eq("campaign_id", active?.id ?? "")
					.maybeSingle();
				return data !== null;
			},
		}).data === true
	);
}

export function useLibrary() {
	const { active } = useCampaign();
	const enabled = useLibraryEnabled();
	return useQuery({
		queryKey: ["library", active?.id],
		enabled,
		// As capas usam links assinados de poucos minutos.
		staleTime: 4 * 60_000,
		queryFn: async (): Promise<LibraryFile[]> => {
			const campaignId = active?.id ?? "";
			const { data, error } = await db()
				.from("campaign_library_files")
				.select("*")
				.eq("campaign_id", campaignId)
				.eq("status", "ready")
				.order("title");
			if (error) throw error;
			const ready = data.filter((row) => (row as Row).thumb_status === "ready");
			const covers: Record<string, string> = {};
			for (let from = 0; from < ready.length; from += 60) {
				try {
					const batch = await callLibrary<{ urls?: Record<string, string> }>({
						action: "request-thumb-reads",
						campaignId,
						fileIds: ready.slice(from, from + 60).map((row) => row.id),
					});
					Object.assign(covers, batch.urls);
				} catch {
					// Sem capa, a lista mostra o ícone do PDF.
				}
			}
			return data.map((row) => ({
				id: row.id,
				title: row.title,
				sizeBytes: Number(row.size_bytes),
				cover: covers[row.id] ?? null,
			}));
		},
	});
}

export function useEditLibrary() {
	const client = useQueryClient();
	const { active } = useCampaign();
	const refresh = () => client.invalidateQueries({ queryKey: ["library"] });
	return {
		/** Pede um endereço, manda o PDF direto para ele e confirma. */
		async add(
			uri: string,
			fileName: string,
			onProgress: (percent: number) => void,
		) {
			const file = new File(uri);
			const size = file.size ?? 0;
			if (size <= 0) throw new Error("O arquivo está vazio.");
			if (size > LIBRARY_MAX_BYTES) throw new Error("O PDF passa de 200 MB.");
			const ticket = await callLibrary<{
				fileId: string;
				uploadUrl: string;
				headers?: Record<string, string>;
			}>({
				action: "request-upload",
				campaignId: active?.id ?? "",
				title: titleFromFile(fileName),
				size,
				contentType: LIBRARY_PDF_MIME,
			});
			const sent = await file.upload(ticket.uploadUrl, {
				httpMethod: "PUT",
				headers: ticket.headers,
				onProgress: ({ bytesSent }) =>
					onProgress(Math.min(100, Math.floor((bytesSent / size) * 100))),
			});
			if (sent.status < 200 || sent.status > 299)
				throw new Error("O envio não terminou. Tente de novo.");
			await callLibrary({ action: "confirm-upload", fileId: ticket.fileId });
			await refresh();
		},
		async rename(fileId: string, title: string) {
			const checked = validateLibraryTitle(title);
			if (!checked.ok)
				throw new Error(
					`O nome precisa ter entre 1 e ${LIBRARY_TITLE_MAX} caracteres.`,
				);
			await callLibrary({ action: "rename", fileId, title: checked.title });
			await refresh();
		},
		async remove(fileId: string) {
			await callLibrary({ action: "delete", fileId });
			await refresh();
		},
	};
}

const titleFromFile = (name: string) =>
	Array.from(
		name
			.replace(/\.pdf$/i, "")
			.normalize("NFC")
			.trim(),
	)
		.slice(0, LIBRARY_TITLE_MAX)
		.join("") || "PDF sem nome";

export async function libraryFileUrl(fileId: string): Promise<string> {
	const { url } = await callLibrary<{ url: string }>({
		action: "request-read",
		fileId,
	});
	if (!safeUrl(url)) throw new Error("Link do PDF inválido.");
	return url;
}

// ── Convites e membros ───────────────────────────────────────────────

export function useInvites() {
	const userId = useUserId();
	return useQuery({
		queryKey: ["invites", userId],
		enabled: Boolean(userId),
		queryFn: async () => {
			const email = (await db().auth.getSession()).data.session?.user.email;
			if (!email) return [];
			const { data, error } = await db()
				.from("invites")
				.select("id,campaign_id,role,campaign:campaigns(name)")
				.ilike("email", email.trim().replace(/[\\%_]/g, "\\$&"))
				.eq("status", "pending");
			if (error) throw error;
			return data.map((row) => ({
				id: row.id,
				campaignId: row.campaign_id,
				role: row.role,
				name: row.campaign?.name ?? "Mesa de RPG",
			}));
		},
	});
}

export async function answerInvite(id: string, accept: boolean) {
	const { error } = await db()
		.from("invites")
		.update({ status: accept ? "accepted" : "declined" })
		.eq("id", id);
	if (error) throw error;
}

export function useMembers() {
	const { active } = useCampaign();
	return useQuery({
		queryKey: ["members", active?.id],
		enabled: active !== null,
		queryFn: async () => {
			const { data, error } = await db().rpc("get_campaign_members", {
				p_campaign_id: active?.id ?? "",
			});
			if (error) throw error;
			return data;
		},
	});
}
