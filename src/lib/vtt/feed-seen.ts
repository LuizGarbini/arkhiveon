/**
 * Até onde esta pessoa leu a conversa, por campanha e conta, neste aparelho.
 * Recarregar a página não transforma mensagem nova em passado.
 */
export type FeedSeen = { at: string | null; whisperAt: string | null };

export const feedSeenKey = (campaignId: string, userId: string) =>
	`arkhiveon:seen:${campaignId}:${userId}`;

const isDate = (value: unknown): value is string =>
	typeof value === "string" && !Number.isNaN(Date.parse(value));

export function readFeedSeen(key: string | null): FeedSeen {
	const nothing = { at: null, whisperAt: null };
	if (!key) return nothing;
	try {
		const stored = JSON.parse(localStorage.getItem(key) ?? "null") as {
			at?: unknown;
			whisperAt?: unknown;
		} | null;
		return {
			at: isDate(stored?.at) ? stored.at : null,
			whisperAt: isDate(stored?.whisperAt) ? stored.whisperAt : null,
		};
	} catch {
		return nothing;
	}
}

export function writeFeedSeen(key: string, seen: FeedSeen) {
	try {
		localStorage.setItem(key, JSON.stringify(seen));
	} catch {
		// Sem armazenamento, vale até recarregar.
	}
}
