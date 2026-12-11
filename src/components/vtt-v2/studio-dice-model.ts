import { parseDiceFormula } from "@/lib/vtt/dice";

export type TrayDie = {
	sides: 4 | 6 | 8 | 10 | 12 | 20;
	landed: number;
	tens?: boolean;
};

export function studioDiceForTray(roll: {
	formula: string;
	values: readonly number[];
}): TrayDie[] | null {
	const { pools } = parseDiceFormula(roll.formula);
	let index = 0;
	const dice: TrayDie[] = [];
	for (const { faces, count } of pools) {
		for (let die = 0; die < count; die++) {
			const landed = roll.values[index++];
			if (faces === 100) {
				dice.push(
					{ sides: 10, landed: Math.floor((landed % 100) / 10), tens: true },
					{ sides: 10, landed: landed % 10, tens: false },
				);
			} else if (
				faces === 4 ||
				faces === 6 ||
				faces === 8 ||
				faces === 10 ||
				faces === 12 ||
				faces === 20
			) {
				dice.push({ sides: faces, landed });
			} else {
				return null;
			}
			if (dice.length > 8) return null;
		}
	}
	return dice;
}
