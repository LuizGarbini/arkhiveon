import { createDefaultSheetLayout } from "@/lib/sheet-modules";
import { characterDefaults } from "@/lib/store/character-slice";
import type { Character } from "@/lib/store/types";
import type { StudioDraftEnemy } from "./studio-draft";

export function studioEnemySheet(
	enemy: StudioDraftEnemy,
	createdAt: number,
): Omit<Character, "id"> | undefined {
	if (!enemy.combat) return undefined;
	return {
		...characterDefaults,
		createdAt,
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
