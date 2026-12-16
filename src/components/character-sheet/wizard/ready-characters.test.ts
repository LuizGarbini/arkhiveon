import { expect, it } from "vitest";
import { calculateAbilityModifier, computeEffectiveStats } from "@/core/rules";
import { spellSlotsOf } from "@/core/rules/spell-slots";
import { buildCharacterFormDefaults } from "../helpers";
import { buildNewCharacter } from "./new-character";
import { READY_CHARACTERS, readyCharacterValues } from "./ready-characters";

const HIT_DIE: Record<string, number> = {
	Guerreiro: 10,
	Ladino: 8,
	Clérigo: 8,
	Mago: 6,
};
/** Armadura já somada ao escudo, e quanto da Destreza entra. */
const ARMOR: Record<string, [number, boolean]> = {
	marta: [18, false],
	nilo: [11, true],
	odila: [18, false],
	teo: [10, true],
};

it.each(READY_CHARACTERS)(
	"$id tem números que fecham com as regras",
	(ready) => {
		const values = {
			...buildCharacterFormDefaults({ system: "dnd5e" }, { forCreation: true }),
			...readyCharacterValues(ready),
		};
		const saved = buildNewCharacter(values, { system: "dnd5e", modules: [] });
		const stats = computeEffectiveStats(
			{ ...saved, id: "x", createdAt: 0 },
			new Map(),
		);
		const mod = (score: number) => calculateAbilityModifier(score);

		// Anão da colina ganha 1 PV por nível.
		const extra = ready.id === "odila" ? 1 : 0;
		expect(saved.healthMax).toBe(
			HIT_DIE[saved.class] + mod(saved.constitution) + extra,
		);
		expect(saved.health).toBe(saved.healthMax);
		const [armor, agile] = ARMOR[ready.id];
		expect(stats.ac.total).toBe(armor + (agile ? mod(saved.dexterity) : 0));
		expect(stats.initiative.total).toBe(mod(saved.dexterity));
		if (saved.spellcastingClass) {
			const casting =
				saved.class === "Mago" ? saved.intelligence : saved.wisdom;
			expect(saved.spellSaveDc).toBe(8 + 2 + mod(casting));
			expect(saved.spellAttackBonus).toBe(2 + mod(casting));
			expect(spellSlotsOf(saved).slots["1"]).toMatchObject({ total: 2 });
		}
	},
);

it("duas fichas do mesmo personagem não dividem objetos do inventário", () => {
	const [marta] = READY_CHARACTERS;
	const [a] = readyCharacterValues(marta).inventoryList ?? [];
	const [b] = readyCharacterValues(marta).inventoryList ?? [];
	expect(a.id).not.toBe(b.id);
});
