import { getSupabase } from "@/lib/supabase";
import { type Combatant, nextTurn } from "./combat";
import {
	currentTurnSkip,
	isMissingCombatId,
	selectOrderedCombatants,
	useCombatStore,
} from "./combat-store";
import { isHeroToken } from "./fallen";
import type { VTTToken } from "./types";
import { useVTTStore } from "./vtt-store";

let loadRequest = 0;

/** Tabela ou coluna do combate ainda não está no schema. */
export function isMissingCombatTable(
	error: { code?: string; message?: string } | null | undefined,
): boolean {
	if (!error) return false;
	if (
		error.code === "42P01" ||
		error.code === "PGRST205" ||
		error.code === "42703" ||
		error.code === "PGRST204"
	) {
		return true;
	}
	const message = error.message ?? "";
	return (
		/vtt_combatants|combat_round|combat_turn_id/.test(message) &&
		/exist|schema cache|column/i.test(message)
	);
}

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	return value as Record<string, unknown>;
}

function combatantFrom(value: unknown): Combatant | null {
	const row = asRecord(value);
	if (!row) return null;
	if (typeof row.id !== "string" || typeof row.token_id !== "string")
		return null;
	if (typeof row.sort_key !== "number") return null;
	return {
		id: row.id,
		tokenId: row.token_id,
		initiative: typeof row.initiative === "number" ? row.initiative : null,
		dex: typeof row.dex === "number" ? row.dex : null,
		sortKey: row.sort_key,
	};
}

function idFrom(value: unknown): string | null {
	const row = asRecord(value);
	return row && typeof row.id === "string" ? row.id : null;
}

function turnFrom(value: unknown): {
	round: number | null;
	turnId: string | null;
	combatId: string | null;
} | null {
	const row = asRecord(value);
	if (!row) return null;
	if (!("combat_round" in row) && !("combat_turn_id" in row)) return null;
	return {
		round: typeof row.combat_round === "number" ? row.combat_round : null,
		turnId: typeof row.combat_turn_id === "string" ? row.combat_turn_id : null,
		combatId: typeof row.combat_id === "string" ? row.combat_id : null,
	};
}

/** Busca a fila e a vez. Não zera a cena: quem chama é que prepara o loading. */
export async function loadCombat(sceneId: string): Promise<void> {
	const started = useCombatStore.getState();
	if (started.sceneId !== sceneId || started.busy) return;
	const requestId = ++loadRequest;
	const client = getSupabase();
	if (!client) {
		started.setStatus("error");
		return;
	}
	const hadReady = started.status === "ready";
	try {
		const [combatantsRes, sceneWithMovement] = await Promise.all([
			client
				.from("vtt_combatants")
				.select("id, scene_id, token_id, initiative, dex, sort_key")
				.eq("scene_id", sceneId),
			client
				.from("vtt_scenes")
				.select("combat_round, combat_turn_id, combat_id")
				.eq("id", sceneId)
				.maybeSingle(),
		]);
		if (requestId !== loadRequest) return;
		const sceneRes = isMissingCombatId(sceneWithMovement.error)
			? await client
					.from("vtt_scenes")
					.select("combat_round, combat_turn_id")
					.eq("id", sceneId)
					.maybeSingle()
			: sceneWithMovement;
		if (requestId !== loadRequest) return;
		const now = useCombatStore.getState();
		// Um evento ao vivo ou uma gravação local pode ter chegado durante a leitura.
		if (
			now.sceneId !== sceneId ||
			now.busy ||
			now.combatants !== started.combatants ||
			now.round !== started.round ||
			now.turnId !== started.turnId ||
			now.combatId !== started.combatId
		)
			return;
		if (
			isMissingCombatTable(combatantsRes.error) ||
			isMissingCombatTable(sceneRes.error)
		) {
			now.setUnavailable();
			return;
		}
		if (combatantsRes.error || sceneRes.error) {
			if (!hadReady) now.setStatus("error");
			return;
		}
		const combatants = (combatantsRes.data ?? [])
			.map((row) => combatantFrom(row))
			.filter((row): row is Combatant => row !== null);
		const turn = turnFrom(sceneRes.data) ?? {
			round: null,
			turnId: null,
			combatId: null,
		};
		now.applyLoaded(
			sceneId,
			combatants,
			turn.round,
			turn.turnId,
			turn.combatId,
		);
	} catch {
		if (requestId !== loadRequest) return;
		const now = useCombatStore.getState();
		if (now.sceneId === sceneId && !now.busy && !hadReady)
			now.setStatus("error");
	}
}

export async function finishPlayerTurn(
	sceneId: string,
	combatId: string,
	round: number,
	turnId: string,
): Promise<boolean> {
	const client = getSupabase();
	if (!client) return false;
	const { data, error } = await client.rpc("vtt_player_end_turn", {
		p_scene_id: sceneId,
		p_combat_id: combatId,
		p_round: round,
		p_turn_id: turnId,
	});
	if (error) return false;
	await loadCombat(sceneId);
	return data === true;
}

/**
 * O jogador encerra a vez pelo banco, que segue a ordem sem olhar os PV. Se ela
 * caiu num inimigo derrotado, a mesa do mestre passa adiante. A gravação confere
 * a vez esperada, então duas telas de mestre não pulam duas vezes.
 */
function passDefeated(before: ReturnType<typeof useCombatStore.getState>) {
	const now = useCombatStore.getState();
	const skip = currentTurnSkip();
	if (!skip || before.round === null || now.turnId === before.turnId) return;
	const board = useVTTStore.getState();
	const rows = selectOrderedCombatants(now);
	const from = rows.find(({ id }) => id === before.turnId);
	const to = rows.find(({ id }) => id === now.turnId);
	const player = board.tokens.find(({ id }) => id === from?.tokenId);
	if (
		!board.isGM ||
		!to ||
		!player ||
		!isHeroToken(player) ||
		!skip(to) ||
		nextTurn(before, rows).turnId !== to.id
	)
		return;
	void now.next();
}

function visibleInScene(token: VTTToken, sceneId: string): boolean {
	return (
		token.sceneId === sceneId && token.layer === "token" && !token.isHidden
	);
}

/** O jogador relê a iniciativa ao entrar, reconectar ou descobrir um token. */
export function subscribeCombat(sceneId: string): () => void {
	const store = useCombatStore.getState();
	store.prepareScene(sceneId);
	const client = getSupabase();
	if (!client) {
		store.setStatus("error");
		return () => {};
	}

	let stopped = false;
	let refreshing = false;
	let needsRefresh = false;
	function refresh() {
		const combat = useCombatStore.getState();
		if (stopped || combat.sceneId !== sceneId) return;
		needsRefresh = true;
		if (refreshing || combat.busy) return;
		needsRefresh = false;
		refreshing = true;
		void loadCombat(sceneId).finally(() => {
			refreshing = false;
			if (needsRefresh) refresh();
		});
	}
	function reconcileAfterEvent() {
		const combat = useCombatStore.getState();
		if (refreshing || combat.busy || combat.status !== "ready") refresh();
	}

	// A aba pode ser suspensa sem que o canal emita outro SUBSCRIBED.
	function resume() {
		if (document.hidden || navigator.onLine === false) return;
		refresh();
	}
	window.addEventListener("online", resume);
	document.addEventListener("visibilitychange", resume);

	const stopCombat = useCombatStore.subscribe((now, previous) => {
		if (needsRefresh && previous.busy && !now.busy) refresh();
	});
	const stopBoard = useVTTStore.subscribe((now, previous) => {
		if (
			now.isGM ||
			now.activeSceneId !== sceneId ||
			now.tokens === previous.tokens
		)
			return;
		// O evento chegou pela tabela de tokens. O combatente já existia antes
		// de o jogador ter permissão para consultá-lo.
		const previousVisible = new Set(
			previous.tokens
				.filter((token) => visibleInScene(token, sceneId))
				.map((token) => token.id),
		);
		if (
			now.tokens.some(
				(token) =>
					visibleInScene(token, sceneId) && !previousVisible.has(token.id),
			)
		)
			refresh();
	});
	refresh();
	const channel = client
		.channel(`vtt-combat:${sceneId}`)
		.on(
			"postgres_changes",
			{
				event: "*",
				schema: "public",
				table: "vtt_combatants",
				filter: `scene_id=eq.${sceneId}`,
			},
			(payload) => {
				if (stopped || useCombatStore.getState().sceneId !== sceneId) return;
				const kind = payload.eventType;
				if (kind !== "INSERT" && kind !== "UPDATE" && kind !== "DELETE") return;
				useCombatStore
					.getState()
					.applyRemoteCombatant(
						kind,
						kind === "DELETE" ? null : combatantFrom(payload.new),
						idFrom(kind === "DELETE" ? payload.old : payload.new),
					);
				reconcileAfterEvent();
			},
		)
		.on(
			"postgres_changes",
			{
				event: "UPDATE",
				schema: "public",
				table: "vtt_scenes",
				filter: `id=eq.${sceneId}`,
			},
			(payload) => {
				if (stopped) return;
				const turn = turnFrom(payload.new);
				if (!turn) return;
				const before = useCombatStore.getState();
				before.applyRemoteTurn(sceneId, turn.round, turn.turnId, turn.combatId);
				passDefeated(before);
				reconcileAfterEvent();
			},
		)
		.on("system", {}, (message: { extension?: string; status?: string }) => {
			// O Postgres Changes pode ficar pronto depois do join do canal.
			if (message.extension === "postgres_changes" && message.status === "ok")
				refresh();
		})
		.subscribe((status) => {
			if (status === "SUBSCRIBED") refresh();
		});
	return () => {
		stopped = true;
		window.removeEventListener("online", resume);
		document.removeEventListener("visibilitychange", resume);
		stopBoard();
		stopCombat();
		void client.removeChannel(channel);
	};
}
