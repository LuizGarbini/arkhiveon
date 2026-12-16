import { useRPGStore } from "@/lib/store";
import { getTokenVitals, selectLinkedSheetHpStamp } from "./character-hp";
import type { Combatant } from "./combat";
import type { VTTToken } from "./types";
import { useVTTStore } from "./vtt-store";

/**
 * "down": personagem com 0 PV, que ainda joga (testes contra a morte).
 * "defeated": criatura do mestre com 0 PV, fora da luta.
 */
export type FallenKind = "down" | "defeated";

export const FALLEN_LABEL: Record<FallenKind, string> = {
	down: "Caído",
	defeated: "Derrotado",
};

/**
 * Personagem de jogador: a ficha oficial da campanha ou uma peça entregue a
 * alguém. Na dúvida conta como personagem, porque personagem nunca é pulado.
 */
export function isHeroToken(
	token: Pick<VTTToken, "characterId" | "hasIndependentSheet" | "controlledBy">,
): boolean {
	return (
		token.controlledBy.length > 0 ||
		Boolean(token.characterId && !token.hasIndependentSheet)
	);
}

/**
 * Queda calculada pelos PV que este aparelho já mostra na barra. Sem PV à vista
 * (ficha privada), não há queda a dizer: nada novo é revelado.
 */
export function fallenKind(
	token: VTTToken,
	stamp: string,
): FallenKind | undefined {
	const vitals = getTokenVitals(token, stamp);
	if (!vitals || vitals.current > 0) return undefined;
	return isHeroToken(token) ? "down" : "defeated";
}

/** Usado ao avançar a vez, fora de um componente. */
export function defeatedCombatant({ tokenId }: Combatant): boolean {
	const token = useVTTStore.getState().tokens.find(({ id }) => id === tokenId);
	if (!token) return false;
	const stamp = token.characterId
		? selectLinkedSheetHpStamp(
				useRPGStore.getState().characters ?? [],
				token.characterId,
			)
		: "";
	return fallenKind(token, stamp) === "defeated";
}
