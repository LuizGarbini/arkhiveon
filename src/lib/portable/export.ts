import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { sniffImageType } from "@/lib/images/encoded-image";
import type { PartyLootItem, Quest } from "@/lib/store/types";
import {
	CAMPAIGN,
	CAMPAIGN_EXTENSION,
	CAMPAIGN_FORMAT,
	CAMPAIGN_FORMAT_VERSION,
	type CampaignContent,
	type CampaignManifest,
	CONTENT_PATH,
	contentCounts,
	contentSchema,
	IMAGE_EXTENSIONS,
	isPackImage,
	isWebAddress,
	loadsImage,
	MANIFEST_PATH,
	MARK,
	MAX_CONTENT_BYTES,
	MAX_IMAGE_BYTES,
	MAX_IMAGES,
	mapJson,
	type Omitted,
	type PackAsset,
	PORTABLE_TABLES,
	type PortableRow,
	type PortableTable,
	portableColumns,
	rowSchema,
	sha256Hex,
	WORLD,
} from "./format";
import { marksIn, pruneLinks } from "./links";
import { blobBytes, PackError, writeZip } from "./zip";

type Client = SupabaseClient<Database>;

export type ExportProgress = {
	stage: "data" | "images" | "file";
	done: number;
	total: number;
};

export type CampaignExport = {
	file: Blob;
	name: string;
	manifest: CampaignManifest;
};

const PAGE = 1000;
const FOLDERS = "vtt_scene_folders";
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const ADDRESS = /https?:\/\/[^\s"'<>)\]}]+/gi;
const SIGNED = /[?&](x-amz-[\w-]+|signature|sig|token|expires|key-pair-id)=/i;

/** Dados de conta. Saem de qualquer profundidade, em qualquer registro. */
const PRIVATE_KEYS = new Set([
	"createdBy",
	"created_by",
	"userId",
	"user_id",
	"ownerId",
	"owner_id",
	"ownerUserId",
	"owner_user_id",
	"authorId",
	"author_id",
	"uploadedBy",
	"placedBy",
	"placed_by",
	"controlledBy",
	"controlled_by",
	"sharedWith",
	// A conversa da mesa não vai no arquivo.
	"feedSessionId",
	"visibleUserIds",
	"visible_user_ids",
	"actorName",
	"actorEmail",
	"email",
	"playerEmail",
	"storageKey",
	"storage_key",
	"shared_at",
]);

/** Valores de colunas que um banco mais antigo ainda não tem. */
const LATE_COLUMNS: Record<string, unknown> = {
	is_open: false,
	grid_offset_x: 0,
	grid_offset_y: 0,
	map_scale: 1,
	light_level: "bright",
	fog_exploration: true,
	has_independent_sheet: false,
	kind: "letter",
	entity_links: [],
	reward_quantity: 1,
	player_visible: false,
	visible_to_co_gms: true,
	visible_to_players: false,
};

const ALWAYS_OMITTED: readonly Omitted[] = [
	{
		what: "Jogadores, convites e permissões",
		reason:
			"São contas de outras pessoas. Os personagens vão junto e ficam na conta de quem importar.",
	},
	{
		what: "Conversa, sussurros e rolagens da mesa",
		reason: "Pertencem a quem escreveu e à sessão em que aconteceram.",
	},
	{
		what: "Partida em andamento",
		reason:
			"Combate, histórico de movimento, cena aberta, áreas já exploradas e pistas já encontradas são estado da sessão. As cenas chegam fechadas.",
	},
	{
		what: "Notas particulares de jogadores e de co-mestres",
		reason: "Só o autor pode ler. As suas notas da mesa vão junto.",
	},
	{
		what: "Histórico de atividade e comentários do mural",
		reason: "Registram quem fez o quê, com a conta de cada pessoa.",
	},
];

export function isMissingRelation(error: unknown) {
	const code = (error as { code?: unknown } | null)?.code;
	return code === "42P01" || code === "PGRST205" || code === "PGRST202";
}

function abortIfNeeded(signal?: AbortSignal) {
	if (signal?.aborted) throw new DOMException("Cancelado.", "AbortError");
}

const ORDER: Partial<Record<PortableTable | "session_dm_notes", string>> = {
	session_dm_notes: "session_id",
	faction_reputations: "faction_id",
	vtt_fog_states: "scene_id",
	vtt_token_sheets: "token_id",
	vtt_token_size_presets: "campaign_id",
};

/** Lê tudo, página por página: o servidor corta cada resposta em mil linhas. */
async function readRows(
	client: Client,
	table:
		| PortableTable
		| "session_dm_notes"
		| "campaign_quests"
		| "campaign_loot",
	column: "world_id" | "campaign_id" | "scene_id" | "session_id",
	values: readonly string[],
	signal?: AbortSignal,
) {
	const read = async (some: readonly string[]) => {
		const rows: PortableRow[] = [];
		for (let from = 0; ; from += PAGE) {
			abortIfNeeded(signal);
			// A lista de tabelas é fixa; o tipo gerado não aceita nome variável.
			const { data, error } = await client
				.from(table as "npcs")
				.select("*")
				.in(column as "world_id", some)
				.order((ORDER[table as PortableTable] ?? "id") as "id")
				.range(from, from + PAGE - 1);
			if (error) throw error;
			rows.push(...(data as unknown as PortableRow[]));
			if (data.length < PAGE) return rows;
		}
	};
	// O banco confere a permissão linha a linha, em toda página: com poucas cenas
	// por vez, exportar 24 mil paredes caiu de 37 s para 8 s.
	const rows: PortableRow[] = [];
	for (let first = 0; first < values.length; first += 12) {
		const groups = [0, 3, 6, 9]
			.map((from) => values.slice(first + from, first + from + 3))
			.filter((group) => group.length);
		for (const part of await Promise.all(groups.map(read))) rows.push(...part);
	}
	return rows;
}

function stripPrivate(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(stripPrivate);
	if (!value || typeof value !== "object") return value;
	const next: Record<string, unknown> = {};
	for (const [key, item] of Object.entries(value)) {
		if (PRIVATE_KEYS.has(key)) continue;
		// Sem as pessoas marcadas, a escolha mais fechada é só a equipe.
		next[key] =
			key === "share" && item === "chosen" ? "staff" : stripPrivate(item);
	}
	return next;
}

const asArray = (value: unknown) => (Array.isArray(value) ? value : []);

function belongs(row: PortableRow, campaignId: string) {
	return (
		row.campaign_id === campaignId ||
		(row.publication_scope ?? row.audience) === "global" ||
		asArray(row.campaign_ids).includes(campaignId)
	);
}

export type ImageReader = (url: string) => Promise<Blob>;

async function collectImages(
	urls: readonly string[],
	read: ImageReader,
	onProgress: (done: number) => void,
	signal?: AbortSignal,
) {
	const marks = new Map<string, string>();
	const assets = new Map<string, PackAsset & { blob: Blob }>();
	const failed: { url: string; reason: string }[] = [];
	let next = 0;
	let done = 0;
	const work = async () => {
		while (next < urls.length) {
			abortIfNeeded(signal);
			const url = urls[next++];
			try {
				const blob = await read(url).catch(() => {
					abortIfNeeded(signal);
					return read(url);
				});
				const bytes = await blobBytes(blob);
				const type = sniffImageType(bytes);
				if (!type)
					throw new PackError("O arquivo guardado não é uma imagem aceita.");
				if (bytes.length > MAX_IMAGE_BYTES)
					throw new PackError("A imagem passa de 5 MB.");
				const sha256 = await sha256Hex(bytes);
				marks.set(url, `{{asset:${sha256}}}`);
				assets.set(sha256, {
					path: `imagens/${sha256}.${IMAGE_EXTENSIONS[type]}`,
					sha256,
					type,
					bytes: bytes.length,
					blob: blob.type === type ? blob : new Blob([bytes], { type }),
				});
			} catch (error) {
				abortIfNeeded(signal);
				failed.push({
					url,
					reason:
						error instanceof PackError
							? error.message
							: "Não foi possível baixar o arquivo agora.",
				});
			}
			onProgress(++done);
		}
	};
	await Promise.all(Array.from({ length: 4 }, work));
	return { marks, assets, failed };
}

const fileName = (title: string, date: string) =>
	`${
		title
			.normalize("NFD")
			.replace(/[̀-ͯ]/g, "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-|-$/g, "")
			.slice(0, 60) || "campanha"
	}-${date.slice(0, 10)}${CAMPAIGN_EXTENSION}`;

export async function exportCampaign({
	client,
	campaignId,
	quests,
	loot,
	readImage,
	isOwnImage,
	onProgress = () => {},
	signal,
	now = new Date(),
}: {
	client: Client;
	campaignId: string;
	quests: readonly Quest[];
	loot: readonly PartyLootItem[];
	readImage: ImageReader;
	/** O endereço é do armazenamento do Arkhiveon? */
	isOwnImage: (url: string) => boolean;
	onProgress?: (progress: ExportProgress) => void;
	signal?: AbortSignal;
	now?: Date;
}): Promise<CampaignExport> {
	const omitted: Omitted[] = [...ALWAYS_OMITTED];
	const [{ data: auth }, campaignResult] = await Promise.all([
		client.auth.getUser(),
		client
			.from("campaigns")
			.select("name,description,system,world_id,owner_id")
			.eq("id", campaignId)
			.maybeSingle(),
	]);
	if (campaignResult.error) throw campaignResult.error;
	const campaign = campaignResult.data;
	if (!auth.user || !campaign || campaign.owner_id !== auth.user.id)
		throw new PackError("Só o mestre da campanha pode exportar tudo.");

	const [world, members, library, imported] = await Promise.all([
		client
			.from("worlds")
			.select("name")
			.eq("id", campaign.world_id)
			.maybeSingle(),
		client.rpc("get_campaign_members", { p_campaign_id: campaignId }),
		client
			.from("campaign_library_files")
			.select("id", { count: "exact", head: true })
			.eq("campaign_id", campaignId),
		client
			.from("campaign_imports")
			.select("extras")
			.eq("campaign_id", campaignId)
			.maybeSingle(),
	]);
	if (world.error) throw world.error;
	// Sem a lista de contas não há como garantir que nenhuma sai no arquivo.
	if (members.error) throw members.error;
	if (library.count)
		omitted.push({
			what: "PDFs da biblioteca",
			count: library.count,
			reason:
				"Cada um pode ter até 200 MB e direitos próprios. Baixe pela biblioteca e envie de novo.",
		});

	const raw = new Map<PortableTable, PortableRow[]>();
	for (const [index, { name, scope, optional, label }] of [
		...PORTABLE_TABLES,
	].entries()) {
		onProgress({ stage: "data", done: index, total: PORTABLE_TABLES.length });
		const scenes = raw.get("vtt_scenes") ?? [];
		try {
			const rows =
				scope === "scene"
					? await readRows(
							client,
							name,
							"scene_id",
							scenes.map(({ id }) => String(id)),
							signal,
						)
					: await readRows(
							client,
							name,
							scope === "campaign" ? "campaign_id" : "world_id",
							[scope === "campaign" ? campaignId : campaign.world_id],
							signal,
						);
			raw.set(
				name,
				scope === "both" || name === "world_news"
					? rows.filter((row) => belongs(row, campaignId))
					: rows,
			);
		} catch (error) {
			if (!optional || !isMissingRelation(error)) throw error;
			omitted.push({
				what: label[1],
				reason: "Este servidor ainda não guarda esta parte.",
			});
		}
	}

	// As notas do mestre moram fora da sessão; no arquivo elas voltam para dentro.
	const sessionRows = raw.get("sessions") ?? [];
	try {
		const notes = new Map(
			(
				await readRows(
					client,
					"session_dm_notes",
					"session_id",
					sessionRows.map(({ id }) => String(id)),
					signal,
				)
			).map((row) => [row.session_id, row.notes]),
		);
		raw.set(
			"sessions",
			sessionRows.map((row) =>
				notes.has(row.id)
					? {
							...row,
							data: {
								...(row.data as Record<string, unknown>),
								dmNotes: notes.get(row.id),
							},
						}
					: row,
			),
		);
	} catch (error) {
		// Sem a tabela, as notas ainda estão em `data` e já entraram.
		if (!isMissingRelation(error)) throw error;
	}

	// Servidor sem as tabelas: missões e espólios vivem neste aparelho ou na
	// importação anterior.
	const extras = (imported.data?.extras ?? {}) as Partial<
		Record<"quests" | "loot", PortableRow[]>
	>;
	const readGroup = async (
		name: "campaign_quests" | "campaign_loot",
		live: readonly object[],
		stored: unknown,
	): Promise<PortableRow[]> => {
		try {
			const rows = await readRows(
				client,
				name,
				"campaign_id",
				[campaignId],
				signal,
			);
			return rows.map(({ id, data }) => ({ ...(data as PortableRow), id }));
		} catch (error) {
			if (!isMissingRelation(error)) throw error;
		}
		const rows = live as readonly PortableRow[];
		const ids = new Set(rows.map(({ id }) => id));
		return [
			...rows,
			...(asArray(stored) as PortableRow[]).filter(({ id }) => !ids.has(id)),
		];
	};
	const [questRows, lootRows] = await Promise.all([
		readGroup(
			"campaign_quests",
			quests.filter(({ campaignIds }) => campaignIds.includes(campaignId)),
			extras.quests,
		),
		readGroup("campaign_loot", loot, extras.loot),
	]);

	// Marcas: id do banco → marca local estável, sem caminho de volta.
	const everything = JSON.stringify([[...raw.values()], questRows, lootRows]);
	const marks = new Map<string, string>();
	// A pasta de uma aventura nasce com o id da primeira cena: no mesmo id, a
	// coluna diz de qual dos dois registros se trata.
	const folderMarks = new Map<string, string>();
	const accounts = new Set<string>([auth.user.id, campaign.owner_id]);
	const emails = new Set<string>();
	if (auth.user.email) emails.add(auth.user.email.toLowerCase());
	for (const { user_id, email } of members.data) {
		accounts.add(user_id);
		if (email) emails.add(email.toLowerCase());
	}
	for (const rows of raw.values())
		for (const row of rows)
			for (const value of [
				row.user_id,
				row.created_by,
				row.author_id,
				row.placed_by,
				...asArray(row.controlled_by),
				...asArray(row.visible_user_ids),
			])
				if (typeof value === "string") accounts.add(value.toLowerCase());
	const kinds = new Map(
		[...new Set(everything.match(UUID))].map((id) => [id.toLowerCase(), "x"]),
	);
	for (const [kind, rows] of [
		...raw,
		["quests", questRows] as const,
		["loot", lootRows] as const,
	])
		for (const { id } of rows)
			if (typeof id === "string") kinds.set(id.toLowerCase(), kind);
	const folderIds = new Set(
		(raw.get(FOLDERS) ?? []).map(({ id }) => String(id).toLowerCase()),
	);
	await Promise.all(
		[...kinds].map(async ([id, kind]) => {
			const hash = (await sha256Hex(`${campaignId}:${id}`)).slice(0, 16);
			marks.set(id, `{{${kind}:${hash}}}`);
			if (folderIds.has(id)) folderMarks.set(id, `{{${FOLDERS}:${hash}}}`);
		}),
	);
	marks.set(campaignId.toLowerCase(), CAMPAIGN);
	marks.set(campaign.world_id.toLowerCase(), WORLD);

	// Imagens
	const urls = new Set<string>();
	let external = 0;
	const find = (value: string) => {
		const url = value.trim();
		if (url.startsWith("data:image/") || (isWebAddress(url) && isOwnImage(url)))
			urls.add(url);
		return value;
	};
	for (const rows of [...raw.values(), questRows, lootRows])
		for (const row of rows) mapJson(stripPrivate(row), find);
	if (urls.size > MAX_IMAGES)
		throw new PackError(
			`A campanha usa ${urls.size} imagens e o arquivo aceita ${MAX_IMAGES}.`,
		);
	const addresses = [...urls];
	onProgress({ stage: "images", done: 0, total: addresses.length });
	const images = await collectImages(
		addresses,
		readImage,
		(done) => onProgress({ stage: "images", done, total: addresses.length }),
		signal,
	);
	for (const reason of new Set(images.failed.map((item) => item.reason))) {
		omitted.push({
			what: "Imagens que não entraram",
			lost: true,
			count: images.failed.filter((item) => item.reason === reason).length,
			reason,
		});
	}

	onProgress({ stage: "file", done: 0, total: 1 });
	let contacts = 0;
	const encode = (value: string, path: readonly string[]): unknown => {
		const whole = value.trim();
		const key = path.at(-1);
		if (accounts.has(whole.toLowerCase())) return undefined;
		if (key === "campaignIds" || key === "campaign_ids")
			return whole.toLowerCase() === campaignId.toLowerCase()
				? CAMPAIGN
				: undefined;
		if (urls.has(whole)) return images.marks.get(whole) ?? "";
		if (loadsImage(path) && isWebAddress(whole)) {
			external++;
			return "";
		}
		// Texto do usuário que imita uma marca vira texto comum.
		let next = value.replace(MARK, (found) => found.replace("{{", "{ {"));
		next = next.replace(ADDRESS, (url) =>
			isOwnImage(url) || SIGNED.test(url) ? "[endereço removido]" : url,
		);
		next = next.replace(EMAIL, () => {
			contacts++;
			return "[e-mail removido]";
		});
		for (const email of emails)
			if (next.toLowerCase().includes(email)) next = "[e-mail removido]";
		return (
			marks.get(next.toLowerCase()) ??
			next.replace(UUID, (id) =>
				accounts.has(id.toLowerCase())
					? "[conta removida]"
					: (marks.get(id.toLowerCase()) ?? ""),
			)
		);
	};
	const encodeRow = (row: PortableRow) =>
		mapJson(stripPrivate(row), encode) as PortableRow;

	const tables: CampaignContent["tables"] = {};
	const known = new Set<string>([CAMPAIGN, WORLD]);
	const scenesPerTable = new Map<string, number>();
	for (const { name, label, max, perScene } of PORTABLE_TABLES) {
		const columns = portableColumns(name);
		let refused = 0;
		const rows: PortableRow[] = [];
		for (const source of raw.get(name) ?? []) {
			const row = encodeRow(
				Object.fromEntries(
					columns.map((column) => [
						column,
						source[column] ?? LATE_COLUMNS[column] ?? null,
					]),
				),
			);
			// Um endereço de imagem antigo ou estranho não derruba o registro.
			for (const column of ["image_url", "map_image_url", "avatar_url"]) {
				const value = row[column];
				if (typeof value === "string" && !isPackImage(value))
					row[column] = column === "image_url" ? "" : null;
			}
			const folder = folderMarks.get(
				String(name === FOLDERS ? source.id : source.folder_id).toLowerCase(),
			);
			if (folder) row[name === FOLDERS ? "id" : "folder_id"] = folder;
			const parsed = rowSchema(name).safeParse(row);
			const required = columns
				.filter((column) =>
					[
						"scene_id",
						"destination_scene_id",
						"token_id",
						"faction_id",
					].includes(column),
				)
				.every((column) => known.has(String(row[column])));
			const slot = `${name}:${row.scene_id}`;
			const used = (scenesPerTable.get(slot) ?? 0) + 1;
			if (
				!parsed.success ||
				!required ||
				(max && rows.length >= max) ||
				(perScene && used > perScene)
			) {
				// Imagem da galeria sem arquivo já apareceu na lista de imagens.
				if (name !== "image_assets") refused++;
				continue;
			}
			scenesPerTable.set(slot, used);
			rows.push(parsed.data);
			if (typeof row.id === "string") known.add(row.id);
		}
		if (refused)
			omitted.push({
				what: label[1],
				lost: true,
				count: refused,
				reason:
					"Têm dados incompletos ou dependem de um registro que ficou de fora.",
			});
		if (rows.length) tables[name] = rows;
	}
	const encodedQuests = questRows.map(encodeRow);
	const encodedLoot = lootRows.map(encodeRow);
	for (const { id } of [...encodedQuests, ...encodedLoot])
		known.add(String(id));

	let lost = 0;
	const prune = (value: unknown) =>
		pruneLinks(
			value,
			(item) => known.has(item),
			() => lost++,
		);
	// Vínculo direto com um registro que ficou de fora vira vazio.
	for (const rows of Object.values(tables))
		for (const row of rows)
			for (const column of [
				"character_id",
				"npc_id",
				"folder_id",
				"reward_item_id",
			])
				if (row[column] && !known.has(String(row[column]))) {
					row[column] = null;
					lost++;
				}
	const content = contentSchema.parse({
		campaign: {
			name:
				String(encode(campaign.name, []) ?? "")
					.trim()
					.slice(0, 100) || "Campanha",
			description: String(encode(campaign.description, []) ?? ""),
			system: campaign.system || "generic",
		},
		world: {
			name:
				String(encode(world.data?.name ?? "", []) ?? "")
					.trim()
					.slice(0, 120) || "Mundo",
		},
		tables: prune(tables),
		quests: prune(encodedQuests),
		loot: prune(encodedLoot),
	}) as CampaignContent;

	if (external)
		omitted.push({
			what: "Imagens hospedadas em outros sites",
			count: external,
			reason:
				"O arquivo não leva endereços de fora, que poderiam revelar quem o abre. Envie a imagem ao Arkhiveon para ela ir junto.",
		});
	if (contacts)
		omitted.push({
			what: "Endereços de e-mail citados em textos",
			count: contacts,
			reason: "Foram trocados por um aviso para não expor ninguém.",
		});
	if (lost)
		omitted.push({
			what: "Vínculos com registros que não estão nesta campanha",
			count: lost,
			reason: "O registro de destino não vai no arquivo.",
		});

	const body = JSON.stringify(content);
	const bytes = new TextEncoder().encode(body);
	if (bytes.length > MAX_CONTENT_BYTES)
		throw new PackError("Os textos da campanha passam de 96 MB.");
	const usedAssets = new Set(
		marksIn(content)
			.filter((item) => item.startsWith("{{asset:"))
			.map((item) => item.slice(8, -2)),
	);
	const assets = [...images.assets.values()]
		.filter(({ sha256 }) => usedAssets.has(sha256))
		.sort((a, b) => a.sha256.localeCompare(b.sha256));
	const manifest: CampaignManifest = {
		format: CAMPAIGN_FORMAT,
		version: CAMPAIGN_FORMAT_VERSION,
		exportedAt: now.toISOString(),
		title: content.campaign.name,
		content: {
			path: CONTENT_PATH,
			sha256: await sha256Hex(bytes),
			bytes: bytes.length,
		},
		assets: assets.map(({ blob: _blob, ...asset }) => asset),
		counts: contentCounts(content),
		omitted,
	};
	abortIfNeeded(signal);
	const file = await writeZip([
		{
			name: MANIFEST_PATH,
			data: new Blob([JSON.stringify(manifest, null, "\t")]),
			deflate: true,
		},
		{ name: CONTENT_PATH, data: new Blob([bytes]), deflate: true },
		...assets.map(({ path, blob }) => ({ name: path, data: blob })),
	]);
	return {
		file,
		name: fileName(manifest.title, now.toLocaleDateString("sv-SE")),
		manifest,
	};
}
