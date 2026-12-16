import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/database.types";
import { r2KeyFromPublicUrl } from "@/lib/image-url-usage";
import { isMissingRelation } from "./export";
import {
	type CampaignContent,
	MARK,
	mapJson,
	type PackAsset,
	PORTABLE_TABLES,
	type PortableRow,
	sha256Hex,
} from "./format";
import { marksIn, pruneLinks } from "./links";
import type { CampaignPack } from "./read";
import { PackError } from "./zip";

type Client = SupabaseClient<Database>;
export type ImportRecord =
	Database["public"]["Tables"]["campaign_imports"]["Row"];

export const IMPORT_UNAVAILABLE =
	"Este servidor ainda não recebeu a atualização que grava campanhas importadas. Você pode conferir o arquivo agora e importar quando a atualização chegar.";

export type ImportDestination = {
	/** Mundo que já existe; sem ele, nasce um mundo novo. */
	worldId?: string;
	title: string;
	withImages: boolean;
};

export type ImportProgress = {
	stage: "start" | "images" | "records" | "finish";
	done: number;
	total: number;
};

/** O servidor aceita um envio a cada 5 s; a folga cobre a diferença de relógio. */
export const UPLOAD_INTERVAL_MS = 5_250;
const BLOCK_ROWS = 400;
const BLOCK_CHARS = 1_500_000;

const sleep = (ms: number, signal?: AbortSignal) =>
	new Promise<void>((resolve, reject) => {
		const stop = () => {
			clearTimeout(timer);
			reject(new DOMException("Cancelado.", "AbortError"));
		};
		const timer = setTimeout(() => {
			signal?.removeEventListener("abort", stop);
			resolve();
		}, ms);
		if (signal?.aborted) stop();
		else signal?.addEventListener("abort", stop, { once: true });
	});

type RpcResult<T> = {
	data: T | null;
	error: { message: string; code?: string } | null;
};

/** Toda chamada é repetível, então uma queda de rede só pede nova tentativa. */
async function call<T>(
	run: () => PromiseLike<RpcResult<T>>,
	signal?: AbortSignal,
): Promise<NonNullable<T>> {
	for (let attempt = 1; ; attempt++) {
		if (signal?.aborted) throw new DOMException("Cancelado.", "AbortError");
		const { data, error } = await run();
		if (!error) return data as NonNullable<T>;
		if (isMissingRelation(error)) throw new PackError(IMPORT_UNAVAILABLE);
		// Erros do banco têm código; falha de rede, não.
		if (error.code || attempt === 4) {
			console.error("Importação de campanha:", error.code, error.message);
			throw new PackError(
				error.code && ["P0001", "42501", "PT404", "PT409"].includes(error.code)
					? error.message
					: error.code
						? "O servidor recusou um dos blocos. O que já entrou está guardado: tente continuar ou desfaça."
						: "A conexão caiu. O que já entrou está guardado: continue quando a rede voltar.",
			);
		}
		await sleep(attempt * 1000, signal);
	}
}

/**
 * Cada marca do pacote vira um id derivado desta importação: repetir um bloco
 * gera o mesmo id, e outra importação do mesmo arquivo gera outros.
 */
async function importIds(content: CampaignContent, importId: string) {
	const marks = new Set(marksIn(content));
	marks.add("{{campaign}}");
	marks.add("{{world}}");
	return new Map(
		await Promise.all(
			[...marks]
				.filter((mark) => !mark.startsWith("{{asset:"))
				.map(async (mark): Promise<[string, string]> => {
					const hash = await sha256Hex(`${importId}:${mark}`);
					const variant = ((Number.parseInt(hash[16], 16) & 3) | 8).toString(
						16,
					);
					return [
						mark,
						`${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-${variant}${hash.slice(17, 20)}-${hash.slice(20, 32)}`,
					];
				}),
		),
	);
}

/** Remove da cópia as imagens que não vão entrar e os vínculos com elas. */
function withoutMissingImages(
	content: CampaignContent,
	available: ReadonlySet<string>,
): CampaignContent {
	const gallery = content.tables.image_assets?.filter(({ url }) =>
		available.has(String(url).slice(8, -2)),
	);
	const gone = new Set(
		content.tables.image_assets
			?.filter((row) => !gallery?.includes(row))
			.map(({ id }) => id),
	);
	const tables = { ...content.tables, image_assets: gallery };
	return pruneLinks(
		{ ...content, tables },
		(mark) => !gone.has(mark),
		() => {},
	) as CampaignContent;
}

/** Num mundo que já existe, o conteúdo fica só na campanha nova. */
function keepInCampaign(content: CampaignContent): CampaignContent {
	const tables = { ...content.tables };
	for (const name of ["npcs", "items", "locations", "lores"] as const)
		tables[name] = tables[name]?.map((row) => ({
			...row,
			publication_scope: "restricted",
			campaign_ids: ["{{campaign}}"],
			data: {
				...(row.data as PortableRow),
				publicationScope: "restricted",
				campaignIds: ["{{campaign}}"],
			},
		}));
	tables.world_news = tables.world_news?.map((row) => ({
		...row,
		audience: "restricted",
		campaign_ids: ["{{campaign}}"],
	}));
	return { ...content, tables };
}

/** As imagens que esta importação precisa enviar, sem repetir. */
export function imagesToUpload(pack: CampaignPack) {
	const used = new Set(
		marksIn(pack.content)
			.filter((mark) => mark.startsWith("{{asset:"))
			.map((mark) => mark.slice(8, -2)),
	);
	return [...pack.images.values()].filter(({ sha256 }) => used.has(sha256));
}

export type ImportDeps = {
	client: Client;
	uploadImage: (
		file: File,
		options: { campaignId: string; signal?: AbortSignal },
	) => Promise<string>;
	removeImage: (url: string) => Promise<void>;
	publicBase?: string;
	uploadInterval?: number;
};

async function sendImages(
	deps: ImportDeps,
	record: ImportRecord,
	images: readonly (PackAsset & { blob: Blob })[],
	onProgress: (progress: ImportProgress) => void,
	signal?: AbortSignal,
) {
	const { client, uploadImage, removeImage } = deps;
	const interval = deps.uploadInterval ?? UPLOAD_INTERVAL_MS;
	const urls = new Map(Object.entries(record.assets as Record<string, string>));
	const pending = images.filter(({ sha256 }) => !urls.has(sha256));
	const report = (left: number) =>
		onProgress({
			stage: "images",
			done: images.length - left,
			total: images.length,
		});
	report(pending.length);
	for (const [index, { sha256, type, path, blob }] of pending.entries()) {
		if (index) await sleep(interval, signal);
		const file = new File([blob], path.slice("imagens/".length), { type });
		let url = "";
		for (let attempt = 1; !url; attempt++) {
			try {
				url = await uploadImage(file, {
					campaignId: record.campaign_id,
					signal,
				});
			} catch (error) {
				if (signal?.aborted) throw new DOMException("Cancelado.", "AbortError");
				const message = error instanceof Error ? error.message : "";
				// Outra aba ou outro envio pode ter usado a vez; rede oscila.
				const temporary = /aguarde|rede/i.test(message);
				if (!temporary || attempt === 6)
					throw new PackError(
						message || "Não foi possível enviar uma das imagens.",
					);
				await sleep(interval, signal);
			}
		}
		// Sem o sinal: cancelar agora deixaria um arquivo pago e sem dono.
		const saved = await call<string>(() =>
			client.rpc("campaign_import_asset", {
				p_id: record.id,
				p_sha256: sha256,
				p_url: url,
			}),
		).catch(async (error) => {
			await removeImage(url).catch(() => {});
			throw error;
		});
		if (saved !== url) await removeImage(url).catch(() => {});
		urls.set(sha256, saved);
		report(pending.length - index - 1);
	}
	return urls;
}

function blocksOf(rows: readonly PortableRow[]) {
	const blocks: PortableRow[][] = [];
	let size = 0;
	for (const row of rows) {
		const weight = JSON.stringify(row).length;
		const last = blocks.at(-1);
		if (last && last.length < BLOCK_ROWS && size + weight <= BLOCK_CHARS) {
			last.push(row);
			size += weight;
		} else {
			blocks.push([row]);
			size = weight;
		}
	}
	return blocks;
}

/**
 * Grava a campanha. Chamar de novo com o mesmo `importId` continua de onde
 * parou: ids, imagens enviadas e destino vêm do registro no banco.
 */
export async function importCampaign(
	deps: ImportDeps,
	{
		importId,
		pack,
		destination,
		onProgress = () => {},
		signal,
	}: {
		importId: string;
		pack: CampaignPack;
		destination: ImportDestination;
		onProgress?: (progress: ImportProgress) => void;
		signal?: AbortSignal;
	},
): Promise<ImportRecord> {
	const { client } = deps;
	onProgress({ stage: "start", done: 0, total: 1 });
	const ids = await importIds(pack.content, importId);

	const { data: previous, error } = await client
		.from("campaign_imports")
		.select("*")
		.eq("id", importId)
		.maybeSingle();
	if (error && isMissingRelation(error))
		throw new PackError(IMPORT_UNAVAILABLE);
	if (error)
		throw new PackError("Não foi possível falar com o servidor agora.");
	if (previous && previous.pack_sha256 !== pack.manifest.content.sha256)
		throw new PackError(
			"Este não é o mesmo arquivo da importação interrompida. Escolha o original.",
		);
	if (previous?.status === "done") return previous;

	// O que foi decidido no começo vale até o fim, mesmo em outro aparelho.
	const withImages = previous
		? (previous.extras as { withImages?: boolean }).withImages !== false
		: destination.withImages;
	const newWorld = previous ? previous.world_created : !destination.worldId;
	const images = withImages ? imagesToUpload(pack) : [];
	const available = new Set(images.map(({ sha256 }) => sha256));
	let content = withoutMissingImages(pack.content, available);
	if (!newWorld) content = keepInCampaign(content);

	const campaignId = ids.get("{{campaign}}") as string;
	const worldId =
		previous?.world_id ??
		destination.worldId ??
		(ids.get("{{world}}") as string);
	ids.set("{{world}}", worldId);

	let urls = new Map<string, string>();
	const decode = (value: string): string =>
		value.replace(MARK, (mark, kind, id) =>
			kind === "asset" ? (urls.get(id) ?? "") : (ids.get(mark) ?? ""),
		);
	const decodeRow = (row: PortableRow) => mapJson(row, decode) as PortableRow;

	const expected: Record<string, number> = {};
	const worldRows: string[] = [];
	for (const { name, scope } of PORTABLE_TABLES) {
		const rows = content.tables[name];
		if (!rows?.length) continue;
		expected[name] = rows.length;
		if (scope === "world" || scope === "both")
			for (const { id } of rows) worldRows.push(decode(String(id)));
	}

	const record = await call<ImportRecord>(
		() =>
			client.rpc("campaign_import_start", {
				p_id: importId,
				p_pack_sha256: pack.manifest.content.sha256,
				p_title: destination.title.trim().slice(0, 100),
				p_description: decode(content.campaign.description),
				p_system: content.campaign.system,
				p_campaign_id: campaignId,
				p_world_id: worldId,
				p_new_world_name: newWorld ? content.world.name : null,
				p_world_rows: worldRows,
				p_expected: expected,
				p_extras: {
					withImages,
					quests: content.quests.map(decodeRow),
					loot: content.loot.map(decodeRow),
				} as Json,
			}),
		signal,
	);
	if (record.status !== "running") return record;

	urls = await sendImages(deps, record, images, onProgress, signal);

	const total = Object.values(expected).reduce((sum, count) => sum + count, 0);
	let done = 0;
	onProgress({ stage: "records", done, total });
	for (const { name, scope } of PORTABLE_TABLES) {
		const rows = content.tables[name]?.map((row) => {
			const next = decodeRow(row);
			if (scope !== "world" && scope !== "scene")
				next.campaign_id = record.campaign_id;
			if (scope === "world" || scope === "both")
				next.world_id = record.world_id;
			if (name === "image_assets")
				next.storage_key = r2KeyFromPublicUrl(
					String(next.url),
					deps.publicBase,
				);
			// Coluna de mapa vazia é nula, não texto vazio.
			for (const column of ["map_image_url", "avatar_url"])
				if (next[column] === "") next[column] = null;
			return next;
		});
		for (const block of blocksOf(rows ?? [])) {
			await call<number>(
				() =>
					client.rpc("campaign_import_write", {
						p_id: importId,
						p_table: name,
						p_rows: block as Json,
					}),
				signal,
			);
			done += block.length;
			onProgress({ stage: "records", done, total });
		}
	}
	onProgress({ stage: "finish", done: 0, total: 1 });
	return call<ImportRecord>(() =>
		client.rpc("campaign_import_finish", { p_id: importId }),
	);
}

/** Desfaz e libera o espaço. Devolve quantas imagens ainda faltam apagar. */
export async function undoImport(
	{ client, removeImage }: Pick<ImportDeps, "client" | "removeImage">,
	importId: string,
): Promise<number> {
	const record = await call<ImportRecord>(() =>
		client.rpc("campaign_import_undo", { p_id: importId }),
	);
	let left = 0;
	for (const url of Object.values(record.assets as Record<string, string>))
		await removeImage(url).catch(() => {
			left++;
		});
	// Sem pendência, o controle some. Com pendência, a próxima abertura repete.
	if (!left) await client.from("campaign_imports").delete().eq("id", importId);
	return left;
}

/** `null`: o servidor ainda não tem a tabela de controle. */
export async function listImports(
	client: Client,
): Promise<ImportRecord[] | null> {
	const { data, error } = await client
		.from("campaign_imports")
		.select("*")
		.order("created_at", { ascending: false })
		.limit(20);
	if (error && isMissingRelation(error)) return null;
	if (error) throw new PackError("Não foi possível ver as importações agora.");
	return data;
}
