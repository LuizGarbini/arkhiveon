import { useCombatStore } from "@/lib/vtt/combat-store";

/**
 * Há combate nesta cena e a vez é de outra pessoa. Não diz de quem: quem está
 * na vez pode ser alguém que o jogador ainda não viu.
 */
export function useOffTurn(sceneId: string, tokenId: string | undefined) {
	return useCombatStore((state) =>
		Boolean(
			tokenId &&
				state.status === "ready" &&
				state.sceneId === sceneId &&
				state.combatId &&
				state.round !== null &&
				state.turnId &&
				!state.combatants.some(
					(combatant) =>
						combatant.id === state.turnId && combatant.tokenId === tokenId,
				),
		),
	);
}
