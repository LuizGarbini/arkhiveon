import { sniffImageType } from "@/lib/images/encoded-image";
import {
	characterDefaults,
	itemDefaults,
	locationDefaults,
	loreDefaults,
	npcDefaults,
	sessionDefaults,
} from "@/lib/store";
import {
	CAMPAIGN_FORMAT,
	CAMPAIGN_FORMAT_VERSION,
	type CampaignContent,
	type CampaignManifest,
	CONTENT_PATH,
	contentCounts,
	contentSchema,
	isWebAddress,
	loadsImage,
	MANIFEST_PATH,
	MAX_CONTENT_BYTES,
	MAX_FILE_BYTES,
	MAX_IMAGES,
	MAX_MANIFEST_BYTES,
	manifestSchema,
	mapJson,
	type PackAsset,
	PORTABLE_TABLES,
	type PortableRow,
	rowSchema,
	sha256Hex,
} from "./format";
import { marksIn } from "./links";
import {
	blobBytes,
	PackError,
	readZipDirectory,
	readZipEntry,
	type ZipEntry,
} from "./zip";

export type CampaignPack = {
	manifest: CampaignManifest;
	content: CampaignContent;
	counts: Record<string, number>;
	/** Só as imagens íntegras, por sha256. */
	images: Map<string, PackAsset & { blob: Blob }>;
	warnings: string[];
};

export type PackReading =
	| { ok: true; pack: CampaignPack }
	| { ok: false; issues: string[] };

const MAX_ISSUES = 8;
const IMAGE_PATH = /^imagens\/[0-9a-f]{64}\.(webp|png|jpg|gif)$/;

function parseJson(bytes: Uint8Array): unknown {
	try {
		return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
	} catch {
		throw new PackError(
			"O arquivo está incompleto ou danificado. Baixe ou copie de novo e tente outra vez.",
		);
	}
}

/** Nada de aninhamento sem fim nem de chaves que alteram objetos do programa. */
function checkShape(root: unknown) {
	const stack: [value: unknown, depth: number][] = [[root, 0]];
	let nodes = 0;
	for (let next = stack.pop(); next; next = stack.pop()) {
		const [value, depth] = next;
		if (!value || typeof value !== "object") continue;
		if (++nodes > 3_000_000 || depth > 60)
			throw new PackError(
				"O conteúdo do arquivo é complexo demais para abrir.",
			);
		for (const [key, item] of Object.entries(value)) {
			if (["__proto__", "constructor", "prototype"].includes(key))
				throw new PackError(
					"O arquivo tem campos proibidos. Por segurança, ele não foi aberto.",
				);
			stack.push([item, depth + 1]);
		}
	}
}

const ACTIVE_TAG =
	/<\s*\/?\s*(script|iframe|frame|object|embed|applet|style|link|meta|base|form|svg|math|img|video|audio|source)\b[^>]*>?/gi;
const EVENT_TAG = /<[a-z][^>]*\son\w+\s*=[^>]*>?/gi;
const ACTIVE_ADDRESS = /^\s*(javascript|vbscript|data|file|blob)\s*:/i;
// Controles invisíveis que o banco recusa. Tabulação e quebra de linha ficam.
// biome-ignore lint/suspicious/noControlCharactersInRegex: é o que se quer achar
const CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;

export function cleanText(
	value: string,
	path: readonly string[],
	found: { active: number; external: number },
) {
	let next = value.replace(CONTROLS, "").replace(/\p{Surrogate}/gu, "�");
	if (ACTIVE_ADDRESS.test(next)) {
		found.active++;
		return "";
	}
	if (loadsImage(path) && isWebAddress(next)) {
		found.external++;
		return "";
	}
	// Repete até parar: "<scr<script>ipt>" não pode se remontar.
	for (let before = ""; before !== next; ) {
		before = next;
		next = next.replace(ACTIVE_TAG, "").replace(EVENT_TAG, "");
		if (next !== before) found.active++;
	}
	return next;
}

const DEFAULTS: Record<string, object> = {
	characters: characterDefaults,
	npcs: npcDefaults,
	items: itemDefaults,
	locations: locationDefaults,
	lores: loreDefaults,
	sessions: sessionDefaults,
};
const OBJECT_LISTS = new Set([
	"entityLinks",
	"familyRelations",
	"inventoryList",
	"spellsList",
	"featsList",
	"trainingList",
	"tempBonusesList",
	"bonuses",
	"abilityBonuses",
]);

const shapeOf = (value: unknown) =>
	Array.isArray(value)
		? "list"
		: value && typeof value === "object"
			? "record"
			: "plain";

/** Uma lista onde a tela espera texto, ou o contrário, quebraria a ficha. */
function repairData(table: string, data: PortableRow) {
	const defaults = DEFAULTS[table] as Record<string, unknown> | undefined;
	if (!defaults) return 0;
	let repaired = 0;
	for (const [key, fallback] of Object.entries(defaults))
		if (
			data[key] !== undefined &&
			fallback !== undefined &&
			shapeOf(data[key]) !== shapeOf(fallback)
		) {
			data[key] = structuredClone(fallback);
			repaired++;
		}
	for (const key of OBJECT_LISTS) {
		const value = data[key];
		if (value === undefined) continue;
		if (!Array.isArray(value)) {
			delete data[key];
			repaired++;
		} else if (value.some((item) => shapeOf(item) !== "record")) {
			data[key] = value.filter((item) => shapeOf(item) === "record");
			repaired++;
		}
	}
	const layout = data.sheetLayout as { modules?: unknown } | undefined;
	if (layout && !Array.isArray(layout.modules)) {
		data.sheetLayout = structuredClone(defaults.sheetLayout);
		repaired++;
	}
	return repaired;
}

const plural = (total: number, one: string, many: string) =>
	`${total.toLocaleString("pt-BR")} ${total === 1 ? one : many}`;

function checkRows(content: CampaignContent, issues: string[]) {
	const ids = new Set<string>();
	const known = new Set(PORTABLE_TABLES.map(({ name }) => name as string));
	for (const name of Object.keys(content.tables))
		if (!known.has(name))
			issues.push(`Parte desconhecida no arquivo: ${name}.`);
	let repaired = 0;
	for (const { name, label, max, perScene } of PORTABLE_TABLES) {
		const rows = content.tables[name];
		if (!rows) continue;
		if (max && rows.length > max)
			issues.push(
				`O limite é de ${max} ${label[1]}; o arquivo traz ${rows.length}.`,
			);
		const perSceneCount = new Map<unknown, number>();
		content.tables[name] = rows.map((row, index) => {
			const parsed = rowSchema(name).safeParse(row);
			const title = String(row.name ?? row.title ?? row.label ?? "").slice(
				0,
				60,
			);
			const where = title
				? `${label[0]} “${title}”`
				: `${label[0]} nº ${index + 1}`;
			if (!parsed.success) {
				const column = parsed.error.issues[0]?.path[0];
				issues.push(
					`Dado inválido em ${where}${column ? ` (${String(column)})` : ""}.`,
				);
				return row;
			}
			const clean: PortableRow = parsed.data;
			if (typeof clean.id === "string") {
				if (ids.has(clean.id)) issues.push(`Registro repetido: ${where}.`);
				ids.add(clean.id);
			}
			if (perScene) {
				const total = (perSceneCount.get(clean.scene_id) ?? 0) + 1;
				perSceneCount.set(clean.scene_id, total);
				if (total === perScene + 1)
					issues.push(`Uma cena passa do limite de ${perScene} ${label[1]}.`);
			}
			if (clean.data) repaired += repairData(name, clean.data as PortableRow);
			return clean;
		});
	}
	for (const [kind, rows] of [
		["missão", content.quests],
		["espólio", content.loot],
	] as const)
		for (const { id } of rows) {
			if (ids.has(String(id))) issues.push(`Registro repetido: ${kind}.`);
			ids.add(String(id));
		}

	const sheets = new Map(
		(content.tables.vtt_tokens ?? []).map((row) => [row.id, row]),
	);
	for (const { token_id, scene_id } of content.tables.vtt_token_sheets ?? []) {
		const token = sheets.get(token_id);
		if (token && (token.scene_id !== scene_id || !token.has_independent_sheet))
			issues.push("Uma ficha de token está ligada à cena errada.");
	}
	return { ids, repaired };
}

function checkReferences(
	content: CampaignContent,
	ids: ReadonlySet<string>,
	assets: ReadonlySet<string>,
	issues: string[],
) {
	const groups: [label: string, rows: PortableRow[]][] = [
		...PORTABLE_TABLES.map(({ name, label }): [string, PortableRow[]] => [
			label[0],
			content.tables[name] ?? [],
		]),
		["missão", content.quests],
		["espólio", content.loot],
	];
	for (const [label, rows] of groups)
		for (const row of rows) {
			const missing = marksIn(row).find((mark) => {
				const [, kind, id] =
					/^\{\{([a-z_]+):?([0-9a-f]*)\}\}$/.exec(mark) ?? [];
				if (kind === "world" || kind === "campaign" || kind === "x")
					return false;
				return kind === "asset" ? !assets.has(id) : !ids.has(mark);
			});
			if (missing) {
				const title = String(row.name ?? row.title ?? row.label ?? "");
				issues.push(
					`${label}${title ? ` “${title.slice(0, 60)}”` : ""} cita um registro que não veio no arquivo.`,
				);
			}
		}
}

async function readImages(
	file: Blob,
	manifest: CampaignManifest,
	entries: ReadonlyMap<string, ZipEntry>,
) {
	const images: CampaignPack["images"] = new Map();
	let missing = 0;
	let damaged = 0;
	for (const asset of manifest.assets) {
		const entry = entries.get(asset.path);
		if (!entry) {
			missing++;
			continue;
		}
		const blob = file.slice(
			entry.offset,
			entry.offset + entry.packed,
			asset.type,
		);
		const bytes =
			entry.method === 0 &&
			entry.size === asset.bytes &&
			entry.packed === asset.bytes
				? await blobBytes(blob)
				: null;
		if (
			!bytes ||
			sniffImageType(bytes) !== asset.type ||
			(await sha256Hex(bytes)) !== asset.sha256
		) {
			damaged++;
			continue;
		}
		images.set(asset.sha256, { ...asset, blob });
	}
	return { images, missing, damaged };
}

async function open(file: Blob): Promise<PackReading> {
	if (file.size > MAX_FILE_BYTES)
		return { ok: false, issues: ["O arquivo passa de 2 GB."] };
	const entries = await readZipDirectory(file, MAX_IMAGES + 2);
	const head = entries.get(MANIFEST_PATH);
	const bodyEntry = entries.get(CONTENT_PATH);
	if (!head)
		return {
			ok: false,
			issues: ["Este arquivo não é uma campanha do Arkhiveon."],
		};
	for (const name of entries.keys())
		if (
			name !== MANIFEST_PATH &&
			name !== CONTENT_PATH &&
			!IMAGE_PATH.test(name)
		)
			return {
				ok: false,
				issues: [
					"O arquivo traz um item que não faz parte do formato. Por segurança, ele não foi aberto.",
				],
			};

	const rawManifest = parseJson(
		await readZipEntry(file, head, MAX_MANIFEST_BYTES),
	);
	checkShape(rawManifest);
	const { format, version } = (rawManifest ?? {}) as Record<string, unknown>;
	if (format !== CAMPAIGN_FORMAT)
		return {
			ok: false,
			issues: ["Este arquivo não é uma campanha do Arkhiveon."],
		};
	if (typeof version === "number" && version > CAMPAIGN_FORMAT_VERSION)
		return {
			ok: false,
			issues: [
				`O arquivo usa a versão ${version} do formato e este Arkhiveon lê até a ${CAMPAIGN_FORMAT_VERSION}. Atualize o aplicativo e tente de novo.`,
			],
		};
	const parsedManifest = manifestSchema.safeParse(rawManifest);
	if (!parsedManifest.success)
		return { ok: false, issues: ["O índice do arquivo está danificado."] };
	const manifest = parsedManifest.data;

	if (!bodyEntry)
		return {
			ok: false,
			issues: ["O conteúdo da campanha não está no arquivo."],
		};
	const bytes = await readZipEntry(file, bodyEntry, MAX_CONTENT_BYTES);
	if (
		bytes.length !== manifest.content.bytes ||
		(await sha256Hex(new Uint8Array(bytes))) !== manifest.content.sha256
	)
		return {
			ok: false,
			issues: [
				"O conteúdo não confere com o índice: o arquivo foi alterado ou se corrompeu no caminho.",
			],
		};
	const rawContent = parseJson(bytes);
	checkShape(rawContent);

	const found = { active: 0, external: 0 };
	const parsed = contentSchema.safeParse(
		mapJson(rawContent, (value, path) => cleanText(value, path, found)),
	);
	if (!parsed.success)
		return {
			ok: false,
			issues: ["O conteúdo não segue o formato de campanha."],
		};
	const content = parsed.data as CampaignContent;

	const issues: string[] = [];
	const { ids, repaired } = checkRows(content, issues);
	checkReferences(
		content,
		ids,
		new Set(manifest.assets.map(({ sha256 }) => sha256)),
		issues,
	);
	const counts = contentCounts(content);
	if (
		[
			...new Set([...Object.keys(counts), ...Object.keys(manifest.counts)]),
		].some((name) => (counts[name] ?? 0) !== (manifest.counts[name] ?? 0))
	)
		issues.push("As contagens do índice não batem com o conteúdo.");
	if (issues.length) {
		const unique = [...new Set(issues)];
		return {
			ok: false,
			issues:
				unique.length > MAX_ISSUES
					? [
							...unique.slice(0, MAX_ISSUES),
							`E mais ${plural(unique.length - MAX_ISSUES, "problema", "problemas")}.`,
						]
					: unique,
		};
	}

	const { images, missing, damaged } = await readImages(
		file,
		manifest,
		entries,
	);
	const warnings: string[] = [];
	if (missing)
		warnings.push(
			`${plural(missing, "imagem não veio", "imagens não vieram")} no arquivo. O lugar dela${missing === 1 ? "" : "s"} fica vazio.`,
		);
	if (damaged)
		warnings.push(
			`${plural(damaged, "imagem está corrompida", "imagens estão corrompidas")} e não ${damaged === 1 ? "será enviada" : "serão enviadas"}.`,
		);
	if (found.active)
		warnings.push(
			`Removemos código ou marcação ativa de ${plural(found.active, "texto", "textos")}.`,
		);
	if (found.external)
		warnings.push(
			`Removemos ${plural(found.external, "endereço externo de imagem", "endereços externos de imagem")}, que poderiam rastrear quem abre a campanha.`,
		);
	if (repaired)
		warnings.push(
			`${plural(repaired, "campo tinha formato errado e voltou", "campos tinham formato errado e voltaram")} ao padrão.`,
		);
	return { ok: true, pack: { manifest, content, counts, images, warnings } };
}

/** Confere o arquivo inteiro. Nada é gravado nem enviado aqui. */
export async function readCampaignFile(file: Blob): Promise<PackReading> {
	try {
		return await open(file);
	} catch (error) {
		if (error instanceof PackError)
			return { ok: false, issues: [error.message] };
		console.error("Falha ao abrir a campanha:", error);
		return {
			ok: false,
			issues: ["Não foi possível ler o arquivo neste navegador."],
		};
	}
}
