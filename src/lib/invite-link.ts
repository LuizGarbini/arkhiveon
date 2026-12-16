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
