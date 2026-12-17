import { MAX_PASSAGE_PARTY } from "./passage-formation";
import type { VTTToken } from "./types";

/**
 * O grupo que atravessa por padrão: peças com ficha da campanha ou entregues a
 * um jogador. Inimigos e aliados da aventura têm ficha própria e ficam. Quem
 * pediu a passagem vem primeiro, e assim nunca sobra fora do limite.
 */
export function passageParty(
	tokens: readonly VTTToken[],
	sceneId: string,
	requesterId?: string,
): { ids: string[]; locked: string[] } {
	const group = tokens.filter(
		(token) =>
			token.sceneId === sceneId &&
			token.layer === "token" &&
			!token.isHidden &&
			(Boolean(token.controlledBy?.length) ||
				Boolean(token.characterId && !token.hasIndependentSheet)),
	);
	const asked = (token: VTTToken) =>
		Boolean(requesterId && token.controlledBy?.includes(requesterId));
	return {
		ids: group
			.filter((token) => !token.isLocked)
			.sort((a, b) => Number(asked(b)) - Number(asked(a)))
			.slice(0, MAX_PASSAGE_PARTY)
			.map(({ id }) => id),
		locked: group.filter((token) => token.isLocked).map(({ name }) => name),
	};
}
