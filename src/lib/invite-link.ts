const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const JOIN_PATH = new RegExp(`/join/(${UUID})(?:[/?#]|$)`, "i");
const BARE_CODE = new RegExp(`^${UUID}$`, "i");

/**
 * Campanha de um link de convite (`…/join/<id>`) ou do código sozinho. Null se
 * o texto não for um convite. O domínio é ignorado: a navegação é sempre
 * interna, para `/join/$campaignId`.
 */
export function campaignIdFromInvite(text: string): string | null {
	const value = text.trim();
	if (BARE_CODE.test(value)) return value.toLowerCase();
	return JOIN_PATH.exec(value)?.[1]?.toLowerCase() ?? null;
}

const PENDING_KEY = "arkhiveon:convite-pendente";
/** Tempo de criar a conta. Depois disso, o aparelho pode estar com outra pessoa. */
const PENDING_MS = 60 * 60 * 1000;

/** Guarda o convite de quem ainda precisa entrar na conta. */
export function keepPendingInvite(campaignId: string) {
	const id = campaignIdFromInvite(campaignId);
	if (!id) return;
	try {
		localStorage.setItem(PENDING_KEY, JSON.stringify({ id, at: Date.now() }));
	} catch {
		// Sem armazenamento, a pessoa abre o link de novo depois de entrar.
	}
}

/** Há um convite esperando esta pessoa entrar na conta? */
export function hasPendingInvite(): boolean {
	return readPendingInvite() !== null;
}

/** Devolve o convite guardado, uma única vez. */
export function takePendingInvite(): string | null {
	const id = readPendingInvite();
	try {
		localStorage.removeItem(PENDING_KEY);
	} catch {
		// Sem armazenamento, não há o que limpar.
	}
	return id;
}

function readPendingInvite(): string | null {
	try {
		const saved = localStorage.getItem(PENDING_KEY);
		if (!saved) return null;
		const { id, at } = JSON.parse(saved) as { id?: unknown; at?: unknown };
		const age = Date.now() - Number(at);
		return typeof id === "string" && age >= 0 && age < PENDING_MS
			? campaignIdFromInvite(id)
			: null;
	} catch {
		return null;
	}
}
