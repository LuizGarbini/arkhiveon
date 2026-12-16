/**
 * Quem ainda está na sala, por canal.
 *
 * O `presenceState()` do realtime-js esquece a referência de uma entrada
 * quando a pessoa se anuncia de novo (trocar a cor já basta). Dali em diante a
 * saída dela chega como evento, mas a entrada nunca sai do estado, e a pessoa
 * fica "online" para sempre. Aqui cada anúncio é reconhecido pelo `onlineAt`:
 * o que saiu é tirado da lista mesmo que a biblioteca o mantenha.
 */
type Presences = readonly unknown[];

function announcement(item: unknown): string | null {
	if (!item || typeof item !== "object") return null;
	const { userId, onlineAt } = item as { userId?: unknown; onlineAt?: unknown };
	return typeof userId === "string" && typeof onlineAt === "number"
		? `${userId}:${onlineAt}`
		: null;
}

export function createPresenceRoster() {
	const gone = new Set<string>();
	// Ao religar, a biblioteca refaz a lista: a mesma pessoa "entra" e "sai" no
	// mesmo lote. Quem acabou de entrar não conta como saída.
	const justJoined = new Set<string>();
	return {
		join(presences: Presences = []) {
			for (const item of presences) {
				const id = announcement(item);
				if (!id) continue;
				gone.delete(id);
				justJoined.add(id);
			}
		},
		leave(presences: Presences = []) {
			for (const item of presences) {
				const id = announcement(item);
				if (id && !justJoined.has(id)) gone.add(id);
			}
		},
		/** Estado do canal sem os anúncios de quem já saiu. */
		sync(state: Record<string, unknown[]>): Record<string, unknown[]> {
			justJoined.clear();
			const present: Record<string, unknown[]> = {};
			for (const [key, items] of Object.entries(state)) {
				const kept = items.filter((item) => {
					const id = announcement(item);
					return !id || !gone.has(id);
				});
				if (kept.length > 0) present[key] = kept;
			}
			return present;
		},
	};
}
