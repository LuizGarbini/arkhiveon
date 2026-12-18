import { createDefaultSheetLayout } from "@/lib/sheet-modules";
import { characterDefaults } from "@/lib/store/character-slice";
import type { Character } from "@/lib/store/types";
import type { StudioDraftEnemy } from "./studio-draft";
import type { TokenSheetRow } from "./token-sheet";

export function studioEnemySheet(
	enemy: StudioDraftEnemy,
	createdAt: number,
): (Omit<Character, "id"> & { studioEncounterTokenId: string }) | undefined {
	if (!enemy.combat) return undefined;
	return {
		...characterDefaults,
		createdAt,
		studioEncounterTokenId: enemy.id,
		system: "dnd2024",
		sheetLayout: createDefaultSheetLayout("dnd2024"),
		characterName: enemy.name,
		health: enemy.hp,
		healthMax: enemy.hp,
		armorClass: enemy.combat.armorClass,
		strength: 12,
		proficiencyBonus: 2,
		speed: 30,
		speedUnit: "ft",
		inventoryList: [
			{
				id: `${enemy.id}-weapon`,
				name: enemy.combat.weaponName,
				location: "equipped",
				slot: "mainHand",
				category: "weapon",
				quantity: 1,
				weightLbs: 0,
				weapon: {
					damageDice: "1d6",
					damageType: enemy.combat.damageType,
					ability: "strength",
					proficient: true,
				},
			},
		],
	};
}

// The identifier stays inside the private sheet, and cannot classify a copied clone.
export function isStudioEncounterEnemy(row: TokenSheetRow | undefined) {
	if (
		!row ||
		!row.data ||
		typeof row.data !== "object" ||
		Array.isArray(row.data)
	)
		return false;
	const { studioEncounterTokenId, inventoryList } = row.data;
	if (typeof studioEncounterTokenId === "string")
		return studioEncounterTokenId === row.token_id;
	// Exports made before the marker already assigned this exact weapon ID.
	return (
		Array.isArray(inventoryList) &&
		inventoryList.some(
			(item) =>
				item &&
				typeof item === "object" &&
				!Array.isArray(item) &&
				item.id === `${row.token_id}-weapon`,
		)
	);
}
