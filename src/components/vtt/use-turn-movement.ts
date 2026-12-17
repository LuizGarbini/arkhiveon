import { useMemo } from "react";
import {
	computeEffectiveStats,
	convertDistance,
	speedUnitOf,
} from "@/core/rules";
import { useRPGStore } from "@/lib/store";
import { SYSTEM_CONFIG } from "@/lib/systems";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { distanceThisTurn } from "@/lib/vtt/move-history";
import { useMoveStore } from "@/lib/vtt/move-store";
import { tokenSheetCharacter } from "@/lib/vtt/token-sheet";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

export type TurnMovement = {
	total: number;
	spent: number;
	remaining: number;
};

/**
 * O que a peça já andou e o que resta do deslocamento, só enquanto é a vez dela
 * no combate desta cena. Planta e vista 3D usam a mesma conta.
 */
export function useTurnMovement(
	scene: Pick<VTTScene, "id" | "gridScaleUnit"> | null | undefined,
	token: VTTToken | undefined,
) {
	const sceneId = scene?.id;
	const unit = scene?.gridScaleUnit;
	const combatId = useCombatStore((state) =>
		state.sceneId === sceneId ? state.combatId : null,
	);
	const round = useCombatStore((state) =>
		state.sceneId === sceneId ? state.round : null,
	);
	const takesTurn = useCombatStore((state) =>
		Boolean(
			token &&
				state.sceneId === sceneId &&
				state.combatId &&
				state.round !== null &&
				state.combatants.some(
					({ id, tokenId }) => id === state.turnId && tokenId === token.id,
				),
		),
	);
	const linkedCharacter = useRPGStore((state) =>
		takesTurn && !token?.hasIndependentSheet
			? state.characters?.find(({ id }) => id === token?.characterId)
			: undefined,
	);
	const independentSheet = useVTTStore((state) =>
		takesTurn && token?.hasIndependentSheet
			? state.tokenSheets?.[token.id]
			: undefined,
	);
	const items = useRPGStore((state) => (takesTurn ? state.items : undefined));
	const total = useMemo(() => {
		const sheet = independentSheet
			? tokenSheetCharacter(independentSheet)
			: linkedCharacter;
		if (
			!unit ||
			!sheet ||
			typeof sheet.speed !== "number" ||
			!Number.isFinite(sheet.speed)
		)
			return null;
		const effective = computeEffectiveStats(
			sheet,
			new Map(items?.map((item) => [item.id, item])),
		);
		return convertDistance(
			effective.speed.total,
			speedUnitOf(sheet, SYSTEM_CONFIG[sheet.system]?.speedUnit ?? ""),
			unit,
		);
	}, [independentSheet, items, linkedCharacter, unit]);
	const moveLog = useMoveStore((state) =>
		takesTurn ? state.moves : undefined,
	);
	const moveLogReady = useMoveStore((state) => state.status === "ready");
	const tokenId = token?.id;
	const movement = useMemo((): TurnMovement | null => {
		if (
			!combatId ||
			round === null ||
			!tokenId ||
			!moveLog ||
			!unit ||
			total === null ||
			!moveLogReady
		)
			return null;
		const spent = distanceThisTurn(moveLog, combatId, round, tokenId, unit);
		return { total, spent, remaining: Math.max(0, total - spent) };
	}, [combatId, moveLog, moveLogReady, round, tokenId, total, unit]);
	return { movement, moveLog, independentSheet };
}
