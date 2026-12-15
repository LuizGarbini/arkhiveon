import { useRef, useState } from "react";
import { showToast } from "@/components/ui/toast";
import { finishPlayerTurn } from "@/lib/vtt/combat-sync";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import type { VTTToken } from "@/lib/vtt/types";

export function ownsPlayableToken(
	currentTurnToken: VTTToken | undefined,
	sceneId: string,
	userId: string | undefined,
	characterOwners: readonly VTTCharacterOwner[],
) {
	return Boolean(
		currentTurnToken &&
			currentTurnToken.sceneId === sceneId &&
			!currentTurnToken.isHidden &&
			currentTurnToken.layer === "token" &&
			canControlVTTToken(currentTurnToken, userId, false, characterOwners) &&
			(!currentTurnToken.hasIndependentSheet ||
				(userId && currentTurnToken.controlledBy.includes(userId))),
	);
}
export function usePlayerTurn({
	enabled,
	sceneId,
	combatId,
	round,
	turnId,
	currentTurnToken,
	userId,
	characterOwners,
}: {
	enabled: boolean;
	sceneId: string | null;
	combatId: string | null;
	round: number | null;
	turnId: string | null;
	currentTurnToken: VTTToken | undefined;
	userId?: string;
	characterOwners: readonly VTTCharacterOwner[];
}) {
	const canFinishTurn =
		enabled &&
		sceneId &&
		round !== null &&
		combatId &&
		turnId &&
		ownsPlayableToken(currentTurnToken, sceneId, userId, characterOwners);
	const finishingTurn = useRef(false);
	const [endingTurn, setEndingTurn] = useState(false);
	async function endTurn() {
		if (
			!canFinishTurn ||
			!sceneId ||
			finishingTurn.current ||
			!combatId ||
			!turnId ||
			round === null
		)
			return;
		finishingTurn.current = true;
		setEndingTurn(true);
		try {
			if (await finishPlayerTurn(sceneId, combatId, round, turnId)) return;
		} catch {
			// O estado permanece no servidor até a próxima atualização da mesa.
		} finally {
			finishingTurn.current = false;
			setEndingTurn(false);
		}
		showToast("error", {
			title: "Não foi possível encerrar o turno",
			description: "Confira de quem é a vez e tente novamente.",
		});
	}
	return canFinishTurn
		? { pending: endingTurn, finish: () => void endTurn() }
		: undefined;
}
