import { computeEffectiveStats, type EffectiveStats } from "@/core/rules";
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import { tokenSheetCharacter } from "./token-sheet";
import { useVTTStore } from "./vtt-store";

/** Ficha que a peça usa agora: a cópia própria ou a ficha vinculada. */
export function tokenCharacter(tokenId: string): Character | null {
	const board = useVTTStore.getState();
	const token = board.tokens.find((item) => item.id === tokenId);
	if (!token) return null;
	if (token.hasIndependentSheet) {
		const clone = board.tokenSheets?.[tokenId];
		return clone ? tokenSheetCharacter(clone) : null;
	}
	return (
		useRPGStore.getState().characters.find((c) => c.id === token.characterId) ??
		null
	);
}

/** Números da ficha com os itens equipados, fora de um componente. */
export function characterStats(character: Character): EffectiveStats {
	const items = useRPGStore.getState().items ?? [];
	return computeEffectiveStats(
		character,
		new Map(items.map((item) => [item.id, item])),
	);
}
