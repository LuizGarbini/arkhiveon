import {
	calculateProficiencyBonus,
	calculateSavingThrowModifier,
	characterAttributeScore,
	type EffectiveStats,
} from "@/core/rules";
import type { Character, WeaponAbility } from "@/lib/store/types";

export function sheetSavingThrow(
	character: Character,
	stats: Pick<EffectiveStats, "abilities" | "saves">,
	ability: WeaponAbility,
) {
	return calculateSavingThrowModifier({
		abilityScore:
			stats.abilities[ability]?.total ??
			characterAttributeScore(character, ability),
		proficiencyBonus:
			character.proficiencyBonus ||
			calculateProficiencyBonus(character.level || 1),
		isProficient: Boolean(character.savingThrowProficiencies?.[ability]),
		miscBonus: stats.saves.total,
		customBonus: character.savingThrowBonuses?.[ability],
	});
}
