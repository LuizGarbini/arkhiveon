import { showToast } from "@/components/ui/toast";
import type { Json } from "@/lib/database.types";
import { getSupabase } from "@/lib/supabase";
import { playDiceAudio } from "./audio";
import { tryParseDiceFormula } from "./dice";
import {
	type FeedSessionRow,
	SESSION_FAILED_TEXT,
	sessionToastText,
	trackSessionOrdinal,
} from "./feed-line";
import { postgresCatchup } from "./postgres-catchup";
import {
	type FeedSnapshot,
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

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	return value as Record<string, unknown>;
}

export function mapFeedEntry(value: unknown): TableFeedEntry | null {
	const row = asRecord(value);
	if (!row || typeof row.id !== "string") return null;
	if (row.kind !== "roll" && row.kind !== "chat") return null;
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
		kind: row.kind,
		formula: typeof row.formula === "string" ? row.formula : null,
		label: typeof row.label === "string" ? row.label : null,
		message: typeof row.message === "string" ? row.message : null,
		isSecret: row.is_secret === true,
		createdAt: row.created_at,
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

function notifySession(number: number | null) {
	if (ignoreSessionToast || number === null) return;
	if (useRollStore.getState().panelOpen) return;
	if (typeof window === "undefined" || typeof window.matchMedia !== "function")
		return;
	if (!window.matchMedia("(max-width: 639px)").matches) return;
	showToast("info", { title: sessionToastText(number) });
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
			notifySession(ordinal.number);
		}
	} catch {
		if (requestId !== loadRequest) return;
		if (!hadReady) useRollStore.getState().setStatus("error");
	}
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
	useRollStore.getState().setResult(mapped);
}

function acceptEntry(entry: TableFeedEntry, isCurrent?: () => boolean) {
	const sessionId = useRollStore.getState().sessionId;
	if (sessionId && entry.sessionId !== sessionId) return;
	useRollStore.getState().upsertEntry(entry);
	if (entry.kind === "roll") {
		if (primed && !knownRolls.has(entry.id)) playDiceAudio();
		knownRolls.add(entry.id);
		void attachResult(entry.id, entry.isSecret, isCurrent);
	}
}

export function subscribeFeed(campaignId: string): () => void {
	knownRolls.clear();
	primed = false;
	useRollStore.getState().setStatus("loading");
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
	const poll = window.setInterval(() => {
		void refreshIfSessionMoved(campaignId, isCurrent);
	}, POLL_MS);
	return () => {
		stopped = true;
		catchup.stop();
		loadRequest++;
		window.clearInterval(poll);
		void client.removeChannel(channel);
	};
}

export async function rollOnTable(input: {
	campaignId: string;
	sceneId: string | null;
	formula: string;
	secret: boolean;
	characterId: string | null;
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
		: await client.rpc("roll_dice", args);
	if (projectile && targetedArgs && error?.code === "PGRST202") {
		projectile = false;
		({ data, error } = await client.rpc(
			"roll_vtt_targeted_attack",
			targetedArgs,
		));
	}
	if (sharedAttack && error?.code === "PGRST202") {
		sharedAttack = false;
		({ data, error } = await client.rpc("roll_dice", args));
	}
	if (error) {
		return { ok: false, message: error.message || "Não foi possível rolar." };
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
		await attachResult(rolled.id, rolled.isSecret);
	if (!useRollStore.getState().sessionId) {
		await loadFeed(input.campaignId, { quiet: true });
	}
	return {
		ok: true,
		total: rolled.total,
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
	if (result?.attackDamage)
		store.setResult({
			...result,
			attackDamage: { ...result.attackDamage, applied: true },
		});
}

export async function postChat(input: {
	campaignId: string;
	sceneId: string | null;
	message: string;
	characterId: string | null;
}): Promise<{ ok: true } | { ok: false; message: string }> {
	const client = getSupabase();
	if (!client) return { ok: false, message: "Não foi possível enviar." };
	const { data, error } = await client.rpc("post_table_message", {
		p_campaign_id: input.campaignId,
		p_scene_id: input.sceneId,
		p_message: input.message.trim(),
		p_character_id: input.characterId,
	});
	if (error || !data) {
		return {
			ok: false,
			message: error?.message || "Não foi possível enviar.",
		};
	}
	const { data: row } = await client
		.from("vtt_rolls")
		.select("*")
		.eq("id", data)
		.maybeSingle();
	const entry = mapFeedEntry(row);
	if (entry) acceptEntry(entry);
	if (!useRollStore.getState().sessionId) {
		await loadFeed(input.campaignId, { quiet: true });
	}
	return { ok: true };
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
