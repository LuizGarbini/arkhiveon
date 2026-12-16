import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth";
import {
	type BattleSnapshot,
	battleEvents,
	openBattleLog,
	recordBattle,
	recordCast,
	recordOutcome,
} from "@/lib/vtt/battle-log";
import { getTokenVitals } from "@/lib/vtt/character-hp";
import { playerTurnView } from "@/lib/vtt/combat";
import {
	selectOrderedCombatants,
	useCombatStore,
} from "@/lib/vtt/combat-store";
import { fallenKind } from "@/lib/vtt/fallen";
import type { ActiveSpell } from "@/lib/vtt/spell-fx/store";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

const told = new Set<string>();
/** Uma notícia por id, mesmo trocando entre a planta e a vista 3D. */
function first(id: string) {
	if (told.has(id)) return false;
	told.add(id);
	if (told.size > 500) {
		const [oldest] = told;
		if (oldest) told.delete(oldest);
	}
	return true;
}

/**
 * Compara a mesa de agora com a anterior e anota o que mudou. Fica dentro de
 * cada vista porque só ela sabe quem está à vista. É um efeito porque a notícia
 * vem de fora (tempo real, névoa, PV), não de um gesto desta tela.
 */
export function VTTBattleWatch({
	sceneId,
	tokens,
	visibleIds,
	stamp,
	cast,
}: {
	sceneId: string | null;
	tokens: readonly VTTToken[];
	visibleIds: ReadonlySet<string>;
	stamp: string;
	/** Magia já filtrada pelo que esta pessoa vê. */
	cast: ActiveSpell | null;
}) {
	const { user } = useAuth();
	const staff = useVTTStore((state) => state.isGM);
	const outcomes = useVTTStore((state) => state.tokenOutcomes);
	const combatants = useCombatStore(selectOrderedCombatants);
	const combatScene = useCombatStore((state) => state.sceneId);
	const status = useCombatStore((state) => state.status);
	const round = useCombatStore((state) => state.round);
	const turnId = useCombatStore((state) => state.turnId);
	const previous = useRef<BattleSnapshot | null>(null);
	useEffect(() => {
		if (!sceneId) {
			previous.current = null;
			return;
		}
		openBattleLog(`${user?.id ?? "visita"}:${sceneId}`);
		const visible = tokens.filter(
			(token) => token.sceneId === sceneId && visibleIds.has(token.id),
		);
		const names = new Map(visible.map((token) => [token.id, token.name]));
		const ready = combatScene === sceneId && status === "ready";
		const view = playerTurnView(
			{ round, turnId },
			combatants,
			new Set(names.keys()),
		);
		const now: BattleSnapshot = {
			sceneId,
			staff,
			round: ready ? round : undefined,
			turn:
				view.kind === "none"
					? null
					: view.kind === "turn"
						? { key: view.combatantId, name: names.get(view.tokenId) ?? null }
						: { key: "mestre", name: null },
			tokens: new Map(
				visible.map((token) => [
					token.id,
					{
						name: token.name,
						vitals: getTokenVitals(token, stamp),
						fallen: fallenKind(token, stamp),
					},
				]),
			),
		};
		if (cast?.sceneId === sceneId && first(`cast:${cast.id}`)) {
			const caster = names.get(cast.casterTokenId);
			if (caster)
				recordCast(
					cast.id,
					caster,
					cast.spellName,
					cast.targetTokenIds.flatMap((id) => names.get(id) ?? []),
				);
		}
		recordBattle(battleEvents(previous.current, now));
		for (const outcome of outcomes) {
			const name = names.get(outcome.tokenId);
			if (!first(outcome.id) || !name) continue;
			recordOutcome({
				id: outcome.tokenId,
				name,
				...(outcome.damage !== undefined && { damage: outcome.damage }),
				...(outcome.verdict && { verdict: outcome.verdict }),
			});
		}
		previous.current = now;
	}, [
		sceneId,
		tokens,
		visibleIds,
		stamp,
		cast,
		user?.id,
		staff,
		outcomes,
		combatants,
		combatScene,
		status,
		round,
		turnId,
	]);
	return null;
}
