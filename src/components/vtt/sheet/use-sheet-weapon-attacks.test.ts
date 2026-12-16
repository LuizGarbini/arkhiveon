import { expect, it } from "vitest";
import { computeEffectiveStats } from "@/core/rules";
import { characterDefaults } from "@/lib/store/character-slice";
import type { Character } from "@/lib/store/types";
import { sheetWeaponAttacks } from "./use-sheet-weapon-attacks";

const attackOf = (name: string, range?: string) => {
	const character = {
		...characterDefaults,
		system: "dnd5e",
		inventoryList: [
			{
				id: "arma",
				name,
				quantity: 1,
				weightLbs: 1,
				location: "equipped",
				category: "weapon",
				weapon: {
					damageDice: "1d8",
					damageType: "slashing",
					ability: "strength",
					range,
				},
			},
		],
	} as unknown as Character;
	const items = new Map();
	return sheetWeaponAttacks(
		character,
		computeEffectiveStats(character, items),
		items,
	)[0];
};

it("usa o alcance da ficha e só supõe corpo a corpo em arma que não dispara", () => {
	expect(attackOf("Adaga", "6/18 m")).toMatchObject({ range: "6/18 m" });
	expect(attackOf("Adaga", "6/18 m").reach).toBeUndefined();
	expect(attackOf("Espada longa")).toMatchObject({ reach: "1,5 m" });
	expect(attackOf("Arco curto").reach).toBeUndefined();
	expect(attackOf("Besta leve").reach).toBeUndefined();
});
