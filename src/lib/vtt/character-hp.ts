import { showToast } from "@/components/ui/toast";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import type { VTTToken } from "./types";
import type { TokenVitals } from "./vital-feedback";

/** Postgres `insufficient_privilege` — a RPC usa este código só para permissão. */
const HP_PERMISSION_CODE = "42501";

export class CharacterHpSaveError extends Error {
	readonly code: string | null;

	constructor(message: string, code: string | null) {
		super(message);
		this.name = "CharacterHpSaveError";
		this.code = code;
	}
}

export function toCharacterHpSaveError(error: unknown): CharacterHpSaveError {
	if (error instanceof CharacterHpSaveError) return error;
	if (typeof error === "object" && error !== null) {
		const record = error as { message?: unknown; code?: unknown };
		const message = typeof record.message === "string" ? record.message : "";
		const code =
			typeof record.code === "string" && record.code ? record.code : null;
		if (message || code) {
			return new CharacterHpSaveError(
				message || "Não foi possível salvar os PV",
				code,
			);
		}
	}
	if (error instanceof Error && error.message) {
		return new CharacterHpSaveError(error.message, null);
	}
	return new CharacterHpSaveError("Não foi possível salvar os PV", null);
}

/** Ordem (incluindo fichas vindas do CRIS) não usa `health` da ficha na mesa. */
const SHEET_HP_EXCLUDED_SYSTEMS = new Set(["ordem"]);

export interface SheetHpCharacter {
	id: string;
	system?: string;
	health?: number;
	healthMax?: number;
	tempHealth?: number;
}

export interface SheetHpState {
	characters: readonly SheetHpCharacter[];
}

export interface ResolvedTokenHp {
	current: number;
	max: number;
	fromSheet: boolean;
}

export interface SetCharacterHpArgs {
	p_character_id: string;
	p_current: number;
	p_max?: number;
}

export interface SetCharacterHpResult {
	health: number;
	healthMax?: number | null;
}

interface StoredHp {
	health: number;
	healthMax: number;
}

export function characterSheetOwnsHp(
	character: { system?: string } | null | undefined,
): boolean {
	if (!character?.system) return false;
	return !SHEET_HP_EXCLUDED_SYSTEMS.has(character.system);
}

export function selectSheetHealth(
	state: SheetHpState,
	characterId: string | null | undefined,
): number | undefined {
	const character = linkedSheetCharacter(state, characterId);
	return typeof character?.health === "number" ? character.health : undefined;
}

export function selectSheetHealthMax(
	state: SheetHpState,
	characterId: string | null | undefined,
): number | undefined {
	const character = linkedSheetCharacter(state, characterId);
	return typeof character?.healthMax === "number"
		? character.healthMax
		: undefined;
}

/** Lê o carimbo primitivo de volta para desenhar a barra sem um objeto novo. */
export function readLinkedSheetHp(
	stamp: string,
	characterId: string | null | undefined,
): { health: number; healthMax: number; tempHealth?: number } | undefined {
	if (!characterId || !stamp) return undefined;
	for (const part of stamp.split(";")) {
		const [id, health, max, temporary] = part.split(":");
		if (id !== characterId) continue;
		const current = Number(health);
		if (!Number.isFinite(current)) return undefined;
		const healthMax = max === "" ? current : Number(max);
		const tempHealth = temporary ? Number(temporary) : undefined;
		return {
			health: current,
			healthMax: Number.isFinite(healthMax) ? healthMax : current,
			...(tempHealth !== undefined && Number.isFinite(tempHealth)
				? { tempHealth }
				: {}),
		};
	}
	return undefined;
}

/** Primitive stamp so the canvas redraws when linked sheet HP changes. */
export function selectLinkedSheetHpStamp(
	characters: readonly SheetHpCharacter[],
	characterIds: string,
): string {
	if (!characterIds) return "";
	const state = { characters };
	let stamp = "";
	for (const id of characterIds.split("|")) {
		const health = selectSheetHealth(state, id);
		if (health === undefined) continue;
		const temp = linkedSheetCharacter(state, id)?.tempHealth;
		stamp += `${id}:${health}:${selectSheetHealthMax(state, id) ?? ""}:${temp ?? ""};`;
	}
	return stamp;
}

/** A mesma fonte de PV alimenta as barras e os eventos visuais nas duas vistas. */
export function getTokenVitals(
	token: Pick<
		VTTToken,
		| "layer"
		| "hasIndependentSheet"
		| "characterId"
		| "hpCurrent"
		| "hpMax"
		| "tempHp"
	>,
	stamp: string,
): TokenVitals | undefined {
	if (token.layer === "gm") return;
	const linked = token.hasIndependentSheet
		? undefined
		: readLinkedSheetHp(stamp, token.characterId);
	const hp = resolveTokenHp({
		tokenHpCurrent: token.hpCurrent,
		tokenHpMax: token.hpMax,
		sheetHealth: linked?.health,
		sheetHealthMax: linked?.healthMax,
	});
	if (!(hp.max > 0)) return;
	return {
		current: Math.max(0, hp.current),
		max: hp.max,
		temporary: Math.max(0, linked?.tempHealth ?? token.tempHp ?? 0),
		...(hp.fromSheet
			? { fromSheet: true as const, sheetId: token.characterId ?? undefined }
			: {}),
	};
}

export function resolveTokenHp(input: {
	tokenHpCurrent?: number | null;
	tokenHpMax?: number | null;
	sheetHealth?: number;
	sheetHealthMax?: number;
	characterHealth?: number;
	characterHealthMax?: number;
}): ResolvedTokenHp {
	if (input.sheetHealth !== undefined) {
		return {
			current: input.sheetHealth,
			max: input.sheetHealthMax ?? input.sheetHealth,
			fromSheet: true,
		};
	}
	const current = input.tokenHpCurrent ?? input.characterHealth ?? 0;
	return {
		current,
		max: input.tokenHpMax ?? input.characterHealthMax ?? current,
		fromSheet: false,
	};
}

export function visibleHpLabel(
	current: number,
	max: number,
	showMax: boolean,
): string {
	return showMax ? `${current} / ${max}` : `${current}`;
}

export function tokenHpInsert(input: {
	characterId?: string | null;
	sheetOwnsHp: boolean;
	hpCurrent?: number | null;
	hpMax?: number | null;
}): { hp_current: number | null; hp_max: number | null } {
	if (input.characterId && input.sheetOwnsHp) {
		return { hp_current: null, hp_max: null };
	}
	if (input.characterId && input.hpCurrent == null && input.hpMax == null) {
		return { hp_current: null, hp_max: null };
	}
	return {
		hp_current: input.hpCurrent ?? 20,
		hp_max: input.hpMax ?? 20,
	};
}

export function hpRpcArgs(input: {
	characterId: string;
	current: number;
	max?: number;
	canEditMax: boolean;
}): SetCharacterHpArgs {
	const args: SetCharacterHpArgs = {
		p_character_id: input.characterId,
		p_current: input.current,
	};
	if (input.canEditMax && input.max !== undefined) args.p_max = input.max;
	return args;
}

export async function commitCharacterHp(input: {
	characterId: string;
	current: number;
	max?: number;
	canEditMax: boolean;
	previous: StoredHp;
	read: () => StoredHp | null;
	write: (next: StoredHp) => void;
	rpc: (args: SetCharacterHpArgs) => Promise<SetCharacterHpResult>;
	onError: (error: CharacterHpSaveError) => void;
}): Promise<boolean> {
	const args = hpRpcArgs(input);
	const optimistic: StoredHp = {
		health: input.current,
		healthMax:
			input.canEditMax && input.max !== undefined
				? input.max
				: input.previous.healthMax,
	};
	input.write(optimistic);
	try {
		const result = parseSetCharacterHpResult(await input.rpc(args));
		input.write({
			health: result.health,
			healthMax: result.healthMax ?? optimistic.healthMax,
		});
		return true;
	} catch (error) {
		const now = input.read();
		if (
			now &&
			now.health === optimistic.health &&
			now.healthMax === optimistic.healthMax
		) {
			input.write(input.previous);
		}
		input.onError(toCharacterHpSaveError(error));
		return false;
	}
}

export async function callSetCharacterHp(
	args: SetCharacterHpArgs,
): Promise<SetCharacterHpResult> {
	const client = getSupabase();
	if (!client) throw new Error("Sem conexão para alterar os PV.");
	const { data, error } = await client.rpc("set_character_hp", args);
	if (error) throw toCharacterHpSaveError(error);
	return parseSetCharacterHpResult(data);
}

export async function saveLinkedCharacterHp(input: {
	characterId: string;
	current: number;
	max?: number;
	canEditMax: boolean;
	rpc?: (args: SetCharacterHpArgs) => Promise<SetCharacterHpResult>;
	/**
	 * Quem chamou (o painel de PV) já mostra a falha com “Tentar de novo”: sem
	 * o toast genérico. O aviso de permissão (42501) continua.
	 */
	quiet?: boolean;
}): Promise<boolean> {
	const existing = useRPGStore
		.getState()
		.characters.find((character) => character.id === input.characterId);
	if (!existing || !characterSheetOwnsHp(existing)) return false;
	return commitCharacterHp({
		characterId: input.characterId,
		current: input.current,
		max: input.max,
		canEditMax: input.canEditMax,
		previous: { health: existing.health, healthMax: existing.healthMax },
		read: () => {
			const current = useRPGStore
				.getState()
				.characters.find((character) => character.id === input.characterId);
			return current
				? { health: current.health, healthMax: current.healthMax }
				: null;
		},
		write: (next) => {
			useRPGStore.setState((state) => ({
				characters: state.characters.map((character) =>
					character.id === input.characterId
						? {
								...character,
								health: next.health,
								healthMax: next.healthMax,
								// O banco zera as salvaguardas junto com a recuperação.
								...(character.health <= 0 && next.health > 0
									? { deathSaves: { successes: 0, failures: 0 } }
									: {}),
							}
						: character,
				),
			}));
		},
		rpc: input.rpc ?? callSetCharacterHp,
		onError: (error) => {
			if (error.code === HP_PERMISSION_CODE) {
				showToast("error", {
					title:
						error.message && error.message !== "Não foi possível salvar os PV"
							? error.message
							: "Você não pode alterar os PV desta ficha.",
				});
				return;
			}
			if (input.quiet) return;
			showToast("error", {
				title: "Não foi possível salvar os PV",
				action: {
					label: "Tentar de novo",
					onClick: () => {
						void saveLinkedCharacterHp(input);
					},
				},
			});
		},
	});
}

function linkedSheetCharacter(
	state: SheetHpState,
	characterId: string | null | undefined,
): SheetHpCharacter | undefined {
	if (!characterId) return undefined;
	const character = state.characters.find((item) => item.id === characterId);
	if (!characterSheetOwnsHp(character)) return undefined;
	return character;
}

export function parseSetCharacterHpResult(data: unknown): SetCharacterHpResult {
	if (!data || typeof data !== "object") {
		throw new Error("Não foi possível ler os PV salvos.");
	}
	const record = data as Record<string, unknown>;
	const health = asInt(record.health);
	if (health === null) throw new Error("Não foi possível ler os PV salvos.");
	if (record.healthMax == null) return { health, healthMax: null };
	const healthMax = asInt(record.healthMax);
	if (healthMax === null) throw new Error("Não foi possível ler os PV salvos.");
	return { health, healthMax };
}

function asInt(value: unknown): number | null {
	if (typeof value === "number" && Number.isFinite(value)) {
		return Math.trunc(value);
	}
	if (typeof value === "string" && value.trim() !== "") {
		const parsed = Number(value);
		if (Number.isFinite(parsed)) return Math.trunc(parsed);
	}
	return null;
}
