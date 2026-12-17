/**
 * Gasto, devolução e descanso dos espaços de magia. A tela manda a intenção e
 * um id próprio; o banco trava a ficha, confere o saldo e devolve como ficou
 * (20261216020000). Repetir o mesmo id nunca gasta de novo.
 *
 * Nada muda na tela antes da resposta: um gasto recusado não aparece e some.
 */
import {
	longRestHeals,
	longRestSlots,
	restoreSlot,
	shortRestSlots,
	spellSlotsOf,
	spendSlot,
} from "@/core/rules";
import type { Json } from "@/lib/database.types";
import { useRPGStore } from "@/lib/store";
import type { Character, SpellSlotsState } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import { saveLinkedCharacterHp } from "@/lib/vtt/character-hp";
import { saveTokenSheet, tokenSheetCharacter } from "@/lib/vtt/token-sheet";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import {
	type ResourceChanges,
	saveCharacterResources,
	toFailure,
} from "./character-resources";

/** "1" a "9", ou o espaço de Pacto. */
export type SlotPool = string;
/** Ficha da campanha, ou a ficha independente de um clone na mesa. */
export type SlotOwner =
	| { characterId: string; tokenId?: undefined }
	| { tokenId: string; characterId?: undefined };
export type SlotChange =
	| { action: "spend" | "restore"; slot: SlotPool }
	| { action: "short_rest" }
	| { action: "long_rest"; hitDiceRecovered: number };
export type SpellCast = {
	spellLevel: number;
	/** `null`: truque, ritual, item, PM. Nenhum espaço é gasto. */
	slot: SlotPool | null;
	sceneId?: string;
	casterTokenId?: string;
	targetTokenIds: readonly string[];
	spellKey: string | null;
	share: boolean;
};
export type SlotResult =
	| { ok: true; replayed: boolean }
	| {
			ok: false;
			message: string;
			/** A resposta se perdeu: o banco pode ter gravado. Repita o mesmo id. */
			uncertain: boolean;
	  };

type ServerSlots = {
	replayed: boolean;
	spellSlotsState: SpellSlotsState;
	hitDiceUsed?: number;
	deathSaves?: Character["deathSaves"];
	health?: number;
	tempHealth?: number;
};

function ownerSheet(owner: SlotOwner): Character | undefined {
	if (owner.characterId)
		return useRPGStore
			.getState()
			.characters.find(({ id }) => id === owner.characterId);
	const row = useVTTStore.getState().tokenSheets[owner.tokenId ?? ""];
	return row && tokenSheetCharacter(row);
}

function accept(owner: SlotOwner, result: ServerSlots) {
	const { spellSlotsState, hitDiceUsed, deathSaves, health, tempHealth } =
		result;
	const patch: Partial<Character> = {
		spellSlotsState,
		...(hitDiceUsed === undefined ? {} : { hitDiceUsed }),
		...(deathSaves === undefined ? {} : { deathSaves }),
		...(health === undefined ? {} : { health }),
		...(tempHealth === undefined ? {} : { tempHealth }),
	};
	if (owner.characterId) {
		useRPGStore.setState((state) => ({
			characters: state.characters.map((item) =>
				item.id === owner.characterId ? { ...item, ...patch } : item,
			),
		}));
		return;
	}
	const id = owner.tokenId ?? "";
	useVTTStore.setState((state) => {
		const row = state.tokenSheets[id];
		if (!row) return state;
		const data = { ...(row.data as object), ...patch } as unknown as Json;
		// Mantém a data: a linha que vier do tempo real continua valendo mais.
		return { tokenSheets: { ...state.tokenSheets, [id]: { ...row, data } } };
	});
}

function failure(error: unknown): Extract<SlotResult, { ok: false }> {
	const { code, message } = (error ?? {}) as {
		code?: string | null;
		message?: string | null;
	};
	if (code === "23514" || code === "P0002")
		return {
			ok: false,
			message: message || "Não foi possível usar esse espaço de magia.",
			uncertain: false,
		};
	if (!code || /^(08|5)/.test(code))
		return {
			ok: false,
			message:
				"O servidor não respondeu. Tente de novo: o espaço não será gasto duas vezes.",
			uncertain: true,
		};
	return { ok: false, message: toFailure(error).message, uncertain: false };
}

// Um pedido por vez neste aparelho, para a resposta mais nova ficar por último.
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
	const next = queue.then(work, work);
	queue = next.catch(() => undefined);
	return next;
}

const isMissing = (error: unknown) =>
	["PGRST202", "42883"].includes((error as { code?: string })?.code ?? "");

/** Banco sem a migração: o caminho antigo, que grava o estado inteiro. */
async function legacy(
	owner: SlotOwner,
	sheet: Character,
	change: SlotChange,
	isStaff: boolean,
): Promise<SlotResult> {
	const slots = spellSlotsOf(sheet);
	let changes: ResourceChanges;
	if (change.action === "short_rest")
		changes = { spellSlotsState: shortRestSlots(slots) };
	else if (change.action === "long_rest")
		changes = {
			spellSlotsState: longRestSlots(slots),
			hitDiceUsed: Math.max(
				0,
				(sheet.hitDiceUsed ?? 0) - change.hitDiceRecovered,
			),
			deathSaves: { successes: 0, failures: 0 },
		};
	else {
		const pool = change.slot === "pact" ? "pact" : Number(change.slot);
		const next =
			change.action === "spend"
				? spendSlot(slots, pool)
				: restoreSlot(slots, pool);
		if (!next)
			return {
				ok: false,
				message: "Esse espaço de magia já mudou.",
				uncertain: false,
			};
		changes = { spellSlotsState: next };
	}
	if (owner.characterId) {
		const result = await saveCharacterResources({
			characterId: owner.characterId,
			changes,
			isStaff,
		});
		return result.ok
			? { ok: true, replayed: false }
			: { ok: false, message: result.message, uncertain: false };
	}
	try {
		await saveTokenSheet(owner.tokenId ?? "", changes as Partial<Character>);
		return { ok: true, replayed: false };
	} catch {
		return {
			ok: false,
			message: "Não foi possível salvar os recursos do clone.",
			uncertain: false,
		};
	}
}

type Call = (sheet: Character) => PromiseLike<{ data: Json; error: unknown }>;
function run(
	owner: SlotOwner,
	isStaff: boolean,
	call: (client: NonNullable<ReturnType<typeof getSupabase>>) => Call,
	fallback: SlotChange | null,
): Promise<SlotResult> {
	return inOrder(async () => {
		const sheet = ownerSheet(owner);
		if (!sheet)
			return { ok: false, message: "Ficha não encontrada.", uncertain: false };
		const client = getSupabase();
		if (!client)
			return {
				ok: false,
				message: "Sem conexão: nada foi gasto.",
				uncertain: false,
			};
		try {
			const { data, error } = await call(client)(sheet);
			if (error) throw error;
			const result = data as unknown as ServerSlots;
			accept(owner, result);
			return { ok: true, replayed: result.replayed };
		} catch (error) {
			if (!isMissing(error)) return failure(error);
			return fallback
				? legacy(owner, sheet, fallback, isStaff)
				: { ok: true, replayed: false };
		}
	});
}

const ownerArgs = (owner: SlotOwner) =>
	owner.characterId
		? { p_character_id: owner.characterId }
		: { p_token_id: owner.tokenId };
/** A leitura do texto antigo só vale enquanto a ficha não tem o contador. */
const initialSlots = (sheet: Character) =>
	spellSlotsOf(sheet) as unknown as Json;

export function changeSpellSlots(
	eventId: string,
	owner: SlotOwner,
	change: SlotChange,
	isStaff: boolean,
): Promise<SlotResult> {
	return run(
		owner,
		isStaff,
		(client) => (sheet) =>
			client.rpc("change_spell_slots", {
				p_event_id: eventId,
				p_action: change.action,
				...ownerArgs(owner),
				p_slot: "slot" in change ? change.slot : undefined,
				p_initial_slots: initialSlots(sheet),
				p_hit_dice_recovered:
					"hitDiceRecovered" in change ? change.hitDiceRecovered : undefined,
			}),
		change,
	);
}

/** O gasto e o aviso visual para a mesa saem na mesma transação. */
export function castSpell(
	eventId: string,
	owner: SlotOwner,
	cast: SpellCast,
	isStaff: boolean,
): Promise<SlotResult> {
	return run(
		owner,
		isStaff,
		(client) => (sheet) =>
			client.rpc("cast_vtt_spell", {
				p_event_id: eventId,
				p_spell_level: cast.spellLevel,
				p_slot: cast.slot ?? undefined,
				...ownerArgs(owner),
				p_initial_slots: initialSlots(sheet),
				p_scene_id: cast.sceneId,
				p_caster_token_id: cast.casterTokenId,
				p_target_token_ids: [...cast.targetTokenIds],
				p_spell_key: cast.spellKey ?? undefined,
				p_share: cast.share,
			}),
		cast.slot ? { action: "spend", slot: cast.slot } : null,
	);
}

export type LongRestResult =
	| { ok: true; canUndo: boolean; healed: boolean }
	| Extract<SlotResult, { ok: false }>;

/** Espaços, dados de vida, salvaguardas e PV voltam juntos, numa transação. */
export async function takeLongRest(
	eventId: string,
	owner: SlotOwner,
	hitDiceRecovered: number,
	isStaff: boolean,
): Promise<LongRestResult> {
	const before = ownerSheet(owner);
	const client = getSupabase();
	if (!before || !client)
		return {
			ok: false,
			message: "Sem conexão: o descanso não foi aplicado.",
			uncertain: false,
		};
	const attempt = () =>
		inOrder(async () =>
			client.rpc("take_long_rest", {
				p_event_id: eventId,
				...ownerArgs(owner),
				p_initial_slots: initialSlots(before),
				p_hit_dice_recovered: hitDiceRecovered,
			}),
		);
	let { data, error } = await attempt();
	// O mesmo id: se a primeira resposta se perdeu, o descanso não repete.
	if (error && failure(error).uncertain) ({ data, error } = await attempt());
	const heals = longRestHeals(before.system);
	if (!error) {
		accept(owner, data as unknown as ServerSlots);
		return { ok: true, canUndo: true, healed: heals };
	}
	if (!isMissing(error)) return restFailure(error);

	// Banco sem a migração: descansa como antes e recupera o PV da ficha à parte.
	const rested = await changeSpellSlots(
		eventId,
		owner,
		{ action: "long_rest", hitDiceRecovered },
		isStaff,
	);
	if (!rested.ok) return rested;
	const healed =
		heals &&
		Boolean(owner.characterId) &&
		before.healthMax > 0 &&
		(await saveLinkedCharacterHp({
			characterId: before.id,
			current: Math.max(before.health, before.healthMax),
			canEditMax: false,
			quiet: true,
		}));
	return { ok: true, canUndo: false, healed };
}

/** Só desfaz se a ficha continua como o descanso deixou. */
export async function undoLongRest(
	eventId: string,
	owner: SlotOwner,
): Promise<SlotResult> {
	const client = getSupabase();
	if (!client) return restFailure({});
	const attempt = () =>
		inOrder(async () => client.rpc("undo_long_rest", { p_event_id: eventId }));
	let { data, error } = await attempt();
	if (error && failure(error).uncertain) ({ data, error } = await attempt());
	if (error) return restFailure(error);
	// O clone guarda o PV na peça: o tempo real traz os dois de volta.
	if (owner.characterId) accept(owner, data as unknown as ServerSlots);
	return { ok: true, replayed: false };
}

function restFailure(error: unknown): Extract<SlotResult, { ok: false }> {
	const result = failure(error);
	return result.uncertain
		? { ...result, message: "O servidor não respondeu. Tente de novo." }
		: result;
}
