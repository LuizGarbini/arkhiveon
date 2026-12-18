import { afterRoll } from "./roll-reveal";
import type { TableRollResult } from "./roll-store";
import {
	readAnsweredSave,
	saveOutcome,
	type TokenOutcome,
} from "./token-outcomes";
import { useVTTStore } from "./vtt-store";

const answered = new Set<string>();

/** Quem respondeu já lê o resultado no próprio cartão: não repita em voz alta. */
export function answeredHere(requestId: string) {
	answered.add(requestId);
}

function show(sceneId: string, outcome: TokenOutcome, rollId?: string | null) {
	afterRoll(rollId ?? null, () =>
		useVTTStore.getState().showTokenOutcomes(sceneId, [outcome]),
	);
}

/**
 * A policy de vtt_save_requests só entrega a linha a quem controla a peça e ao
 * mestre. Os demais jogadores não recebem a CD nem o resultado.
 */
export function revealSaveRow(value: unknown) {
	const save = readAnsweredSave(value);
	if (!save) return;
	const outcome = saveOutcome(save);
	if (save.damageApplied !== null) {
		show(save.sceneId, outcome);
		return;
	}
	show(
		save.sceneId,
		answered.has(save.id) ? { ...outcome, quiet: true } : outcome,
		save.rollId,
	);
}

export function revealQuickSave({
	sceneId,
	tokenId,
	dc,
	total,
	rollId,
}: {
	sceneId: string;
	tokenId: string;
	dc: number;
	total: number;
	rollId?: string;
}) {
	show(
		sceneId,
		{
			id: `quick:${rollId ?? crypto.randomUUID()}`,
			tokenId,
			verdict: total >= dc ? "passed" : "failed",
			quiet: true,
		},
		rollId,
	);
}

/** O total e o "Dano aplicado" já estão no histórico de quem chega até aqui. */
export function revealAppliedDamage(
	before: TableRollResult | undefined,
	after: TableRollResult,
	sceneId: string | null,
) {
	if (
		!sceneId ||
		!before?.attackDamage ||
		before.attackDamage.applied ||
		!after.attackDamage?.applied ||
		after.total <= 0
	)
		return;
	show(sceneId, {
		id: `damage:${after.rollId}`,
		tokenId: after.attackDamage.targetId,
		damage: after.total,
	});
}
