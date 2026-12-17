import { useEffect, useRef } from "react";
import {
	type ActiveSpell,
	useSpellFxStore,
	visibleCast,
} from "@/lib/vtt/spell-fx/store";
import type { VTTToken } from "@/lib/vtt/types";

/**
 * Enquanto alguém escolhe alvos na ficha, a mesa publica quem está à vista. A
 * ficha vive fora do mapa e não conhece a névoa. Sem dependências de propósito:
 * a conta muda com cada peça, parede e traço de névoa, e só grava se mudou.
 */
export function useSpellSight(
	tokens: readonly VTTToken[],
	canSee: (token: VTTToken) => boolean,
) {
	const picking = useSpellFxStore((state) => state.picking);
	useEffect(() => {
		if (!picking) return;
		const sight = tokens
			.filter(canSee)
			.map(({ id }) => id)
			.join();
		if (useSpellFxStore.getState().sight !== sight)
			useSpellFxStore.setState({ sight });
	});
}

/**
 * Filtra a magia pelo que está à vista no instante em que ela sai e guarda a
 * resposta. Quem aparecer depois não ganha trilha, e a câmera pode andar.
 */
export function useFrozenCast(
	cast: ActiveSpell | null,
	canSee: (tokenId: string) => boolean,
): ActiveSpell | null {
	const frozen = useRef<{ cast: ActiveSpell | null; seen: ActiveSpell | null }>(
		{
			cast: null,
			seen: null,
		},
	);
	if (frozen.current.cast !== cast) {
		const visible = cast && visibleCast(cast, canSee);
		frozen.current = {
			cast,
			seen: cast && visible && { ...cast, targetTokenIds: visible.targets },
		};
	}
	return frozen.current.seen;
}
