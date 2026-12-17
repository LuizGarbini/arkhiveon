import { keptDieIndex, parseDiceFormula } from "@/lib/vtt/dice";

export type TrayDie = {
	sides: 4 | 6 | 8 | 10 | 12 | 20;
	landed: number;
	tens?: boolean;
	keep?: "kept" | "discarded";
};

const MAX_PHYSICAL_DICE = 8;
const LIVE_COMBAT_MS = 2600;
const MIN_THROW_MS = 1200;

// Cada tela simula as próprias colisões. Em um ataque público, a hora
// da jogada ancora a chegada, inclusive quando os workers levam tempos
// diferentes para preparar a trajetória. Reproduza sempre a curva inteira.
export function dicePlaybackMs(
	frameCount: number,
	rolledAt: number | undefined,
	now: number,
) {
	const natural = Math.max(1, Math.min(3300, (frameCount - 1) * (1000 / 60)));
	if (rolledAt === undefined) return natural;
	const age = now - rolledAt;
	// Uma rolagem enfileirada ou relógios distantes não devem causar um salto.
	if (!Number.isFinite(age) || age < -200 || age >= LIVE_COMBAT_MS)
		return natural;
	return Math.max(MIN_THROW_MS, LIVE_COMBAT_MS - age);
}

export function studioDiceForTray(roll: {
	formula: string;
	values: readonly number[];
}) {
	const { pools, keep } = parseDiceFormula(roll.formula);
	const kept = keep ? keptDieIndex(keep, roll.values) : undefined;
	let index = 0;
	const dice: TrayDie[] = [];
	let shownCount = 0;
	for (const { faces, count } of pools) {
		for (let die = 0; die < count; die++) {
			const landed = roll.values[index];
			const choice =
				kept === undefined ? undefined : index === kept ? "kept" : "discarded";
			index++;
			if (faces === 100 && dice.length + 2 <= MAX_PHYSICAL_DICE) {
				dice.push(
					{ sides: 10, landed: Math.floor((landed % 100) / 10), tens: true },
					{ sides: 10, landed: landed % 10, tens: false },
				);
				shownCount++;
			} else if (
				dice.length < MAX_PHYSICAL_DICE &&
				(faces === 4 ||
					faces === 6 ||
					faces === 8 ||
					faces === 10 ||
					faces === 12 ||
					faces === 20)
			) {
				dice.push({ sides: faces, landed, ...(choice && { keep: choice }) });
				shownCount++;
			}
		}
	}
	return { dice, shownCount, rolledCount: index };
}
