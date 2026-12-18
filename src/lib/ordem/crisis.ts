import type { Character } from "@/lib/store/types";
import { ordemResources } from "./resources";

export type OrdemCrisisKind = "dying" | "insane";

/** No terceiro turno na mesma cena o estado vira definitivo. */
export const ORDEM_CRISIS_TURNS = 3;

const FIELD: Record<OrdemCrisisKind, string> = {
	dying: "turnosMorrendo",
	insane: "turnosEnlouquecendo",
};

/** Turnos já contados nesta cena (0 a 3). */
export function ordemCrisisTurns(
	character: Character,
	kind: OrdemCrisisKind,
): number {
	const turns = Math.trunc(Number(character.systemFields?.[FIELD[kind]]));
	return Number.isFinite(turns)
		? Math.max(0, Math.min(ORDEM_CRISIS_TURNS, turns))
		: 0;
}

export function ordemCrisisPatch(
	character: Character,
	kind: OrdemCrisisKind,
	turns: number,
): Partial<Character> {
	const next = Math.max(0, Math.min(ORDEM_CRISIS_TURNS, Math.trunc(turns)));
	return {
		systemFields: { ...character.systemFields, [FIELD[kind]]: String(next) },
	};
}

/**
 * Estados ativos: morrendo com 0 PV, enlouquecendo com 0 de Sanidade. Ficha sem
 * Sanidade máxima ainda não foi preenchida e não conta.
 */
export function ordemCrises(
	character: Character,
	hpCurrent: number | null,
): OrdemCrisisKind[] {
	const { sanity } = ordemResources(character);
	const crises: OrdemCrisisKind[] = [];
	if (hpCurrent === 0) crises.push("dying");
	if (sanity.max > 0 && sanity.current === 0) crises.push("insane");
	return crises;
}
