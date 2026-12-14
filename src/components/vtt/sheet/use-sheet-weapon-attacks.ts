import { useMemo } from "react";
import {
	calculateProficiencyBonus,
	type EffectiveStats,
	getEquippedWeaponAttacks,
	resolveLinkedInventory,
	weaponUsesAmmunition,
} from "@/core/rules";
import type { Character, Item } from "@/lib/store/types";

export function sheetWeaponAttacks(
	character: Character,
	stats: EffectiveStats,
	itemsById: ReadonlyMap<string, Item>,
) {
	const proficiency =
		character.proficiencyBonus ||
		calculateProficiencyBonus(character.level || 1);
	const blocked = new Set(stats.blockedByTwoHanded.map((l) => l.entry.id));
	const resolved = resolveLinkedInventory(
		character.inventoryList,
		itemsById,
	).filter((entry) => !blocked.has(entry.id));
	return getEquippedWeaponAttacks(
		resolved,
		stats.scores,
		proficiency,
		stats.weaponBonuses,
	).map((attack) => {
		const entry = resolved.find((e) => e.id === attack.itemId);
		const item = entry?.campaignItemId
			? itemsById.get(entry.campaignItemId)
			: undefined;
		return {
			attack,
			range: item?.weapon?.range?.trim(),
			// Arco, besta…: o acerto rola igual, mas a munição se gasta na ficha.
			ranged: weaponUsesAmmunition(item?.weapon?.properties),
		};
	});
}

export function useSheetWeaponAttacks(
	character: Character,
	stats: EffectiveStats,
	itemsById: ReadonlyMap<string, Item>,
) {
	return useMemo(
		() => sheetWeaponAttacks(character, stats, itemsById),
		[character, stats, itemsById],
	);
}
