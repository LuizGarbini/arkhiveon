import type { Character } from "@/lib/store/types";
import { rollOnTable } from "./feed-sync";
import { useRollInAir } from "./roll-reveal";
import { useRollStore } from "./roll-store";

export const DEATH_SAVE_LABEL = "Teste contra a morte";

export type DeathSaves = Character["deathSaves"];
export type DeathState = "dying" | "stable" | "dead";
export type DeathRoll = {
	natural: number;
	saves: DeathSaves;
	/** 20 natural: volta com 1 PV e as marcas zeram. */
	revived: boolean;
	text: string;
};

export function usesDeathSaves(system: string | undefined): boolean {
	return system === "dnd5e" || system === "dnd2024";
}

export function deathState(saves: DeathSaves | undefined): DeathState {
	if ((saves?.failures ?? 0) >= 3) return "dead";
	return (saves?.successes ?? 0) >= 3 ? "stable" : "dying";
}

/** O último teste contra a morte desta ficha ainda está no ar. */
export function useDeathRollInAir(characterId: string | null): boolean {
	const rollId = useRollStore(
		(state) =>
			state.entries
				.filter(
					(entry) =>
						entry.label === DEATH_SAVE_LABEL &&
						(!characterId ||
							!entry.characterId ||
							entry.characterId === characterId),
				)
				.at(-1)?.id,
	);
	return useRollInAir(rollId);
}

/** O que o d20 diz. É também o texto que a mesa lê no histórico. */
export function deathRollText(natural: number): string {
	if (natural === 20) return "20 natural: volta com 1 PV";
	if (natural === 1) return "1 natural: duas falhas";
	return natural >= 10 ? "Sucesso" : "Falha";
}

export function applyDeathRoll(
	saves: DeathSaves | undefined,
	natural: number,
): DeathRoll {
	const { successes = 0, failures = 0 } = saves ?? {};
	const revived = natural === 20;
	const next = revived
		? { successes: 0, failures: 0 }
		: natural >= 10
			? { successes: Math.min(3, successes + 1), failures }
			: {
					successes,
					failures: Math.min(3, failures + (natural === 1 ? 2 : 1)),
				};
	return { natural, saves: next, revived, text: deathRollText(natural) };
}

/**
 * Rola no servidor, à vista da mesa, e marca na ficha. O dado já está no
 * histórico quando a marcação falha: aí quem marca é a pessoa, sem rolar outra.
 */
export async function rollDeathSave(input: {
	campaignId: string;
	sceneId: string;
	characterId: string | null;
	saves: DeathSaves | undefined;
	mark: (saves: DeathSaves) => Promise<boolean>;
}): Promise<
	| ({ ok: true; rollId: string; marked: boolean } & DeathRoll)
	| { ok: false; message: string }
> {
	const rolled = await rollOnTable({
		campaignId: input.campaignId,
		sceneId: input.sceneId,
		characterId: input.characterId,
		formula: "1d20",
		secret: false,
		label: DEATH_SAVE_LABEL,
	});
	if (!rolled.ok) return rolled;
	const roll = applyDeathRoll(input.saves, rolled.total);
	const marked = await input.mark(roll.saves);
	return { ok: true, rollId: rolled.rollId, marked, ...roll };
}
