import { create } from "zustand";
import { showToast } from "@/components/ui/toast";
import { computeEffectiveStats } from "@/core/rules";
import type { Database } from "@/lib/database.types";
import { ordemInitiative } from "@/lib/ordem/skills";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import {
	type Combatant,
	type CombatTurn,
	type InitiativeSheet,
	initiativeSource,
	isValidInitiative,
	NO_COMBAT,
	nextTurn,
	previousTurn,
	resolveInitiative,
	rollAllInitiative,
	sharesInitiativeRank,
	sortCombatants,
	startCombat,
	type TurnSkip,
	turnRingTokenId,
	setInitiative as withInitiative,
} from "./combat";
import { defeatedCombatant } from "./fallen";
import { rollOnTable } from "./feed-sync";
import { type KeepPool, keepLabel, keptIndex } from "./keep-roll";
import { tokenCharacter } from "./token-character";
import type { VTTToken } from "./types";
import { useVTTStore } from "./vtt-store";

export const COMBAT_UNAVAILABLE_LABEL =
	"O combate chega quando a atualização do banco for aplicada";

const SAVE_TOAST = {
	title: "Não foi possível salvar o combate",
	description: "A ordem voltou ao que estava.",
} as const;

export type CombatStatus =
	| "idle"
	| "loading"
	| "ready"
	| "error"
	| "unavailable";

type CombatantInsert = Database["public"]["Tables"]["vtt_combatants"]["Insert"];
type SceneCombatUpdate = Pick<
	Database["public"]["Tables"]["vtt_scenes"]["Update"],
	"combat_round" | "combat_turn_id"
>;

interface Snapshot {
	sceneId: string | null;
	combatants: Combatant[];
	round: number | null;
	turnId: string | null;
	combatId: string | null;
}

export interface CombatState {
	sceneId: string | null;
	combatants: Combatant[];
	round: number | null;
	turnId: string | null;
	combatId: string | null;
	status: CombatStatus;
	panelOpen: boolean;
	followTurns: boolean;
	toggleFollowTurns: () => void;
	/** Inimigo com 0 PV não recebe a vez. Preferência do mestre neste aparelho. */
	skipDefeated: boolean;
	toggleSkipDefeated: () => void;
	busy: boolean;
	togglePanel: () => void;
	setPanelOpen: (open: boolean) => void;
	prepareScene: (sceneId: string) => void;
	setStatus: (status: CombatStatus) => void;
	setUnavailable: () => void;
	applyLoaded: (
		sceneId: string,
		combatants: Combatant[],
		round: number | null,
		turnId: string | null,
		combatId?: string | null,
	) => void;
	applyRemoteCombatant: (
		kind: "INSERT" | "UPDATE" | "DELETE",
		combatant: Combatant | null,
		id: string | null,
	) => void;
	applyRemoteTurn: (
		sceneId: string,
		round: number | null,
		turnId: string | null,
		combatId?: string | null,
	) => void;
	addSelected: (
		mode?: "sheet" | "roll",
		rng?: () => number,
	) => Promise<boolean>;
	addTokens: (
		tokenIds: readonly string[],
		mode?: "sheet" | "roll",
		rng?: () => number,
	) => Promise<boolean>;
	removeCombatant: (id: string) => Promise<boolean>;
	setInitiative: (id: string, value: number | null) => Promise<boolean>;
	reorder: (fromId: string, toId: string) => Promise<boolean>;
	start: () => Promise<boolean>;
	next: () => Promise<boolean>;
	previous: () => Promise<boolean>;
	end: () => Promise<boolean>;
}

const SKIP_KEY = "arkhiveon-vtt-skip-defeated";

let orderedCache: {
	source: readonly Combatant[];
	ordered: Combatant[];
} | null = null;

/** Ordem canônica. A mesma lista de combatentes devolve a mesma referência. */
export function selectOrderedCombatants(state: {
	combatants: readonly Combatant[];
}): Combatant[] {
	if (orderedCache && orderedCache.source === state.combatants) {
		return orderedCache.ordered;
	}
	const ordered = sortCombatants(state.combatants);
	orderedCache = { source: state.combatants, ordered };
	return ordered;
}

/** Token do anel, lido na hora de desenhar (não no render do React). */
export function currentTurnRingTokenId(): string | null {
	const combat = useCombatStore.getState();
	if (combat.status !== "ready" || combat.round === null) return null;
	const vtt = useVTTStore.getState();
	const visible = new Set<string>();
	for (const token of vtt.tokens) {
		if (token.layer !== "gm" && !token.isHidden) visible.add(token.id);
	}
	return turnRingTokenId(
		{ round: combat.round, turnId: combat.turnId },
		sortCombatants(combat.combatants),
		visible,
		vtt.isGM,
	);
}

/** A ordem manual só desempata combatentes com a mesma iniciativa e Destreza. */
export function moveSortKey(
	combatants: readonly Combatant[],
	fromId: string,
	toId: string,
): Combatant[] | null {
	if (fromId === toId) return null;
	const ordered = sortCombatants(combatants);
	const source = ordered.find(({ id }) => id === fromId);
	const destination = ordered.find(({ id }) => id === toId);
	if (!source || !sharesInitiativeRank(source, destination)) return null;

	const tied = ordered.filter((row) => sharesInitiativeRank(source, row));
	const start = ordered.indexOf(tied[0]);
	const keys = tied.map(({ sortKey }) => sortKey);
	const hasUniqueKeys = new Set(keys).size === keys.length;
	const from = tied.indexOf(source);
	const to = tied.findIndex(({ id }) => id === toId);
	tied.splice(from, 1);
	tied.splice(to, 0, source);
	ordered.splice(
		start,
		tied.length,
		...tied.map((row, index) => {
			const sortKey = hasUniqueKeys ? keys[index] : index;
			return row.sortKey === sortKey ? row : { ...row, sortKey };
		}),
	);
	return ordered;
}

function snapshot(state: CombatState): Snapshot {
	return {
		sceneId: state.sceneId,
		combatants: state.combatants,
		round: state.round,
		turnId: state.turnId,
		combatId: state.combatId,
	};
}

function canWrite(): boolean {
	const state = useCombatStore.getState();
	const board = useVTTStore.getState();
	return (
		state.status === "ready" &&
		!state.busy &&
		state.sceneId !== null &&
		state.sceneId === board.activeSceneId &&
		board.isGM
	);
}

export function isMissingCombatId(
	error: { code?: string; message?: string } | null,
) {
	return (
		(error?.code === "42703" || error?.code === "PGRST204") &&
		/\bcombat_id\b/.test(error.message ?? "")
	);
}

function savedCount(
	error: { message?: string } | null,
	data: readonly { id: string }[] | null,
	expected: number,
): boolean {
	return !error && (data?.length ?? 0) === expected;
}

function toInsert(sceneId: string, combatant: Combatant): CombatantInsert {
	return {
		id: combatant.id,
		scene_id: sceneId,
		token_id: combatant.tokenId,
		initiative: combatant.initiative,
		dex: combatant.dex,
		sort_key: combatant.sortKey,
	};
}

function sheetFor(tokenId: string): InitiativeSheet | null {
	const character = tokenCharacter(tokenId);
	if (!character) return null;
	if (character.system === "ordem") {
		// O desempate usa a Agilidade no lugar da Destreza.
		const { pool, bonus, agility } = ordemInitiative(character);
		return { pool, poolBonus: bonus, dexterity: agility };
	}
	// Com os itens equipados (anel de iniciativa, luvas de Destreza…). Fora do
	// D&D 5e não há vínculo de itens e o resultado é o valor salvo.
	const items = useRPGStore.getState().items ?? [];
	const effective = computeEffectiveStats(
		character,
		new Map(items.map((item) => [item.id, item])),
	);
	const initiative =
		effective.initiative.source === "items"
			? effective.initiative.total
			: character.initiative;
	const dexterity = effective.abilities.dexterity.total;
	return {
		initiative:
			typeof initiative === "number" && Number.isFinite(initiative)
				? initiative
				: null,
		dexterity:
			typeof dexterity === "number" && Number.isFinite(dexterity)
				? dexterity
				: null,
	};
}

async function commit(
	prev: Snapshot,
	apply: (() => void) | null,
	persist: () => Promise<boolean>,
): Promise<boolean> {
	if (!canWrite()) return false;
	useCombatStore.setState({ busy: true });
	apply?.();
	let ok = false;
	try {
		ok = await persist();
	} catch {
		ok = false;
	}
	const now = useCombatStore.getState();
	if (now.sceneId !== prev.sceneId) {
		useCombatStore.setState({ busy: false });
		return false;
	}
	if (!ok) {
		useCombatStore.setState({
			combatants: prev.combatants,
			round: prev.round,
			turnId: prev.turnId,
			combatId: prev.combatId,
			busy: false,
		});
		showToast("error", SAVE_TOAST);
		return false;
	}
	useCombatStore.setState({ busy: false });
	return true;
}

async function writeTurn(turn: CombatTurn): Promise<boolean> {
	const state = useCombatStore.getState();
	const sceneId = state.sceneId;
	if (!sceneId) return false;
	if (state.round === turn.round && state.turnId === turn.turnId) return true;
	const prev = snapshot(state);
	const patch: SceneCombatUpdate = {
		combat_round: turn.round,
		combat_turn_id: turn.turnId,
	};
	let changedRemotely = false;
	const saved = await commit(
		prev,
		() => {
			useCombatStore.setState({
				round: turn.round,
				turnId: turn.turnId,
				combatId: turn.round === null ? null : state.combatId,
			});
		},
		async () => {
			const client = getSupabase();
			if (!client) return false;
			const expectedTurn = () => {
				let query = client.from("vtt_scenes").update(patch).eq("id", sceneId);
				query =
					prev.round === null
						? query.is("combat_round", null)
						: query.eq("combat_round", prev.round);
				query =
					prev.turnId === null
						? query.is("combat_turn_id", null)
						: query.eq("combat_turn_id", prev.turnId);
				return query;
			};
			let query = expectedTurn();
			if (prev.combatId) query = query.eq("combat_id", prev.combatId);
			const { data, error } = await query.select("id, combat_id");
			if (savedCount(error, data, 1)) {
				if (useCombatStore.getState().sceneId === sceneId)
					useCombatStore.setState({ combatId: data?.[0]?.combat_id ?? null });
				return true;
			}

			const legacy = isMissingCombatId(error);
			if (legacy) {
				const response = await expectedTurn().select("id");
				if (savedCount(response.error, response.data, 1)) return true;
				if (response.error) return false;
			} else if (error) {
				return false;
			}
			// Memorize a vez gravada quando outro participante agiu primeiro.
			const scenes = client.from("vtt_scenes");
			const current = legacy
				? await scenes
						.select("combat_round, combat_turn_id")
						.eq("id", sceneId)
						.maybeSingle()
				: await scenes
						.select("combat_round, combat_turn_id, combat_id")
						.eq("id", sceneId)
						.maybeSingle();
			if (current.error || !current.data) return false;
			if (useCombatStore.getState().sceneId === sceneId) {
				useCombatStore.setState({
					round: current.data.combat_round,
					turnId: current.data.combat_turn_id,
					combatId:
						"combat_id" in current.data &&
						typeof current.data.combat_id === "string"
							? current.data.combat_id
							: null,
				});
			}
			changedRemotely = true;
			return true;
		},
	);
	return saved && !changedRemotely;
}

interface PoolToken {
	token: VTTToken;
	pool: KeepPool;
	mod: number;
	dex: number | null;
}

/** Rola na mesa quando os jogadores veem a peça; `null` = o mestre digita. */
async function rollPoolInitiative(
	sceneId: string,
	{ token, pool, mod }: PoolToken,
	rng: () => number,
): Promise<{ ok: boolean; initiative: number | null }> {
	const scene = useVTTStore.getState().scenes.find(({ id }) => id === sceneId);
	const campaignId = useRPGStore.getState().activeCampaignId;
	if (!campaignId || !scene?.isActive || token.isHidden || token.layer === "gm")
		return {
			ok: true,
			initiative: resolveInitiative({ kind: "pool", pool, mod }, rng),
		};
	const signed = mod === 0 ? "" : mod > 0 ? `+${mod}` : String(mod);
	const rolled = await rollOnTable({
		campaignId,
		sceneId,
		formula: `${pool.count}d20${signed}`,
		secret: false,
		characterId: null,
		label: keepLabel(`Iniciativa · ${token.name}`, pool),
	});
	if (!rolled.ok) return { ok: false, initiative: null };
	if (pool.count === 1) return { ok: true, initiative: rolled.total };
	const index = keptIndex(rolled.rolls, pool);
	const face = index === null ? undefined : rolled.rolls?.[index];
	return { ok: true, initiative: face === undefined ? null : face + mod };
}

function addPoolTokens(
	sceneId: string,
	entries: readonly PoolToken[],
	rng: () => number,
): Promise<boolean> {
	const prev = snapshot(useCombatStore.getState());
	return commit(prev, null, async () => {
		const client = getSupabase();
		if (!client) return false;
		const results = await Promise.all(
			entries.map((entry) => rollPoolInitiative(sceneId, entry, rng)),
		);
		if (results.some(({ ok }) => !ok)) return false;
		const first =
			prev.combatants.reduce((max, c) => Math.max(max, c.sortKey), -1) + 1;
		const added = entries.map(
			({ token, dex }, index): Combatant => ({
				id: crypto.randomUUID(),
				tokenId: token.id,
				initiative: results[index].initiative,
				dex,
				sortKey: first + index,
			}),
		);
		const { data, error } = await client
			.from("vtt_combatants")
			.insert(added.map((c) => toInsert(sceneId, c)))
			.select("id");
		if (!savedCount(error, data, added.length)) return false;
		const current = useCombatStore.getState();
		if (current.sceneId === sceneId) {
			const saved = new Set(added.map(({ tokenId }) => tokenId));
			useCombatStore.setState({
				combatants: [
					...current.combatants.filter((c) => !saved.has(c.tokenId)),
					...added,
				],
			});
		}
		return true;
	});
}

function tokensToAdd(
	state: CombatState,
	tokenIds: readonly string[],
): VTTToken[] {
	const sceneId = state.sceneId;
	if (!sceneId) return [];
	const vtt = useVTTStore.getState();
	const have = new Set(state.combatants.map((c) => c.tokenId));
	const picked: VTTToken[] = [];
	for (const id of tokenIds) {
		const token = vtt.tokens.find((t) => t.id === id);
		if (
			!token ||
			token.sceneId !== sceneId ||
			token.layer === "map" ||
			have.has(id)
		)
			continue;
		picked.push(token);
		have.add(id);
	}
	return picked;
}

const initial = {
	sceneId: null,
	combatants: [] as Combatant[],
	round: null,
	turnId: null,
	combatId: null,
	status: "idle" as CombatStatus,
	panelOpen: false,
	followTurns: false,
	skipDefeated: readSkipDefeated(),
	busy: false,
};

function readSkipDefeated(): boolean {
	try {
		return localStorage.getItem(SKIP_KEY) !== "0";
	} catch {
		return true;
	}
}

/** Quem a vez pula agora, ou nada quando o mestre preferiu não pular. */
export function currentTurnSkip(): TurnSkip | undefined {
	return useCombatStore.getState().skipDefeated ? defeatedCombatant : undefined;
}

export const useCombatStore = create<CombatState>((set, get) => ({
	...initial,
	toggleFollowTurns: () => set({ followTurns: !get().followTurns }),
	toggleSkipDefeated: () => {
		const skipDefeated = !get().skipDefeated;
		set({ skipDefeated });
		try {
			localStorage.setItem(SKIP_KEY, skipDefeated ? "1" : "0");
		} catch {
			// Sem armazenamento, a escolha vale até recarregar.
		}
	},
	togglePanel: () => set({ panelOpen: !get().panelOpen }),
	setPanelOpen: (open) => set({ panelOpen: open }),
	prepareScene: (sceneId) => {
		orderedCache = null;
		set({
			sceneId,
			combatants: [],
			round: null,
			turnId: null,
			combatId: null,
			status: "loading",
			busy: false,
		});
	},
	setStatus: (status) => set({ status }),
	setUnavailable: () =>
		set({
			status: "unavailable",
			combatants: [],
			round: null,
			turnId: null,
			combatId: null,
			busy: false,
		}),
	applyLoaded: (sceneId, combatants, round, turnId, combatId = null) => {
		const state = get();
		if (state.sceneId !== sceneId || state.busy) return;
		set({ combatants, round, turnId, combatId, status: "ready" });
	},
	applyRemoteCombatant: (kind, combatant, id) => {
		const state = get();
		if (state.busy || state.status !== "ready") return;
		if (kind === "DELETE") {
			if (!id) return;
			set({ combatants: state.combatants.filter((c) => c.id !== id) });
			return;
		}
		if (!combatant) return;
		const index = state.combatants.findIndex((c) => c.id === combatant.id);
		if (index < 0) {
			set({ combatants: [...state.combatants, combatant] });
			return;
		}
		const next = state.combatants.slice();
		next[index] = combatant;
		set({ combatants: next });
	},
	applyRemoteTurn: (sceneId, round, turnId, combatId = null) => {
		const state = get();
		if (state.sceneId !== sceneId || state.busy || state.status !== "ready")
			return;
		if (
			state.round === round &&
			state.turnId === turnId &&
			state.combatId === combatId
		)
			return;
		set({ round, turnId, combatId });
	},
	addSelected: (mode, rng) =>
		get().addTokens(useVTTStore.getState().selectedTokenIds, mode, rng),
	addTokens: async (tokenIds, mode = "sheet", rng = Math.random) => {
		if (!canWrite()) return false;
		const state = get();
		const sceneId = state.sceneId;
		if (!sceneId) return false;
		const picked = tokensToAdd(state, tokenIds);
		if (picked.length === 0) return false;
		const prev = snapshot(state);
		if (mode === "roll") {
			// O banco só rola 1d20. Quem rola vários e fica com um vai à parte.
			const pools: PoolToken[] = [];
			const single: VTTToken[] = [];
			for (const token of picked) {
				const sheet = sheetFor(token.id);
				const source = initiativeSource(sheet);
				if (source.kind === "pool")
					pools.push({
						token,
						pool: source.pool,
						mod: source.mod,
						dex: sheet?.dexterity ?? null,
					});
				else single.push(token);
			}
			if (pools.length > 0) {
				const saved = await addPoolTokens(sceneId, pools, rng);
				if (!saved || single.length === 0) return saved;
				return get().addTokens(
					single.map(({ id }) => id),
					mode,
					rng,
				);
			}
			const tokens = picked.map(({ id }) => {
				const sheet = sheetFor(id);
				const source = initiativeSource(sheet);
				return {
					token_id: id,
					modifier:
						source.kind === "sheet"
							? source.value
							: source.kind === "roll"
								? source.mod
								: 0,
					dex: sheet?.dexterity ?? null,
				};
			});
			return commit(prev, null, async () => {
				const client = getSupabase();
				if (!client) return false;
				const { data, error } = await client.rpc("vtt_roll_initiative", {
					p_scene_id: sceneId,
					p_tokens: tokens,
				});
				if (error || !data || data.length !== tokens.length) return false;
				const current = get();
				if (current.sceneId === sceneId) {
					const savedTokens = new Set(data.map((row) => row.token_id));
					set({
						combatants: [
							...current.combatants.filter(
								(row) => !savedTokens.has(row.tokenId),
							),
							...data.map((row) => ({
								id: row.id,
								tokenId: row.token_id,
								initiative: row.initiative,
								dex: row.dex,
								sortKey: row.sort_key,
							})),
						],
					});
				}
				return true;
			});
		}
		let sort = state.combatants.reduce(
			(max, c) => Math.max(max, c.sortKey),
			-1,
		);
		const drafted: Combatant[] = picked.map((token) => ({
			id: crypto.randomUUID(),
			tokenId: token.id,
			initiative: null,
			dex: null,
			sortKey: ++sort,
		}));
		const rolled = rollAllInitiative(drafted, sheetFor, rng);
		return commit(
			prev,
			() => {
				const current = get().combatants;
				set({ combatants: [...current, ...rolled] });
			},
			async () => {
				const client = getSupabase();
				if (!client) return false;
				const { data, error } = await client
					.from("vtt_combatants")
					.insert(rolled.map((c) => toInsert(sceneId, c)))
					.select("id");
				return savedCount(error, data, rolled.length);
			},
		);
	},
	removeCombatant: async (id) => {
		if (!canWrite()) return false;
		const state = get();
		const sceneId = state.sceneId;
		if (!sceneId || !state.combatants.some((combatant) => combatant.id === id))
			return false;

		const prev = snapshot(state);
		const combatants = state.combatants.filter(
			(combatant) => combatant.id !== id,
		);
		const current = { round: state.round, turnId: state.turnId };
		const turn =
			combatants.length === 0
				? NO_COMBAT
				: state.turnId === id
					? nextTurn(current, selectOrderedCombatants(state), currentTurnSkip())
					: current;

		return commit(
			prev,
			() => set({ combatants, ...turn }),
			async () => {
				const client = getSupabase();
				if (!client) return false;
				const { data, error } = await client.rpc("vtt_remove_combatant", {
					p_scene_id: sceneId,
					p_combatant_id: id,
				});
				const saved = data?.[0];
				if (error || !saved) return false;
				if (get().sceneId === sceneId)
					set({
						round: saved.round,
						turnId: saved.turn_id,
						combatId: saved.round === null ? null : get().combatId,
					});
				return true;
			},
		);
	},
	setInitiative: async (id, value) => {
		if (!canWrite()) return false;
		if (
			value !== null &&
			(!Number.isInteger(value) || !isValidInitiative(value))
		) {
			return false;
		}
		const state = get();
		const sceneId = state.sceneId;
		if (!sceneId) return false;
		const next = withInitiative(state.combatants, id, value);
		if (next === state.combatants) return true;
		const prev = snapshot(state);
		return commit(
			prev,
			() => set({ combatants: next.slice() }),
			async () => {
				const client = getSupabase();
				if (!client) return false;
				const { data, error } = await client
					.from("vtt_combatants")
					.update({ initiative: value })
					.eq("id", id)
					.select("id");
				return savedCount(error, data, 1);
			},
		);
	},
	reorder: async (fromId, toId) => {
		if (!canWrite()) return false;
		const state = get();
		const sceneId = state.sceneId;
		if (!sceneId) return false;
		const next = moveSortKey(state.combatants, fromId, toId);
		if (!next) return false;
		const prevKey = new Map(state.combatants.map((c) => [c.id, c.sortKey]));
		const changed = next.filter((c) => prevKey.get(c.id) !== c.sortKey);
		if (changed.length === 0) return false;
		const prev = snapshot(state);
		return commit(
			prev,
			() => set({ combatants: next }),
			async () => {
				const client = getSupabase();
				if (!client) return false;
				const { data, error } = await client
					.from("vtt_combatants")
					.upsert(changed.map((c) => toInsert(sceneId, c)))
					.select("id");
				return savedCount(error, data, changed.length);
			},
		);
	},
	start: async () => {
		const state = get();
		if (state.round !== null) return false;
		return writeTurn(
			startCombat(sortCombatants(state.combatants), currentTurnSkip()),
		);
	},
	next: async () => {
		const state = get();
		if (state.round === null) return false;
		return writeTurn(
			nextTurn(
				{ round: state.round, turnId: state.turnId },
				sortCombatants(state.combatants),
				currentTurnSkip(),
			),
		);
	},
	previous: async () => {
		const state = get();
		if (state.round === null) return false;
		return writeTurn(
			previousTurn(
				{ round: state.round, turnId: state.turnId },
				sortCombatants(state.combatants),
				currentTurnSkip(),
			),
		);
	},
	end: async () => {
		if (get().round === null) return false;
		return writeTurn(NO_COMBAT);
	},
}));
