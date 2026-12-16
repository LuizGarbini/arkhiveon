import { useCombatStore } from "./combat-store";
import { isHeroToken, tokenFallenNow } from "./fallen";
import type { VTTToken } from "./types";

/**
 * Quem a pessoa provavelmente vai atacar: o último alvo, se ainda estiver de
 * pé, ou o adversário à vista mais próximo. É só o alvo que já vem marcado no
 * painel: nada é rolado sem a pessoa tocar.
 */
export function suggestAttackTarget(
	attacker: VTTToken,
	/** Só peças que esta tela já mostra. */
	visible: readonly VTTToken[],
	lastId?: string | null,
): string | null {
	const { combatId, sceneId, combatants } = useCombatStore.getState();
	const fighting =
		combatId && sceneId === attacker.sceneId
			? new Set(combatants.map(({ tokenId }) => tokenId))
			: null;
	const hero = isHeroToken(attacker);
	const standing = visible.filter(
		(token) =>
			token.id !== attacker.id &&
			token.sceneId === attacker.sceneId &&
			token.layer !== "map" &&
			!tokenFallenNow(token),
	);
	if (lastId && standing.some(({ id }) => id === lastId)) return lastId;
	// O nome do alvo vai para a conversa: peça que o mestre esconde dos jogadores
	// só entra se ele a escolher.
	const hidden = ({ isHidden, layer }: VTTToken) => isHidden || layer === "gm";
	const distance = ({ x, y }: VTTToken) =>
		Math.hypot(x - attacker.x, y - attacker.y);
	return (
		standing
			.filter(
				(token) =>
					!hidden(token) &&
					isHeroToken(token) !== hero &&
					(!fighting || fighting.has(token.id)),
			)
			.sort((a, b) => distance(a) - distance(b))[0]?.id ?? null
	);
}

// "Ataques" na faixa de quem ainda não tocou na própria peça: selecionar e abrir
// são um toque só. O painel nasce junto com a seleção e lê o pedido uma vez.
const FRESH_MS = 1000;
let asked = { id: "", at: 0 };
export const askAttack = (id: string) => {
	asked = { id, at: performance.now() };
};
export const attackAsked = (id: string) =>
	asked.id === id && performance.now() - asked.at < FRESH_MS;
