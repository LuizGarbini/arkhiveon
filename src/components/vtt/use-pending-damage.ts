import { useMemo } from "react";
import { useRPGStore } from "@/lib/store";
import { useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";

const none: ReadonlySet<string> = new Set();

export function damageCountLabel(count: number) {
	return count === 1 ? "1 dano pendente" : `${count} danos pendentes`;
}

/** As pendências vêm dos resultados autorizados da sessão, inclusive após reconectar. */
export function usePendingDamage(): ReadonlySet<string> {
	const campaignId = useRPGStore((s) => s.activeCampaignId);
	const sceneId = useVTTStore((s) => s.activeSceneId);
	const isGM = useVTTStore((s) => s.isGM);
	const staff = useVTTStore((s) => s.isGM || s.isCoGM);
	const ready = useRollStore((s) => s.status === "ready");
	const entries = useRollStore((s) => (staff && ready ? s.entries : null));
	const results = useRollStore((s) => (staff && ready ? s.results : null));
	const sessionId = useRollStore((s) => s.sessionId);
	// Não percorrer o histórico inteiro quando um token se move.
	const candidates = useMemo(() => {
		if (!entries || !results || !sessionId || !campaignId || !sceneId)
			return [];
		const pending: { id: string; targetId: string }[] = [];
		for (const entry of entries) {
			if (
				entry.kind !== "roll" ||
				entry.sessionId !== sessionId ||
				entry.sceneId !== sceneId ||
				entry.campaignId !== campaignId ||
				(entry.isSecret && !isGM)
			)
				continue;
			const result = results[entry.id];
			if (
				result?.rollId !== entry.id ||
				!result.attackDamage ||
				result.attackDamage.applied ||
				!Number.isInteger(result.total) ||
				result.total < 1 ||
				result.total > 9999
			)
				continue;
			pending.push({ id: entry.id, targetId: result.attackDamage.targetId });
		}
		return pending;
	}, [campaignId, sceneId, sessionId, entries, results, isGM]);
	const tokens = useVTTStore((s) => (candidates.length ? s.tokens : null));
	return useMemo(() => {
		if (!tokens) return none;
		const visible = new Set(
			tokens
				.filter(
					(t) =>
						t.sceneId === sceneId &&
						t.layer !== "map" &&
						(isGM || (!t.isHidden && t.layer !== "gm")),
				)
				.map((t) => t.id),
		);
		const ids = new Set<string>();
		for (const { id, targetId } of candidates)
			if (visible.has(targetId)) ids.add(id);
		return ids;
	}, [tokens, sceneId, isGM, candidates]);
}
