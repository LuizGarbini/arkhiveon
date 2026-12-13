import { keptDieIndex, parseDiceFormula } from "@/lib/vtt/dice";

export type TrayDie = {
	sides: 4 | 6 | 8 | 10 | 12 | 20;
	landed: number;
	tens?: boolean;
	keep?: "kept" | "discarded";
};

const MAX_PHYSICAL_DICE = 8;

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
