import { keptDieIndex, tryParseDiceFormula } from "./dice";
import { keptIndex, parseKeepLabel } from "./keep-roll";
import type {
	TableFeedEntry,
	TableRollDetails,
	TableRollResult,
} from "./roll-store";

export const SECRET_ROLL_TEXT = "Mestre rolou em segredo";
export const FEED_EMPTY_TEXT = "Nenhuma rolagem ou mensagem nesta cena ainda.";
// O chat não mostra número: quem numera a sessão é a crônica.
export const SESSION_DIALOG_TITLE = "Limpar o chat da mesa?";
export const SESSION_DIALOG_BODY =
	"As rolagens e mensagens somem da mesa para todos. Essa ação não pode ser desfeita.";
export const SESSION_FAILED_TEXT =
	"Não foi possível limpar o chat. Nada foi alterado.";
export const SESSION_STARTED_TEXT = "Chat novo: começa em branco";
export const SESSION_TOAST_TEXT = "O chat da mesa começou em branco";
export const FEED_UNAVAILABLE_TEXT =
	"O feed chega quando a atualização do banco for aplicada";
export const WHISPER_UNAVAILABLE_TEXT =
	"O sussurro chega quando a atualização do banco for aplicada. Nada foi enviado.";
export const WHISPER_PRIVACY_TEXT =
	"Só quem envia e quem recebe lê o sussurro. O mestre não tem acesso quando fica de fora.";
export const CHAT_MESSAGE_MAX = 2000;

export const QUICK_DICE_FACES = [4, 6, 8, 10, 12, 20, 100] as const;

/** HH:mm, relógio de 24 horas. */
export function formatFeedTime(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return "";
	return date.toLocaleTimeString("pt-BR", {
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	});
}

export function canSendChat(text: string): boolean {
	const trimmed = text.trim();
	return trimmed.length >= 1 && trimmed.length <= CHAT_MESSAGE_MAX;
}

export type FeedSessionRow = { id: string; startedAt: string };

/**
 * Número da sessão que esta conta consegue justificar.
 * Quem vê o histórico (mestre) usa a ordem do servidor.
 * Quem só vê a sessão corrente acrescenta o id novo à lista que já tinha,
 * para o número não voltar a 1 depois de recarregar.
 */
export function trackSessionOrdinal(
	storedIds: readonly string[],
	visible: readonly FeedSessionRow[],
	currentId: string | null,
): { ids: string[]; number: number | null } {
	const ordered = visible
		.filter((row) => row.id)
		.slice()
		.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
	if (!currentId) return { ids: storedIds.slice(), number: null };
	if (ordered.length > 1) {
		const ids = ordered.map((row) => row.id);
		const index = ids.indexOf(currentId);
		return { ids, number: index >= 0 ? index + 1 : ids.length };
	}
	const ids = storedIds.filter((id) => typeof id === "string" && id.length > 0);
	if (!ids.includes(currentId)) ids.push(currentId);
	return { ids, number: ids.indexOf(currentId) + 1 };
}

export type FeedLineView =
	| { kind: "secret"; text: typeof SECRET_ROLL_TEXT }
	| { kind: "chat"; message: string }
	| { kind: "whisper"; message: string }
	| {
			kind: "roll";
			secret: boolean;
			formula: string | null;
			total: number | null;
			rolls: number[] | null;
			modifier: number | null;
	  };

/**
 * O que a linha pode mostrar. Rolagem secreta para quem não é mestre
 * não leva fórmula, dados nem total, mesmo se o resultado estiver na memória.
 */
export function feedLineView(
	entry: Pick<TableFeedEntry, "kind" | "isSecret" | "formula" | "message"> &
		Partial<Pick<TableFeedEntry, "label">>,
	result: TableRollResult | undefined,
	isGM: boolean,
): FeedLineView {
	if (entry.kind !== "roll") {
		return { kind: entry.kind, message: entry.message ?? "" };
	}
	if (entry.isSecret && !isGM) {
		return { kind: "secret", text: SECRET_ROLL_TEXT };
	}
	const visible = Boolean(result) && (isGM || !entry.isSecret);
	return {
		kind: "roll",
		secret: entry.isSecret,
		formula: entry.isSecret
			? visible
				? (result?.details.formula ?? null)
				: null
			: entry.formula,
		total: visible && result ? rollTotal(result, entry.label) : null,
		rolls: visible ? (result?.details.rolls ?? null) : null,
		modifier: visible ? (result?.details.modifier ?? null) : null,
	};
}

export interface RolledDie {
	value: number;
	faces: number;
	/** `max`: a face mais alta do dado; `min`: tirou 1. */
	tone: "max" | "min" | "plain";
	discarded?: boolean;
}

/**
 * Total da rolagem. Quando vale um dado só ("maior de 3d20"), é esse dado mais o
 * modificador, não a soma do servidor; `null` enquanto os dados não chegam.
 */
export function rollTotal(
	{ total, details }: TableRollResult,
	label: string | null | undefined,
): number | null {
	const pool = parseKeepLabel(label);
	if (!pool) return total;
	const index = keptIndex(details.rolls, pool);
	return index === null ? null : details.rolls[index] + details.modifier;
}

/** Posição do dado que vale na rolagem; `null` quando valem todos. */
export function keptDie(
	details: Pick<TableRollDetails, "rolls">,
	label: string | null | undefined,
): number | null {
	const pool = parseKeepLabel(label);
	return pool ? keptIndex(details.rolls, pool) : null;
}

/** Cada dado com as faces dele (1d12+2d6 → d12, d6, d6), na ordem rolada. */
export function rolledDice(
	details: Pick<TableRollDetails, "formula" | "faces" | "rolls">,
): RolledDie[] {
	const parsed = tryParseDiceFormula(details.formula);
	const kept = parsed?.keep && keptDieIndex(parsed.keep, details.rolls);
	const faces = (parsed?.pools ?? []).flatMap((pool) =>
		Array.from({ length: pool.count }, () => pool.faces),
	);
	return details.rolls.map((value, index) => {
		const dieFaces = faces[index] ?? details.faces;
		const tone =
			dieFaces > 1 && value === dieFaces
				? "max"
				: value === 1
					? "min"
					: "plain";
		return {
			value,
			faces: dieFaces,
			tone,
			...(typeof kept === "number" && index !== kept && { discarded: true }),
		};
	});
}

/**
 * Só ataque tem crítico. Iniciativa, teste e d20 solto com 20 são apenas um
 * número alto.
 */
export function isAttackRoll(
	label: string | null | undefined,
	result: Pick<TableRollResult, "attackCheck"> | undefined,
): boolean {
	return Boolean(
		result?.attackCheck ||
			(label && /(^| · )ataque/i.test(label) && !/ · dano$/i.test(label)),
	);
}

/** Crítico ou falha crítica quando o resultado vem de um único d20. */
export function rollHighlight(
	details: Pick<TableRollDetails, "formula" | "faces" | "rolls">,
	label?: string | null,
): "critical" | "fumble" | null {
	const parsed = tryParseDiceFormula(details.formula);
	if (!parsed || parsed.faces !== 20) return null;
	// Ordem rola N d20 e vale um; a regra vem no rótulo.
	const labelKept = keptDie(details, label);
	const index = parsed.keep
		? keptDieIndex(parsed.keep, details.rolls)
		: labelKept !== null
			? labelKept
			: parsed.count === 1
				? 0
				: undefined;
	if (index === undefined) return null;
	if (details.rolls[index] === 20) return "critical";
	if (details.rolls[index] === 1) return "fumble";
	return null;
}

/** Mensagens do mesmo autor em até 5 min viram um bloco só (sem repetir nome). */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

type GroupedLine = Pick<
	TableFeedEntry,
	"kind" | "authorId" | "createdAt" | "recipientIds"
> & { characterId?: string | null };

export function continuesPrevious(
	previous: GroupedLine | undefined,
	entry: GroupedLine,
): boolean {
	if (!previous || entry.kind === "roll" || previous.kind !== entry.kind)
		return false;
	if (previous.authorId !== entry.authorId) return false;
	if ((previous.characterId ?? null) !== (entry.characterId ?? null))
		return false;
	// Outro grupo de destinatários precisa aparecer escrito de novo.
	if (previous.recipientIds?.join() !== entry.recipientIds?.join())
		return false;
	const gap = Date.parse(entry.createdAt) - Date.parse(previous.createdAt);
	return Number.isFinite(gap) && gap >= 0 && gap <= GROUP_WINDOW_MS;
}

/** O mestre falando sem personagem narra. Dado físico é registro, não narração. */
export function isNarration(
	entry: Pick<TableFeedEntry, "kind" | "characterId" | "message">,
	authorIsGM: boolean,
): boolean {
	return (
		authorIsGM &&
		entry.kind === "chat" &&
		!entry.characterId &&
		!entry.message?.startsWith("Dado físico · ")
	);
}

/** "Lia", "Lia e Rui", "Lia, Rui e Bia". */
export function joinNames(names: readonly string[]): string {
	if (names.length < 2) return names[0] ?? "";
	return `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;
}

export type ChatCommand =
	| { kind: "chat"; text: string }
	| { kind: "roll"; formula: string }
	| { kind: "invalid-roll" };

/** `/r 2d6+3` (ou `/roll`) rola pela caixa de mensagem, como no Roll20. */
export function parseChatCommand(text: string): ChatCommand {
	const match = /^\/r(?:oll)?(?:\s+(.*))?$/i.exec(text.trim());
	if (!match) return { kind: "chat", text };
	const parsed = tryParseDiceFormula(match[1] ?? "");
	return parsed
		? { kind: "roll", formula: parsed.formula }
		: { kind: "invalid-roll" };
}
