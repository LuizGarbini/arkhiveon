import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth";
import { useRPGStore } from "@/lib/store";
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
import { deathState, useDeathRollInAir } from "@/lib/vtt/death-save";
import { fallenKind, tokenDeathSaves } from "@/lib/vtt/fallen";
import { openSpellFollow } from "@/lib/vtt/spell-follow";
import type { ActiveSpell } from "@/lib/vtt/spell-fx/store";
import { tokenCharacter } from "@/lib/vtt/token-character";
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

function ownsToken(token: VTTToken, userId: string | undefined) {
	if (!userId) return false;
	if (token.controlledBy.includes(userId)) return true;
	return (
		!token.hasIndependentSheet && tokenCharacter(token.id)?.createdBy === userId
	);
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
	const skipDefeated = useCombatStore((state) => state.skipDefeated);
	const characters = useRPGStore((state) => state.characters);
	const deathRolling = useDeathRollInAir(null);
	const previous = useRef<BattleSnapshot | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: as marcas contra a morte são lidas da ficha, que muda em `characters`
	useEffect(() => {
		if (!sceneId) {
			previous.current = null;
			return;
		}
		openBattleLog(`${user?.id ?? "visita"}:${sceneId}`);
		if (staff && user?.id) openSpellFollow(user.id);
		const visible = tokens.filter(
			(token) => token.sceneId === sceneId && visibleIds.has(token.id),
		);
		const names = new Map(visible.map((token) => [token.id, token.name]));
		const current = combatants.find(({ id }) => id === turnId);
		const holder = current && tokens.find(({ id }) => id === current.tokenId);
		// Ao abrir a mesa a ordem chega antes das peças. Sem a peça da vez, ainda
		// não dá para dizer de quem ela é.
		const ready =
			combatScene === sceneId && status === "ready" && !(current && !holder);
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
					: view.kind === "turn" && holder
						? {
								key: view.combatantId,
								name: names.get(view.tokenId) ?? null,
								mine: !staff && ownsToken(holder, user?.id),
								passing:
									skipDefeated && fallenKind(holder, stamp) === "defeated",
							}
						: // A peça que só apareceu agora não passou a vez a ninguém.
							{ key: turnId ?? "mestre", name: null },
			tokens: new Map(
				visible.map((token) => {
					const fallen = fallenKind(token, stamp);
					// Com o dado no ar, o estado novo ainda não é notícia.
					const before = previous.current?.tokens.get(token.id);
					const saves =
						fallen === "down" ? tokenDeathSaves(token.id) : undefined;
					return [
						token.id,
						{
							name: token.name,
							vitals: getTokenVitals(token, stamp),
							fallen,
							death: deathRolling ? before?.death : saves && deathState(saves),
						},
					];
				}),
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
		skipDefeated,
		characters,
		deathRolling,
	]);
	return null;
}
