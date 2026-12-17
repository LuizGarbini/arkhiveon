import { create } from "zustand";
import type { SpellPlan } from "./spell-plan";
import { readTab, writeTab } from "./tab-storage";

/**
 * O que falta da última magia de cada ficha. Fica fora da ficha: no celular ela
 * fecha para marcar a área, e recarregar a página não apaga o passo seguinte.
 */
export type SpellNext = { spellId: string; plan: SpellPlan; at: number };

const KEY = "arkhiveon-spell-next";
const VALID_MS = 60 * 60 * 1000;

function stored(): Record<string, SpellNext> {
	const value = readTab(KEY);
	if (!value || typeof value !== "object" || Array.isArray(value)) return {};
	return Object.fromEntries(
		Object.entries(value as Record<string, SpellNext>).filter(
			([, next]) => next?.plan?.name && Date.now() - next.at < VALID_MS,
		),
	);
}

export const useSpellNext = create<{ byOwner: Record<string, SpellNext> }>(
	() => ({ byOwner: stored() }),
);

export function setSpellNext(
	owner: string,
	next: Pick<SpellNext, "spellId" | "plan"> | null,
) {
	const { [owner]: _, ...others } = useSpellNext.getState().byOwner;
	const byOwner = next
		? { ...others, [owner]: { ...next, at: Date.now() } }
		: others;
	useSpellNext.setState({ byOwner });
	writeTab(KEY, byOwner);
}
