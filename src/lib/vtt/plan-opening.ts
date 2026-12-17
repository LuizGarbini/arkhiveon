import type { VTTCharacterOwner } from "./permissions";
import { canControlVTTToken } from "./permissions";
import type { VTTToken } from "./types";
import { isVisionToken } from "./vision";
import type { WallPoint } from "./walls";

/** 2: a peça da própria pessoa. 1: alguém do grupo. */
export type OpeningFocus = { rank: 1 | 2; point: WallPoint };

/**
 * Onde a câmera abre quando já há personagens na cena: primeiro a peça de quem
 * olha, depois alguém do grupo. Sem ninguém, vale o ponto de chegada da cena.
 *
 * `covered` diz o que a névoa pintada esconde do jogador. Uma peça do grupo
 * debaixo dela não puxa a câmera: isso entregaria onde ela está.
 */
export function planOpeningFocus({
	tokens,
	sceneId,
	userId,
	characterOwners,
	canManage,
	covered,
}: {
	tokens: readonly VTTToken[];
	sceneId: string;
	userId: string | undefined;
	characterOwners: readonly VTTCharacterOwner[];
	canManage: boolean;
	covered?: (point: WallPoint) => boolean;
}): OpeningFocus | null {
	let group: VTTToken | undefined;
	for (const token of tokens) {
		if (token.sceneId !== sceneId || !isVisionToken(token)) continue;
		if (
			!canManage &&
			canControlVTTToken(
				{ ...token, isLocked: false },
				userId,
				false,
				characterOwners,
			)
		)
			return { rank: 2, point: { x: token.x, y: token.y } };
		if (!group && !covered?.(token)) group = token;
	}
	return group ? { rank: 1, point: { x: group.x, y: group.y } } : null;
}
