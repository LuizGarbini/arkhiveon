import {
	calculateAbilityModifier,
	calculateEffectiveHealthMax,
	calculateProficiencyBonus,
	calculateSavingThrowModifier,
	calculateSkillModifier,
	characterAttributeScore,
	computeEffectiveStats,
	computePassivePerception,
	getEquippedWeaponAttacks,
	isWeaponAbilityKey,
	resolveLinkedInventory,
	type SkillProficiencyLevel,
} from "@/core/rules";
import { DND5E_SKILLS } from "@/core/rules/dnd5e-skills";
import { type Character, type Item, RPG_SYSTEMS } from "@/lib/store/types";
import { systemAttributes } from "@/lib/system-attributes";
import { nexOf, ordemClasses } from "./ordem";

export const isDnd5 = (system: string) =>
	system === "dnd5e" || system === "dnd2024";
/** Sistemas em que o atributo vira modificador de d20. */
const usesModifiers = (system: string) =>
	isDnd5(system) || ["dnd35", "pathfinder", "tormenta20"].includes(system);

export const systemName = (system: string | undefined) =>
	RPG_SYSTEMS.find((s) => s.value === system)?.label ?? "Sistema próprio";

/** O nível vem antes: é o que não pode sumir quando a linha é cortada. */
export function classLine(character: Character): string {
	const ordem = character.system === "ordem";
	const className = ordem
		? (ordemClasses.find((option) => option.value === character.class)?.label ??
			character.class)
		: character.class;
	const job = [className, character.subclass].filter(Boolean).join(" · ");
	return [
		ordem
			? `NEX ${nexOf(character)}%`
			: character.level
				? `Nível ${character.level}`
				: "",
		job || character.race,
	]
		.filter(Boolean)
		.join(" · ");
}

export const healthMax = (character: Character) =>
	calculateEffectiveHealthMax({
		baseHealthMax: character.healthMax,
		level: character.level,
		featsList: character.featsList,
		system: character.system,
	});

/** Fora do d20 o atributo não vira modificador: o dano é só o da arma. */
const plainScores = {
	strength: 10,
	dexterity: 10,
	constitution: 10,
	intelligence: 10,
	wisdom: 10,
	charisma: 10,
};

export function sheetNumbers(
	character: Character,
	items: ReadonlyMap<string, Item>,
) {
	const stats = computeEffectiveStats(character, items);
	const proficiency =
		character.proficiencyBonus ||
		calculateProficiencyBonus(character.level || 1);
	const modifiers = usesModifiers(character.system);
	const dnd = isDnd5(character.system);
	const blocked = new Set(stats.blockedByTwoHanded.map((l) => l.entry.id));
	return {
		stats,
		proficiency,
		abilities: systemAttributes(character.system).map(({ key, label }) => {
			const score = isWeaponAbilityKey(key)
				? stats.scores[key]
				: characterAttributeScore(character, key);
			const proficient = character.savingThrowProficiencies?.[key] === true;
			return {
				key,
				label,
				score,
				modifier: modifiers ? calculateAbilityModifier(score) : null,
				proficient,
				save:
					dnd && isWeaponAbilityKey(key)
						? calculateSavingThrowModifier({
								abilityScore: score,
								proficiencyBonus: proficiency,
								isProficient: proficient,
								miscBonus: stats.saves.total,
								customBonus: character.savingThrowBonuses?.[key],
							})
						: null,
			};
		}),
		skills: dnd
			? DND5E_SKILLS.map((skill) => {
					const level: SkillProficiencyLevel =
						character.skillProficiencies?.[skill.id] ?? "none";
					return {
						id: skill.id,
						name: skill.name,
						short: skill.attributeShort,
						level,
						modifier: calculateSkillModifier({
							attributeScore: stats.scores[skill.attributeKey],
							proficiencyBonus: proficiency,
							proficiencyLevel: level,
						}),
					};
				})
			: [],
		attacks: getEquippedWeaponAttacks(
			resolveLinkedInventory(character.inventoryList, items).filter(
				(entry) => !blocked.has(entry.id),
			),
			modifiers ? stats.scores : plainScores,
			proficiency,
			stats.weaponBonuses,
		),
		passivePerception: dnd
			? computePassivePerception(character, stats.scores.wisdom)
			: null,
	};
}

export type SheetNumbers = ReturnType<typeof sheetNumbers>;

export const signed = (value: number) =>
	value < 0 ? `−${Math.abs(value)}` : `+${value}`;
