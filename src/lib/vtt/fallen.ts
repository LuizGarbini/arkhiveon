import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import { getTokenVitals, selectLinkedSheetHpStamp } from "./character-hp";
import type { Combatant } from "./combat";
import { type DeathSaves, deathState, usesDeathSaves } from "./death-save";
import { tokenCharacter } from "./token-character";
import type { VTTToken } from "./types";
import { useVTTStore } from "./vtt-store";

/**
 * "down": personagem com 0 PV, que ainda joga (testes contra a morte).
 * "defeated": criatura do mestre com 0 PV, fora da luta.
 */
export type FallenKind = "down" | "defeated";

/** Com as marcas à vista, a mesa lê em que ponto a pessoa está. */
export function fallenLabel(kind: FallenKind, saves?: DeathSaves): string {
	if (kind === "defeated") return "Derrotado";
	const state = deathState(saves);
	return state === "dead"
		? "Três falhas"
		: state === "stable"
			? "Estável"
			: "Caído";
}

/** Marcas contra a morte, se este aparelho lê a ficha e o sistema as usa. */
export function tokenDeathSaves(tokenId: string): DeathSaves | undefined {
	const character = tokenCharacter(tokenId);
	return character && usesDeathSaves(character.system)
		? character.deathSaves
		: undefined;
}

/**
 * Personagem de jogador: a ficha oficial da campanha ou uma peça entregue a
 * alguém. Na dúvida conta como personagem, porque personagem nunca é pulado.
 */
export function isHeroToken(
	token: Pick<VTTToken, "characterId" | "hasIndependentSheet" | "controlledBy">,
): boolean {
	return (
		Boolean(token.characterId && !token.hasIndependentSheet) ||
		token.controlledBy.length > 0
	);
}

/** Dano nesta peça, com 0 PV, soma falha contra a morte (regra no banco). */
export function marksDeathFailures(
	token: Parameters<typeof isHeroToken>[0],
	character: Pick<Character, "system" | "deathSaves"> | null | undefined,
): boolean {
	return Boolean(
		character &&
			isHeroToken(token) &&
			usesDeathSaves(character.system) &&
			deathState(character.deathSaves) !== "dead",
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

/** A queda da peça agora, para quem decide fora de um componente. */
export function tokenFallenNow(token: VTTToken): FallenKind | undefined {
	const stamp = token.characterId
		? selectLinkedSheetHpStamp(
				useRPGStore.getState().characters ?? [],
				token.characterId,
			)
		: "";
	return fallenKind(token, stamp);
}

/** Usado ao avançar a vez, fora de um componente. */
export function defeatedCombatant({ tokenId }: Combatant): boolean {
	const token = useVTTStore.getState().tokens.find(({ id }) => id === tokenId);
	return Boolean(token && tokenFallenNow(token) === "defeated");
}
