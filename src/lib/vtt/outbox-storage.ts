import type { OutboxItem } from "./roll-store";

/**
 * Envios que a mesa ainda não confirmou, guardados neste aparelho para
 * sobreviver a uma recarga. Uma chave por envio: duas abas não se sobrescrevem.
 * A chave do envio é a mesma do servidor, então reenviar não duplica a linha.
 */
const PREFIX = "arkhiveon:outbox:";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const INTERRUPTED = "A página fechou antes da confirmação da mesa.";

function storage(): Storage | null {
	try {
		return typeof window === "undefined" ? null : window.localStorage;
	} catch {
		return null;
	}
}

function isText(value: unknown): value is string {
	return typeof value === "string";
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function readContent(value: unknown): OutboxItem["content"] | null {
	if (!isRecord(value)) return null;
	const { kind, message, recipientIds, formula, secret } = value;
	if (kind === "chat" && isText(message)) return { kind, message };
	if (
		kind === "whisper" &&
		isText(message) &&
		Array.isArray(recipientIds) &&
		recipientIds.length > 0 &&
		recipientIds.every(isText)
	)
		return { kind, message, recipientIds };
	if (kind === "roll" && isText(formula) && typeof secret === "boolean")
		return { kind, formula, secret };
	return null;
}

function readItem(raw: string | null, now: number) {
	if (!raw) return null;
	const value: unknown = JSON.parse(raw);
	if (!isRecord(value) || !isRecord(value.item)) return null;
	const { savedAt } = value;
	if (typeof savedAt !== "number" || now - savedAt > MAX_AGE) return null;
	const { clientKey, campaignId, sceneId, authorId, characterId, error } =
		value.item;
	const content = readContent(value.item.content);
	if (
		!content ||
		!isText(clientKey) ||
		!isText(campaignId) ||
		!isText(sceneId) ||
		!isText(authorId)
	)
		return null;
	const item: OutboxItem = {
		clientKey,
		campaignId,
		sceneId,
		authorId,
		characterId: isText(characterId) ? characterId : null,
		content,
		status: "error",
		error: isText(error) ? error : INTERRUPTED,
	};
	return { savedAt, item };
}

function savedKeys(target: Storage): string[] {
	return Array.from({ length: target.length }, (_, i) => target.key(i)).filter(
		(key): key is string => Boolean(key?.startsWith(PREFIX)),
	);
}

/** Volta tudo como "não enviada": quem escreveu decide reenviar ou descartar. */
export function readSavedOutbox(now = Date.now()): OutboxItem[] {
	const target = storage();
	if (!target) return [];
	const found: { savedAt: number; item: OutboxItem }[] = [];
	try {
		for (const key of savedKeys(target)) {
			let saved: ReturnType<typeof readItem> = null;
			try {
				saved = readItem(target.getItem(key), now);
			} catch {
				// conteúdo ilegível: descartado abaixo
			}
			if (saved) found.push(saved);
			else target.removeItem(key);
		}
	} catch {
		// armazenamento indisponível
	}
	return found.sort((a, b) => a.savedAt - b.savedAt).map(({ item }) => item);
}

/** Grava só o que mudou entre duas versões da fila. */
export function syncSavedOutbox(
	next: readonly OutboxItem[],
	previous: readonly OutboxItem[],
): void {
	const target = storage();
	if (!target || next === previous) return;
	const before = new Map(previous.map((item) => [item.clientKey, item]));
	try {
		for (const item of next) {
			const old = before.get(item.clientKey);
			before.delete(item.clientKey);
			if (old === item) continue;
			const key = PREFIX + item.clientKey;
			// Mantém o horário do primeiro envio, que é a ordem da conversa.
			const saved = old ? readItem(target.getItem(key), Date.now()) : null;
			target.setItem(
				key,
				JSON.stringify({ savedAt: saved?.savedAt ?? Date.now(), item }),
			);
		}
	} catch {
		// Aparelho cheio ou bloqueado: a fila segue só na memória.
	}
	try {
		for (const key of before.keys()) target.removeItem(PREFIX + key);
	} catch {
		// armazenamento indisponível
	}
}

/** Ao sair da conta: num aparelho compartilhado nada fica para trás. */
export function clearSavedOutbox(): void {
	const target = storage();
	if (!target) return;
	try {
		for (const key of savedKeys(target)) target.removeItem(key);
	} catch {
		// armazenamento indisponível
	}
}
