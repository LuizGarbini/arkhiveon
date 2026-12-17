/**
 * Dano e cura por diferença. A tela manda −5 e o banco faz a conta com a linha
 * travada (20261217020200): dois ajustes juntos contam os dois, e uma tela que
 * ficou parada no tempo não grava por cima do valor certo. O id torna a
 * repetição segura: se a resposta se perdeu, mandar de novo não fere duas vezes.
 */
import { showToast } from "@/components/ui/toast";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import {
	characterSheetOwnsHp,
	resolveTokenHp,
	toCharacterHpSaveError,
} from "./character-hp";
import type { DeathSaves } from "./death-save";
import { planHpDelta } from "./hp-delta";
import type { HpValues } from "./hp-quick";
import type { VTTToken } from "./types";
import { useVTTStore } from "./vtt-store";

export interface HpChange {
	before: HpValues;
	after: HpValues;
	/** O banco ainda não conhece este ajuste: o desfazer segue o caminho antigo. */
	legacy?: boolean;
}

type Target = Pick<
	VTTToken,
	| "id"
	| "characterId"
	| "hasIndependentSheet"
	| "hpCurrent"
	| "hpMax"
	| "tempHp"
>;

function sheetOf(token: Target) {
	if (!token.characterId || token.hasIndependentSheet) return undefined;
	const character = useRPGStore
		.getState()
		.characters.find(({ id }) => id === token.characterId);
	return characterSheetOwnsHp(character) ? character : undefined;
}

const isMissing = (error: { code?: string }) =>
	error.code === "PGRST202" || error.code === "42883";

/** O valor que o banco devolveu vale na hora; o tempo real confirma depois. */
function accept(token: Target, values: HpValues, saves?: DeathSaves) {
	const sheet = sheetOf(token);
	if (!sheet) {
		useVTTStore.getState().updateToken(token.id, {
			hpCurrent: values.current,
			tempHp: values.temp,
		});
		return;
	}
	useRPGStore.setState((state) => ({
		characters: state.characters.map((item) =>
			item.id === sheet.id
				? {
						...item,
						health: values.current,
						...(item.tempHealth === undefined && values.temp === 0
							? {}
							: { tempHealth: values.temp }),
						// O banco zera as salvaguardas junto com a recuperação.
						...(item.health <= 0 && values.current > 0
							? { deathSaves: { successes: 0, failures: 0 } }
							: {}),
						...(saves && { deathSaves: saves }),
					}
				: item,
		),
	}));
}

function readValues(data: unknown): HpValues {
	const { current, temp } = (data ?? {}) as Partial<HpValues>;
	if (typeof current !== "number" || typeof temp !== "number")
		throw new Error("Não foi possível ler os PV salvos.");
	return { current, temp };
}

/** Dano em 0 PV soma falha no banco, que devolve as marcas como ficaram. */
function readSaves(data: unknown): DeathSaves | undefined {
	const saves = (data as { deathSaves?: Partial<DeathSaves> } | null)
		?.deathSaves;
	return typeof saves?.successes === "number" &&
		typeof saves.failures === "number"
		? { successes: saves.successes, failures: saves.failures }
		: undefined;
}

/** Chama duas vezes só quando a rede falhou: o id garante um ajuste só. */
async function call(
	run: () => PromiseLike<{ data: unknown; error: { code?: string } | null }>,
) {
	let result = await run();
	if (result.error && !result.error.code) result = await run();
	return result;
}

export async function changeTokenHp({
	token,
	delta,
	eventId,
	canWriteTemp,
	write,
}: {
	token: Target;
	delta: number;
	eventId: string;
	canWriteTemp: boolean;
	/** Caminho do banco sem a migração: grava o valor final. */
	write: WriteHp;
}): Promise<HpChange> {
	const client = getSupabase();
	const sheet = sheetOf(token);
	if (client) {
		const { data, error } = await call(() =>
			client.rpc("change_hp", {
				p_event_id: eventId,
				p_delta: delta,
				p_token_id: token.id,
				...(sheet ? { p_character_id: sheet.id } : {}),
			}),
		);
		if (!error) {
			const after = readValues(data);
			const before = readValues((data as { before?: unknown }).before);
			accept(token, after, readSaves(data));
			return { before, after };
		}
		if (!isMissing(error)) throw toCharacterHpSaveError(error);
	}

	const hp = resolveTokenHp({
		tokenHpCurrent: token.hpCurrent,
		tokenHpMax: token.hpMax,
		sheetHealth: sheet?.health,
		sheetHealthMax: sheet?.healthMax,
	});
	const before = {
		current: hp.current,
		temp: sheet?.tempHealth ?? token.tempHp ?? 0,
	};
	const plan = planHpDelta(delta, {
		...before,
		max: hp.max,
		canTemp: canWriteTemp,
	});
	if ((await write(plan, before)) === false)
		throw toCharacterHpSaveError(new Error("Não foi possível salvar os PV"));
	return { before, after: { ...before, ...plan }, legacy: true };
}

/** `false`: alguém mexeu depois, então nada foi desfeito. */
export async function undoTokenHp(
	token: Target,
	eventId: string,
): Promise<boolean> {
	const client = getSupabase();
	if (!client)
		throw toCharacterHpSaveError(new Error("Sem conexão para alterar os PV."));
	const { data, error } = await call(() =>
		client.rpc("undo_hp_change", { p_event_id: eventId }),
	);
	if (error?.code === "23514") return false;
	if (error) throw toCharacterHpSaveError(error);
	accept(token, readValues(data), readSaves(data));
	return true;
}

type WriteHp = (
	patch: Partial<HpValues>,
	before: HpValues,
) => Promise<unknown> | unknown;

export interface HpDeltaActions {
	/** `write`: como gravar o valor final se o banco ainda não faz a conta. */
	apply: (delta: number, eventId: string, write: WriteHp) => Promise<HpChange>;
	undo: (eventId: string) => Promise<boolean>;
}

/** As duas ações prontas para os painéis de PV da mesa. */
export function tokenHpDelta(
	token: Target,
	canWriteTemp: boolean,
): HpDeltaActions {
	const explain = (error: unknown): never => {
		// Falta de permissão não se resolve tentando de novo: diz o motivo.
		if ((error as { code?: string }).code === "42501")
			showToast("error", { title: (error as Error).message });
		throw error;
	};
	return {
		apply: (delta, eventId, write) =>
			changeTokenHp({ token, delta, eventId, canWriteTemp, write }).catch(
				explain,
			),
		undo: (eventId) => undoTokenHp(token, eventId).catch(explain),
	};
}
