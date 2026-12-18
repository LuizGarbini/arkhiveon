import { showToast } from "@/components/ui/toast";
import type { Json } from "@/lib/database.types";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import { useTeamRevision } from "@/lib/team-revision";
import { playDiceAudio } from "./audio";
import { tryParseDiceFormula } from "./dice";
import {
	type FeedSessionRow,
	SESSION_FAILED_TEXT,
	SESSION_TOAST_TEXT,
	trackSessionOrdinal,
	WHISPER_UNAVAILABLE_TEXT,
} from "./feed-line";
import { feedSeenKey } from "./feed-seen";
import { postgresCatchup } from "./postgres-catchup";
import { revealAppliedDamage } from "./reveal-outcomes";
import {
	type FeedMember,
	type FeedSnapshot,
	isFeedMember,
	type OutboxItem,
	type TableFeedEntry,
	type TableRollDetails,
	type TableRollResult,
	useRollStore,
} from "./roll-store";
import { useVTTStore } from "./vtt-store";

const SESSION_KEY = "arkhiveon-feed-sessions";
const POLL_MS = 1500;
const FEED_PAGE_SIZE = 500;
// O filtro "in" com UUIDs vai na URL da consulta.
const RESULT_BATCH_SIZE = 100;

let loadRequest = 0;
let primed = false;
let ignoreSessionToast = false;
const knownRolls = new Set<string>();

type DbError = { code?: string; message?: string } | null | undefined;

export function isMissingFeedTable(error: DbError): boolean {
	if (!error) return false;
	if (
		error.code === "42P01" ||
		error.code === "PGRST205" ||
		error.code === "42703" ||
		error.code === "PGRST204" ||
		error.code === "PGRST202"
	) {
		return true;
	}
	const message = error.message ?? "";
	return (
		/vtt_rolls|vtt_feed_sessions|vtt_roll_results|current_feed_session_id|roll_dice|start_feed_session|post_table_message/.test(
			message,
		) && /exist|schema cache|column|function/i.test(message)
	);
}

/** A função não existe neste banco: a migração dela ainda não chegou. */
function isMissingFunction(error: DbError): boolean {
	return error?.code === "PGRST202" || error?.code === "42883";
}

/** Sem código de erro, a resposta não veio do banco: foi a rede. */
function sendErrorText(error: DbError, fallback: string): string {
	if (!error) return fallback;
	if (!error.code) return "Sem conexão com a mesa.";
	return error.message || fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	return value as Record<string, unknown>;
}

export function mapFeedEntry(value: unknown): TableFeedEntry | null {
	const row = asRecord(value);
	if (!row || typeof row.id !== "string") return null;
	// vtt_whispers não tem a coluna kind; os destinatários identificam a linha.
	const recipientIds = Array.isArray(row.recipient_ids)
		? row.recipient_ids.filter((id): id is string => typeof id === "string")
		: null;
	const kind = recipientIds ? "whisper" : row.kind;
	if (kind !== "roll" && kind !== "chat" && kind !== "whisper") return null;
	if (kind === "whisper" && !recipientIds?.length) return null;
	if (typeof row.author_id !== "string" || typeof row.campaign_id !== "string")
		return null;
	if (typeof row.session_id !== "string" || typeof row.created_at !== "string")
		return null;
	return {
		id: row.id,
		campaignId: row.campaign_id,
		sceneId: typeof row.scene_id === "string" ? row.scene_id : null,
		sessionId: row.session_id,
		authorId: row.author_id,
		characterId: typeof row.character_id === "string" ? row.character_id : null,
		kind,
		formula: typeof row.formula === "string" ? row.formula : null,
		label: typeof row.label === "string" ? row.label : null,
		message: typeof row.message === "string" ? row.message : null,
		isSecret: row.is_secret === true,
		createdAt: row.created_at,
		...(typeof row.client_key === "string" && { clientKey: row.client_key }),
		...(recipientIds && { recipientIds }),
	};
}

function mapDetails(value: unknown): TableRollDetails | null {
	const row = asRecord(value);
	if (!row || typeof row.formula !== "string") return null;
	const rolls = Array.isArray(row.rolls)
		? row.rolls.filter((die): die is number => typeof die === "number")
		: [];
	return {
		formula: row.formula,
		count: typeof row.count === "number" ? row.count : rolls.length,
		faces: typeof row.faces === "number" ? row.faces : 0,
		modifier: typeof row.modifier === "number" ? row.modifier : 0,
		rolls,
	};
}

export function mapRollResult(value: unknown): TableRollResult | null {
	const row = asRecord(value);
	if (!row || typeof row.roll_id !== "string" || typeof row.total !== "number")
		return null;
	const details = mapDetails(row.details);
	if (!details) return null;
	const metadata = asRecord(row.details);
	const attack = asRecord(metadata?.attack_damage);
	const check = asRecord(metadata?.attack_check);
	const projectile = check?.projectile;
	return {
		rollId: row.roll_id,
		total: row.total,
		details,
		...(typeof metadata?.label === "string" && { label: metadata.label }),
		...(typeof metadata?.character_id === "string" && {
			characterId: metadata.character_id,
		}),
		...(typeof check?.attacker_id === "string" &&
			typeof check.target_id === "string" && {
				attackCheck: {
					attackerId: check.attacker_id,
					targetId: check.target_id,
					...((projectile === true || projectile === "spell") && {
						projectile,
					}),
				},
			}),
		...(typeof attack?.target_id === "string" && {
			attackDamage: {
				targetId: attack.target_id,
				applied: attack.applied === true,
			},
		}),
	};
}

function readRollRpc(data: Json | null): {
	id: string;
	total: number;
	formula: string;
	isSecret: boolean;
} | null {
	const row = asRecord(data);
	if (!row || typeof row.id !== "string" || typeof row.total !== "number")
		return null;
	return {
		id: row.id,
		total: row.total,
		formula: typeof row.formula === "string" ? row.formula : "",
		isSecret: row.is_secret === true,
	};
}

function storageKey(campaignId: string): string {
	return `${SESSION_KEY}:${campaignId}`;
}

function readStoredIds(campaignId: string): string[] {
	if (typeof localStorage === "undefined") return [];
	try {
		const raw = JSON.parse(
			localStorage.getItem(storageKey(campaignId)) ?? "[]",
		);
		return Array.isArray(raw)
			? raw.filter((id): id is string => typeof id === "string")
			: [];
	} catch {
		return [];
	}
}

function writeStoredIds(campaignId: string, ids: string[]) {
	if (typeof localStorage === "undefined") return;
	localStorage.setItem(storageKey(campaignId), JSON.stringify(ids));
}

function absorbRolls(entries: readonly TableFeedEntry[], sound: boolean) {
	for (const entry of entries) {
		if (entry.kind !== "roll") continue;
		if (sound && primed && !knownRolls.has(entry.id)) playDiceAudio();
		knownRolls.add(entry.id);
	}
	primed = true;
}

function viewerMaySeeResult(isSecret: boolean): boolean {
	return useVTTStore.getState().isGM || !isSecret;
}

/** Tempo para a crônica do encerramento chegar pelo tempo real. */
const CHRONICLE_MS = 2000;

function notifySession(number: number | null, previousId: string) {
	if (ignoreSessionToast || number === null) return;
	if (useRollStore.getState().panelOpen) return;
	if (typeof window === "undefined" || typeof window.matchMedia !== "function")
		return;
	if (!window.matchMedia("(max-width: 639px)").matches) return;
	setTimeout(() => {
		// Sessão encerrada: o cartão do fim da sessão já conta o que houve.
		const closed = useRPGStore
			.getState()
			.sessions.some(({ feedSessionId }) => feedSessionId === previousId);
		if (!closed) showToast("info", { title: SESSION_TOAST_TEXT });
	}, CHRONICLE_MS);
}

export async function loadFeed(
	campaignId: string,
	options?: { quiet?: boolean; recovering?: boolean },
): Promise<void> {
	const requestId = ++loadRequest;
	const client = getSupabase();
	const beforeLoad = useRollStore.getState();
	const hadReady = beforeLoad.status === "ready";
	if (!client) {
		if (!hadReady) useRollStore.getState().setStatus("error");
		return;
	}
	try {
		const [campaignRes, sessionRes] = await Promise.all([
			client
				.from("campaigns")
				.select("current_feed_session_id")
				.eq("id", campaignId)
				.maybeSingle(),
			client
				.from("vtt_feed_sessions")
				.select("id, started_at")
				.eq("campaign_id", campaignId)
				.order("started_at", { ascending: true }),
		]);
		if (requestId !== loadRequest) return;
		const missing =
			isMissingFeedTable(campaignRes.error) ||
			isMissingFeedTable(sessionRes.error);
		if (missing) {
			useRollStore.getState().setStatus("unavailable");
			return;
		}
		if (campaignRes.error || sessionRes.error) {
			if (!hadReady) useRollStore.getState().setStatus("error");
			return;
		}
		const sessionId = campaignRes.data?.current_feed_session_id ?? null;
		const sessions: FeedSessionRow[] = (sessionRes.data ?? []).map((row) => ({
			id: row.id,
			startedAt: row.started_at,
		}));
		// O mestre pode consultar sessões antigas. Filtrar no servidor evita
		// que elas ocupem a página inteira e escondam as jogadas da vez.
		const entries = new Map<string, TableFeedEntry>();
		if (sessionId) {
			for (let offset = 0; ; offset += FEED_PAGE_SIZE) {
				const page = await client
					.from("vtt_rolls")
					.select("*")
					.eq("campaign_id", campaignId)
					.eq("session_id", sessionId)
					.order("created_at", { ascending: true })
					.order("id", { ascending: true })
					.range(offset, offset + FEED_PAGE_SIZE - 1);
				if (requestId !== loadRequest) return;
				if (page.error) {
					if (isMissingFeedTable(page.error))
						useRollStore.getState().setStatus("unavailable");
					else if (!hadReady) useRollStore.getState().setStatus("error");
					return;
				}
				for (const row of page.data) {
					const entry = mapFeedEntry(row);
					if (entry?.sessionId === sessionId && entry.campaignId === campaignId)
						entries.set(entry.id, entry);
				}
				if (page.data.length < FEED_PAGE_SIZE) break;
			}
		}
		const results: Record<string, TableRollResult> = {};
		const rollIds: string[] = [];
		for (const entry of entries.values()) {
			if (entry.kind !== "roll" || !viewerMaySeeResult(entry.isSecret))
				continue;
			const known = beforeLoad.results[entry.id];
			// A aplicação de dano ainda pode ter mudado enquanto a mesa estava fora.
			if (
				options?.recovering &&
				known?.details.rolls.length &&
				!known.attackDamage
			)
				results[entry.id] = known;
			else rollIds.push(entry.id);
		}
		for (let offset = 0; offset < rollIds.length; offset += RESULT_BATCH_SIZE) {
			const resultRes = await client
				.from("vtt_roll_results")
				.select("roll_id, total, details")
				.in("roll_id", rollIds.slice(offset, offset + RESULT_BATCH_SIZE));
			if (requestId !== loadRequest) return;
			if (!resultRes.error) {
				for (const row of resultRes.data ?? []) {
					const mapped = mapRollResult(row);
					if (!mapped) continue;
					const entry = entries.get(mapped.rollId);
					if (!entry || !viewerMaySeeResult(entry.isSecret)) continue;
					results[mapped.rollId] = mapped;
				}
			}
		}
		const latest = useRollStore.getState();
		// A resposta do histórico pode anteceder eventos recebidos durante a consulta.
		const beforeEntries = new Map(
			beforeLoad.entries.map((entry) => [entry.id, entry]),
		);
		for (const entry of latest.entries) {
			if (
				entry.campaignId !== campaignId ||
				(sessionId && entry.sessionId !== sessionId)
			)
				continue;
			// A recuperação preenche lacunas. Uma réplica atrasada não deve apagar
			// uma jogada que já foi confirmada nesta mesma sessão.
			const sameSession = options?.recovering && sessionId === entry.sessionId;
			if (
				// Sussurros vêm de outra consulta e não estão nesta resposta.
				entry.kind === "whisper" ||
				entry !== beforeEntries.get(entry.id) ||
				(sameSession && !entries.has(entry.id))
			)
				entries.set(entry.id, entry);
			const result = latest.results[entry.id];
			if (
				entries.has(entry.id) &&
				result &&
				(result !== beforeLoad.results[entry.id] ||
					(sameSession && !results[entry.id])) &&
				viewerMaySeeResult(entries.get(entry.id)?.isSecret ?? true) &&
				(result.details.rolls.length || !results[entry.id])
			)
				results[entry.id] = result;
		}
		if (options?.recovering) {
			// Uma jogada recebida ao vivo pode ainda estar esperando as faces.
			// Só as linhas inéditas desta leitura são passado para o observador.
			const received = new Set(latest.entries.map((entry) => entry.id));
			for (const entry of entries.values()) {
				if (entry.kind === "roll" && !received.has(entry.id))
					entry.recovered = true;
			}
		}
		const ordinal = trackSessionOrdinal(
			readStoredIds(campaignId),
			sessions,
			sessionId,
		);
		writeStoredIds(campaignId, ordinal.ids);
		const snapshot: FeedSnapshot = {
			entries: [...entries.values()],
			results,
			sessionId,
			sessionStartedAt:
				sessions.find((row) => row.id === sessionId)?.startedAt ?? null,
			sessionNumber: ordinal.number,
		};
		useRollStore.getState().applyFeed(snapshot);
		absorbRolls(
			snapshot.entries,
			Boolean(options?.quiet && !options.recovering),
		);
		if (latest.sessionId && sessionId && latest.sessionId !== sessionId) {
			notifySession(ordinal.number, latest.sessionId);
		}
		void syncWhispers(campaignId);
	} catch {
		if (requestId !== loadRequest) return;
		if (!hadReady) useRollStore.getState().setStatus("error");
	}
}

/**
 * Busca os sussurros desta conta na sessão atual. Fica fora da leitura do feed
 * para que um banco sem a tabela, ou uma falha aqui, não esconda a conversa
 * pública. A policy decide o que volta: o cliente não filtra segredo.
 */
async function syncWhispers(campaignId: string): Promise<void> {
	const client = getSupabase();
	const { sessionId, whispers } = useRollStore.getState();
	if (!client || !sessionId || whispers === "unavailable") return;
	try {
		for (let offset = 0; ; offset += FEED_PAGE_SIZE) {
			const { data, error } = await client
				.from("vtt_whispers")
				.select("*")
				.eq("campaign_id", campaignId)
				.eq("session_id", sessionId)
				.order("created_at", { ascending: true })
				.order("id", { ascending: true })
				.range(offset, offset + FEED_PAGE_SIZE - 1);
			if (useRollStore.getState().sessionId !== sessionId) return;
			if (error) {
				if (isMissingFeedTable(error))
					useRollStore.getState().setWhispers("unavailable");
				return;
			}
			const known = new Set(
				useRollStore.getState().entries.map((entry) => entry.id),
			);
			for (const row of data) {
				const entry = mapFeedEntry(row);
				if (entry?.kind === "whisper" && !known.has(entry.id))
					acceptEntry(entry);
			}
			if (data.length < FEED_PAGE_SIZE) break;
		}
		useRollStore.getState().setWhispers("ready");
	} catch {
		// A próxima reconexão tenta de novo.
	}
}

async function loadMembers(campaignId: string, isCurrent: () => boolean) {
	const client = getSupabase();
	if (!client) return;
	try {
		const { data, error } = await client.rpc("get_campaign_members", {
			p_campaign_id: campaignId,
		});
		if (error || !isCurrent() || !Array.isArray(data)) return;
		const members: FeedMember[] = [];
		for (const value of data) {
			const row = asRecord(value);
			if (typeof row?.user_id !== "string") continue;
			members.push({
				userId: row.user_id,
				role: typeof row.role === "string" ? row.role : "viewer",
				handle: typeof row.display_name === "string" ? row.display_name : null,
			});
		}
		useRollStore.getState().setMembers(members);
	} catch {
		// Sem a lista, a presença ainda mostra quem está na mesa.
	}
}

/** Relê quem está na campanha, para quem acabou de convidar alguém. */
export function refreshFeedMembers(campaignId: string) {
	return loadMembers(
		campaignId,
		() => useRPGStore.getState().activeCampaignId === campaignId,
	);
}

const MEMBER_RECHECK_MS = 10_000;
let memberRecheckAt = 0;

/**
 * Esta pessoa ainda é da campanha? Um nome fora da lista também pode ser de quem
 * acabou de entrar e o aviso se perdeu: a equipe é relida, sem repetir a cada
 * mensagem, e a próxima já passa.
 */
export function hearsMember(campaignId: string, userId: string): boolean {
	if (isFeedMember(userId)) return true;
	const now = Date.now();
	if (now - memberRecheckAt >= MEMBER_RECHECK_MS) {
		memberRecheckAt = now;
		void refreshFeedMembers(campaignId);
	}
	return false;
}

async function refreshIfSessionMoved(
	campaignId: string,
	isCurrent: () => boolean,
) {
	const client = getSupabase();
	if (!client) return;
	const { data, error } = await client
		.from("campaigns")
		.select("current_feed_session_id")
		.eq("id", campaignId)
		.maybeSingle();
	if (!isCurrent() || error || isMissingFeedTable(error)) return;
	const next = data?.current_feed_session_id ?? null;
	if (next !== useRollStore.getState().sessionId) {
		await loadFeed(campaignId, { quiet: true });
	}
}

async function attachResult(
	rollId: string,
	isSecret: boolean,
	sceneId: string | null,
	isCurrent?: () => boolean,
) {
	if (!viewerMaySeeResult(isSecret)) return;
	const client = getSupabase();
	if (!client) return;
	const { data, error } = await client
		.from("vtt_roll_results")
		.select("roll_id, total, details")
		.eq("roll_id", rollId)
		.maybeSingle();
	if (error || !data || (isCurrent && !isCurrent())) return;
	const mapped = mapRollResult(data);
	if (!mapped || !viewerMaySeeResult(isSecret)) return;
	const store = useRollStore.getState();
	const before = store.results[rollId];
	store.setResult(mapped);
	// A releitura do histórico passa por applyFeed e não chega aqui.
	revealAppliedDamage(before, mapped, sceneId);
}

function acceptEntry(entry: TableFeedEntry, isCurrent?: () => boolean) {
	const sessionId = useRollStore.getState().sessionId;
	if (sessionId && entry.sessionId !== sessionId) return;
	useRollStore.getState().upsertEntry(entry);
	if (entry.kind === "roll") {
		if (primed && !knownRolls.has(entry.id)) playDiceAudio();
		knownRolls.add(entry.id);
		void attachResult(entry.id, entry.isSecret, entry.sceneId, isCurrent);
	}
}

export function subscribeFeed(
	campaignId: string,
	userId?: string | null,
): () => void {
	knownRolls.clear();
	primed = false;
	useRollStore
		.getState()
		.openFeed(userId ? feedSeenKey(campaignId, userId) : null);
	void loadFeed(campaignId);
	const client = getSupabase();
	if (!client) return () => {};
	let stopped = false;
	const isCurrent = () => !stopped;
	const catchup = postgresCatchup(() => {
		void loadFeed(campaignId, { recovering: true });
	});
	const channel = client
		.channel(`vtt-rolls:${campaignId}`)
		.on("system", {}, catchup.system)
		.on(
			"postgres_changes",
			{
				event: "*",
				schema: "public",
				table: "vtt_rolls",
				filter: `campaign_id=eq.${campaignId}`,
			},
			(payload) => {
				if (stopped) return;
				if (payload.eventType !== "INSERT" && payload.eventType !== "UPDATE")
					return;
				const entry = mapFeedEntry(payload.new);
				if (entry?.campaignId === campaignId) acceptEntry(entry, isCurrent);
			},
		)
		.subscribe(catchup.status);
	// Canal próprio, aberto só depois que a tabela respondeu: pedir uma tabela
	// que não existe derrubaria a assinatura inteira, junto com o feed público.
	let whisperChannel: ReturnType<typeof client.channel> | null = null;
	const whisperCatchup = postgresCatchup(() => {
		if (!stopped) void syncWhispers(campaignId);
	});
	const listenWhispers = () => {
		if (stopped || whisperChannel) return;
		if (useRollStore.getState().whispers !== "ready") return;
		whisperChannel = client
			.channel(`vtt-whispers:${campaignId}`)
			.on("system", {}, whisperCatchup.system)
			.on(
				"postgres_changes",
				{
					event: "INSERT",
					schema: "public",
					table: "vtt_whispers",
					filter: `campaign_id=eq.${campaignId}`,
				},
				(payload) => {
					if (stopped) return;
					const entry = mapFeedEntry(payload.new);
					if (entry?.kind === "whisper" && entry.campaignId === campaignId)
						acceptEntry(entry, isCurrent);
				},
			)
			.subscribe(whisperCatchup.status);
	};
	const unwatchWhispers = useRollStore.subscribe(listenWhispers);
	void loadMembers(campaignId, isCurrent);
	const unwatchTeam = useTeamRevision.subscribe((now, before) => {
		if (now.revisions[campaignId] !== before.revisions[campaignId])
			void loadMembers(campaignId, isCurrent);
	});
	const poll = window.setInterval(() => {
		void refreshIfSessionMoved(campaignId, isCurrent);
	}, POLL_MS);
	return () => {
		stopped = true;
		catchup.stop();
		whisperCatchup.stop();
		unwatchWhispers();
		unwatchTeam();
		loadRequest++;
		window.clearInterval(poll);
		void client.removeChannel(channel);
		if (whisperChannel) void client.removeChannel(whisperChannel);
	};
}

export async function rollOnTable(input: {
	campaignId: string;
	sceneId: string | null;
	formula: string;
	secret: boolean;
	characterId: string | null;
	/** Repetir a mesma chave devolve a mesma rolagem, sem rolar de novo. */
	clientKey?: string;
	/** Rótulo do cartão no chat ("Força", "Ataque"); até 80 caracteres. */
	label?: string | null;
	targetedDamage?: { sceneId: string; attackerId: string; targetId: string };
	targetedAttack?: {
		sceneId: string;
		attackerId: string;
		targetId: string;
		projectile?: NonNullable<TableRollResult["attackCheck"]>["projectile"];
		resolveLocalOutcome?: (
			total: number,
		) => TableRollResult["localAttackOutcome"];
	};
}): Promise<
	| {
			ok: true;
			total: number;
			rollId: string;
			secret: boolean;
			sharedAttack?: true;
			sharedProjectile?: true;
			/** Cada dado; ausente se o detalhe não pôde ser lido. */
			rolls?: number[];
	  }
	| { ok: false; message: string }
> {
	const parsed = tryParseDiceFormula(input.formula);
	if (!parsed) {
		return {
			ok: false,
			message: "Fórmula inválida. Use XdY+Z, por exemplo 2d6+3.",
		};
	}
	if (input.secret && !useVTTStore.getState().isGM) {
		return { ok: false, message: "Só o mestre pode rolar em segredo." };
	}
	const client = getSupabase();
	if (!client) return { ok: false, message: "Não foi possível rolar." };
	const args = {
		p_campaign_id: input.campaignId,
		p_scene_id: input.sceneId,
		p_formula: parsed.formula,
		p_secret: input.secret,
		p_label: input.label?.trim().slice(0, 80) || null,
		p_character_id: input.characterId,
	};
	// Bancos antigos gravam o rótulo e a ficha na linha que a mesa inteira lê.
	// Por eles, a rolagem secreta segue sem os dois.
	const legacyArgs = input.secret
		? { ...args, p_label: null, p_character_id: null }
		: args;
	const clientKey =
		input.clientKey ??
		(input.secret && (args.p_label || args.p_character_id)
			? crypto.randomUUID()
			: null);
	const rollOpen = async () => {
		if (!clientKey) return client.rpc("roll_dice", legacyArgs);
		const once = await client.rpc("roll_dice_once", {
			...args,
			p_client_key: clientKey,
		});
		return isMissingFunction(once.error)
			? client.rpc("roll_dice", legacyArgs)
			: once;
	};
	const targeted = input.targetedDamage ?? input.targetedAttack;
	let sharedAttack = Boolean(input.targetedAttack && !input.targetedDamage);
	const targetedArgs = targeted && {
		...args,
		p_scene_id: targeted.sceneId,
		p_attacker_id: targeted.attackerId,
		p_target_id: targeted.targetId,
	};
	let projectile = sharedAttack && input.targetedAttack?.projectile;
	let { data, error } = targetedArgs
		? await client.rpc(
				sharedAttack ? "roll_vtt_targeted_attack" : "roll_vtt_targeted_damage",
				{
					...targetedArgs,
					...(projectile === "spell"
						? { p_projectile_kind: projectile }
						: projectile && { p_projectile: projectile }),
				},
			)
		: await rollOpen();
	if (projectile && targetedArgs && error?.code === "PGRST202") {
		projectile = false;
		({ data, error } = await client.rpc(
			"roll_vtt_targeted_attack",
			targetedArgs,
		));
	}
	if (sharedAttack && error?.code === "PGRST202") {
		sharedAttack = false;
		({ data, error } = await rollOpen());
	}
	if (error) {
		return {
			ok: false,
			message: sendErrorText(error, "Não foi possível rolar."),
		};
	}
	const rolled = readRollRpc(data);
	if (!rolled) return { ok: false, message: "Não foi possível rolar." };
	if (viewerMaySeeResult(rolled.isSecret)) {
		const store = useRollStore.getState();
		const localAttackOutcome =
			projectile && !rolled.isSecret
				? input.targetedAttack?.resolveLocalOutcome?.(rolled.total)
				: undefined;
		const result = store.results[rolled.id] ?? {
			rollId: rolled.id,
			total: rolled.total,
			...(rolled.isSecret && {
				label: args.p_label ?? undefined,
				characterId: args.p_character_id ?? undefined,
			}),
			...(input.targetedDamage && {
				attackDamage: {
					targetId: input.targetedDamage.targetId,
					applied: false,
				},
			}),
			details: {
				formula: rolled.formula,
				count: parsed.count,
				faces: parsed.faces,
				modifier: parsed.modifier,
				rolls: [],
			},
		};
		store.setResult(
			localAttackOutcome ? { ...result, localAttackOutcome } : result,
		);
	}
	const { data: row, error: rowError } = await client
		.from("vtt_rolls")
		.select("*")
		.eq("id", rolled.id)
		.maybeSingle();
	const entry = rowError ? null : mapFeedEntry(row);
	if (entry) acceptEntry(entry);
	if (viewerMaySeeResult(rolled.isSecret))
		await attachResult(rolled.id, rolled.isSecret, input.sceneId);
	if (!useRollStore.getState().sessionId) {
		await loadFeed(input.campaignId, { quiet: true });
	}
	const rolls = useRollStore.getState().results[rolled.id]?.details.rolls;
	return {
		ok: true,
		total: rolled.total,
		...(rolls && rolls.length > 0 ? { rolls } : {}),
		rollId: rolled.id,
		secret: rolled.isSecret,
		...(sharedAttack && !rolled.isSecret && { sharedAttack: true as const }),
		...(projectile && !rolled.isSecret && { sharedProjectile: true as const }),
	};
}

export async function applyTargetedDamage(rollId: string) {
	const client = getSupabase();
	if (!client) throw new Error("Sem conexão para confirmar o dano.");
	const { data, error } = await client.rpc("apply_vtt_targeted_damage", {
		p_roll_id: rollId,
	});
	if (error) throw new Error(error.message);
	if (asRecord(data)?.applied !== true)
		throw new Error("A mesa não confirmou o dano.");
	const store = useRollStore.getState();
	const result = store.results[rollId];
	if (!result?.attackDamage) return;
	const applied = {
		...result,
		attackDamage: { ...result.attackDamage, applied: true },
	};
	store.setResult(applied);
	revealAppliedDamage(
		result,
		applied,
		store.entries.find(({ id }) => id === rollId)?.sceneId ?? null,
	);
}

type SendResult = { ok: true } | { ok: false; message: string };

/** Mostra a linha confirmada, mesmo que a leitura dela falhe logo depois. */
async function showSent(
	table: "vtt_rolls" | "vtt_whispers",
	id: string,
	sent: Omit<TableFeedEntry, "id" | "sessionId" | "createdAt">,
) {
	const client = getSupabase();
	if (!client) return;
	const { data: row } = await client
		.from(table)
		.select("*")
		.eq("id", id)
		.maybeSingle();
	const entry = mapFeedEntry(row);
	const sessionId = useRollStore.getState().sessionId;
	if (entry)
		acceptEntry({ ...entry, clientKey: entry.clientKey ?? sent.clientKey });
	else if (sessionId)
		acceptEntry({
			...sent,
			id,
			sessionId,
			createdAt: new Date().toISOString(),
		});
	if (!sessionId) await loadFeed(sent.campaignId, { quiet: true });
}

export async function postChat(input: {
	campaignId: string;
	sceneId: string | null;
	message: string;
	characterId: string | null;
	/** Repetir a mesma chave devolve a mesma mensagem. */
	clientKey?: string;
	authorId?: string;
}): Promise<SendResult> {
	const client = getSupabase();
	if (!client) return { ok: false, message: "Não foi possível enviar." };
	const args = {
		p_campaign_id: input.campaignId,
		p_scene_id: input.sceneId,
		p_message: input.message.trim(),
		p_character_id: input.characterId,
	};
	const once = input.clientKey
		? await client.rpc("post_table_message_once", {
				...args,
				p_client_key: input.clientKey,
			})
		: null;
	const { data, error } =
		once && !isMissingFunction(once.error)
			? once
			: await client.rpc("post_table_message", args);
	if (error || !data) {
		return {
			ok: false,
			message: sendErrorText(error, "Não foi possível enviar."),
		};
	}
	await showSent("vtt_rolls", data, {
		campaignId: input.campaignId,
		sceneId: input.sceneId,
		authorId: input.authorId ?? "",
		characterId: input.characterId,
		kind: "chat",
		formula: null,
		label: null,
		message: args.p_message,
		isSecret: false,
		clientKey: input.clientKey,
	});
	return { ok: true };
}

/**
 * Envia só por send_table_whisper. Não existe caminho alternativo: se a função
 * faltar ou falhar, o texto continua com quem escreveu.
 */
export async function sendWhisper(input: {
	campaignId: string;
	sceneId: string | null;
	message: string;
	characterId: string | null;
	recipientIds: readonly string[];
	clientKey: string;
	authorId: string;
}): Promise<SendResult> {
	const client = getSupabase();
	if (!client) return { ok: false, message: "Não foi possível enviar." };
	if (!input.recipientIds.length)
		return { ok: false, message: "Escolha quem vai receber o sussurro." };
	const message = input.message.trim();
	const { data, error } = await client.rpc("send_table_whisper", {
		p_client_key: input.clientKey,
		p_campaign_id: input.campaignId,
		p_scene_id: input.sceneId,
		p_recipient_ids: [...input.recipientIds],
		p_message: message,
		p_character_id: input.characterId,
	});
	if (isMissingFunction(error)) {
		useRollStore.getState().setWhispers("unavailable");
		return { ok: false, message: WHISPER_UNAVAILABLE_TEXT };
	}
	if (error || !data) {
		return {
			ok: false,
			message: sendErrorText(error, "Não foi possível enviar."),
		};
	}
	await showSent("vtt_whispers", data, {
		campaignId: input.campaignId,
		sceneId: input.sceneId,
		authorId: input.authorId,
		characterId: input.characterId,
		kind: "whisper",
		formula: null,
		label: null,
		message,
		isSecret: false,
		clientKey: input.clientKey,
		recipientIds: input.recipientIds,
	});
	return { ok: true };
}

/**
 * Envia, ou tenta de novo, um item da fila. O item guarda o próprio texto, os
 * destinatários e a chave, então o reenvio repete exatamente o mesmo pedido.
 */
export async function deliver(item: OutboxItem): Promise<void> {
	const store = useRollStore.getState();
	const { clientKey, campaignId, sceneId, authorId, characterId, content } =
		item;
	const known = store.outbox.find((i) => i.clientKey === clientKey);
	if (known?.status === "sending") return;
	store.putOutbox({ ...item, status: "sending", error: undefined });
	const base = { clientKey, campaignId, sceneId, characterId };
	let result: SendResult;
	try {
		result =
			content.kind === "roll"
				? await rollOnTable({ ...base, ...content })
				: content.kind === "whisper"
					? await sendWhisper({ ...base, ...content, authorId })
					: await postChat({ ...base, ...content, authorId });
	} catch {
		result = { ok: false, message: "Sem conexão com a mesa." };
	}
	const latest = useRollStore.getState();
	if (result.ok) {
		latest.removeOutbox(clientKey);
		return;
	}
	// A linha pode ter chegado pelo Realtime enquanto a resposta se perdia.
	if (latest.outbox.some((i) => i.clientKey === clientKey))
		latest.putOutbox({ ...item, status: "error", error: result.message });
}

export async function beginFeedSession(
	campaignId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
	const client = getSupabase();
	if (!client) return { ok: false, message: SESSION_FAILED_TEXT };
	ignoreSessionToast = true;
	try {
		const { data, error } = await client.rpc("start_feed_session", {
			p_campaign_id: campaignId,
		});
		if (error || !data) return { ok: false, message: SESSION_FAILED_TEXT };
		await loadFeed(campaignId, { quiet: true });
		return { ok: true };
	} catch {
		return { ok: false, message: SESSION_FAILED_TEXT };
	} finally {
		ignoreSessionToast = false;
	}
}
