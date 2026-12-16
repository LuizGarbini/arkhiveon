import { useMemo } from "react";
import {
	calculateProficiencyBonus,
	type EffectiveStats,
	getEquippedWeaponAttacks,
	resolveLinkedInventory,
	weaponUsesAmmunition,
} from "@/core/rules";
import type { Character, Item } from "@/lib/store/types";

const SHOOTS =
	/\b(arco|besta|funda|zarabatana|dardo|rede|pistola|mosquete|rifle|bow|crossbow|sling|blowgun|dart|net|pistol|musket)/i;

/**
 * Arma sem alcance na ficha: as de corpo a corpo alcançam a casa vizinha (ou
 * duas, com a propriedade Alcance). De disparo ou arremesso, sem o número, a
 * mesa não arrisca um palpite.
 */
function assumedReach(name: string, properties?: readonly string[]) {
	if (
		SHOOTS.test(name) ||
		properties?.some((key) => ["ammunition", "loading", "thrown"].includes(key))
	)
		return undefined;
	return properties?.includes("reach") ? "3 m" : "1,5 m";
}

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
		const range = item?.weapon?.range?.trim() || entry?.weapon?.range?.trim();
		return {
			attack,
			range: range || undefined,
			reach: range
				? undefined
				: assumedReach(attack.name, item?.weapon?.properties),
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
