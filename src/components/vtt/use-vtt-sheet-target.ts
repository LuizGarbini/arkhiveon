import { useMemo } from "react";
import { useRPGStore } from "@/lib/store";
import { tokenSheetCharacter } from "@/lib/vtt/token-sheet";
import { useVTTStore } from "@/lib/vtt/vtt-store";

/** Token e ficha do painel (a ficha pode ter sido aberta pelo id dela). */
export function useVTTSheetTarget(id: string | null) {
	const token = useVTTStore((s) =>
		id ? (s.tokens.find((t) => t.id === id) ?? null) : null,
	);
	const characterId = token?.characterId ?? null;
	const clone = useVTTStore((s) =>
		id && (s.isGM || s.isCoGM) ? s.tokenSheets?.[id] : undefined,
	);
	const independent = Boolean(token?.hasIndependentSheet);
	const official = useRPGStore((s) =>
		id
			? (s.characters?.find((c) => c.id === id || c.id === characterId) ?? null)
			: null,
	);
	const hp = token?.hpCurrent;
	const max = token?.hpMax;
	const temp = token?.tempHp;
	const character = useMemo(() => {
		if (!clone) return independent ? null : official;
		const sheet = tokenSheetCharacter(clone);
		return {
			...sheet,
			health: hp ?? sheet.health,
			healthMax: max ?? sheet.healthMax,
			tempHealth: temp ?? sheet.tempHealth,
		};
	}, [clone, independent, official, hp, max, temp]);
	return { token, character };
}
