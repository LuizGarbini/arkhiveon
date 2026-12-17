/**
 * Rascunho do assistente de criação de ficha, guardado neste aparelho.
 *
 * Fica em `localStorage` (e não em `sessionStorage`, como os rascunhos de
 * edição em `form-draft.ts`) para sobreviver ao fechamento da aba. A chave leva
 * usuário e campanha, o envelope repete os dois e a leitura confere. Ao abrir o
 * assistente com outra conta, os rascunhos da conta anterior são apagados.
 */
import {
	type CharacterFormValues,
	CREATION_EMPTY_NUMERIC_KEYS,
} from "@/components/character-sheet/types";
import type { SheetModuleConfig } from "@/lib/store/types";

const SHEET_DRAFT_PREFIX = "arkhiveon:sheet-draft:";
const SHEET_DRAFT_VERSION = 1;

export interface SheetDraftOwner {
	userId: string;
	campaignId: string;
}

export interface SheetDraftContent {
	/** Id da ficha, sorteado uma vez por rascunho: reenviar não duplica. */
	characterId: string;
	step: string;
	layoutTemplateId?: string;
	modules: SheetModuleConfig[];
	values: CharacterFormValues;
}

export interface SheetDraft extends SheetDraftContent, SheetDraftOwner {
	v: typeof SHEET_DRAFT_VERSION;
	savedAt: number;
}

function storage(): Storage | null {
	try {
		return typeof window === "undefined" ? null : window.localStorage;
	} catch {
		return null;
	}
}

function keyOf({ userId, campaignId }: SheetDraftOwner): string {
	return `${SHEET_DRAFT_PREFIX}${userId}:${campaignId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** JSON não tem NaN: campo numérico vazio vira null e volta a ser vazio aqui. */
function restoreEmptyNumbers(
	values: Record<string, unknown>,
): CharacterFormValues {
	const restored = { ...values };
	for (const key of CREATION_EMPTY_NUMERIC_KEYS) {
		if (restored[key] === null) restored[key] = Number.NaN;
	}
	for (const key of ["deathSaves", "systemAttributes"]) {
		const group = restored[key];
		if (!isRecord(group)) continue;
		restored[key] = Object.fromEntries(
			Object.entries(group).map(([name, value]) => [
				name,
				value === null ? Number.NaN : value,
			]),
		);
	}
	return restored as unknown as CharacterFormValues;
}

/** Null se não houver, se for de outra conta ou campanha, ou se for inválido. */
export function readSheetDraft(owner: SheetDraftOwner): SheetDraft | null {
	if (!owner.userId || !owner.campaignId) return null;
	try {
		const raw = storage()?.getItem(keyOf(owner));
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		if (
			!isRecord(parsed) ||
			parsed.v !== SHEET_DRAFT_VERSION ||
			parsed.userId !== owner.userId ||
			parsed.campaignId !== owner.campaignId ||
			typeof parsed.characterId !== "string" ||
			!parsed.characterId ||
			typeof parsed.savedAt !== "number" ||
			typeof parsed.step !== "string" ||
			!Array.isArray(parsed.modules) ||
			!isRecord(parsed.values)
		) {
			return null;
		}
		return {
			...(parsed as unknown as SheetDraft),
			values: restoreEmptyNumbers(parsed.values),
		};
	} catch {
		return null;
	}
}

/** `false` quando o aparelho não deixou gravar (cheio ou bloqueado). */
export function writeSheetDraft(
	owner: SheetDraftOwner,
	content: SheetDraftContent,
): boolean {
	const target = storage();
	if (!target || !owner.userId || !owner.campaignId) return false;
	const draft: SheetDraft = {
		...content,
		v: SHEET_DRAFT_VERSION,
		userId: owner.userId,
		campaignId: owner.campaignId,
		savedAt: Date.now(),
	};
	try {
		target.setItem(keyOf(owner), JSON.stringify(draft));
		return true;
	} catch {
		return false;
	}
}

/**
 * Apaga o rascunho. Com `characterId`, só se for o rascunho daquela ficha:
 * outra aba pode ter começado uma nova nesse meio-tempo.
 */
export function clearSheetDraft(
	owner: SheetDraftOwner,
	characterId?: string,
): void {
	if (characterId) {
		const current = readSheetDraft(owner);
		if (current && current.characterId !== characterId) return;
	}
	try {
		storage()?.removeItem(keyOf(owner));
	} catch {
		// armazenamento indisponível
	}
}

/** Aparelho compartilhado: remove rascunhos de qualquer outra conta. */
export function dropOtherAccountsSheetDrafts(userId: string): void {
	const target = storage();
	if (!target || !userId) return;
	try {
		const keys = Array.from({ length: target.length }, (_, i) => target.key(i));
		for (const key of keys) {
			if (
				key?.startsWith(SHEET_DRAFT_PREFIX) &&
				!key.startsWith(`${SHEET_DRAFT_PREFIX}${userId}:`)
			) {
				target.removeItem(key);
			}
		}
	} catch {
		// armazenamento indisponível
	}
}

/** Assinatura do preenchimento, sem campos vazios: diz se há algo a guardar. */
export function sheetDraftSignature(
	content: Pick<SheetDraftContent, "values" | "modules" | "layoutTemplateId">,
): string {
	return JSON.stringify(
		[content.values, content.modules, content.layoutTemplateId],
		(_key, value: unknown) =>
			value === null ||
			value === "" ||
			(typeof value === "number" && Number.isNaN(value))
				? undefined
				: value,
	);
}
