import type { Character } from "@/lib/store/types";
import {
	calculateAbilityModifier,
	calculateProficiencyBonus,
} from "./modifier-engine";

export type SkillProficiencyLevel =
	| "none"
	| "half"
	| "proficient"
	| "expertise";

export interface SkillCalculationInput {
	attributeScore: number;
	proficiencyBonus: number;
	proficiencyLevel: SkillProficiencyLevel;
	miscBonus?: number;
}

/**
 * Cycles skill proficiency level in table order:
 * none -> proficient -> expertise -> half (Jack of All Trades) -> none.
 */
export function nextSkillProficiencyLevel(
	current: SkillProficiencyLevel | string | undefined,
): SkillProficiencyLevel {
	switch (current) {
		case "none":
		case undefined:
		case "":
			return "proficient";
		case "proficient":
			return "expertise";
		case "expertise":
			return "half";
		default:
			return "none";
	}
}

/**
 * Calculates total skill modifier based on attribute, proficiency tier, and misc bonus.
 */
export function calculateSkillModifier({
	attributeScore,
	proficiencyBonus,
	proficiencyLevel,
	miscBonus = 0,
}: SkillCalculationInput): number {
	const baseModifier = calculateAbilityModifier(attributeScore);
	let profMultiplier = 0;

	switch (proficiencyLevel) {
		case "half":
			profMultiplier = 0.5;
			break;
		case "proficient":
			profMultiplier = 1;
			break;
		case "expertise":
			profMultiplier = 2;
			break;
		default:
			profMultiplier = 0;
			break;
	}

	const totalProficiency = Math.floor(proficiencyBonus * profMultiplier);
	return baseModifier + totalProficiency + (miscBonus || 0);
}

export function calculateSheetSkillModifier(
	character: Pick<
		Character,
		"level" | "proficiencyBonus" | "skillProficiencies"
	>,
	skillId: string,
	attributeScore: number,
) {
	return calculateSkillModifier({
		attributeScore,
		proficiencyBonus:
			character.proficiencyBonus ||
			calculateProficiencyBonus(character.level || 1),
		proficiencyLevel: character.skillProficiencies?.[skillId] ?? "none",
	});
}

/**
 * Calculates passive check score (10 + full skill modifier, supporting half/proficient/expertise).
 */
export function calculatePassiveSkillScore(
	input: SkillCalculationInput,
): number {
	return 10 + calculateSkillModifier(input);
}

/**
 * Validates whether a skill value is within valid RPG system boundaries.
 */
export function isSkillValueValid(
	value: number,
	isPercentile = false,
): boolean {
	if (typeof value !== "number" || Number.isNaN(value)) return false;
	if (isPercentile) {
		return value >= 0 && value <= 100;
	}
	return value >= -10 && value <= 50;
}

export interface SkillItemFilterable {
	key: string;
	label: string;
	attr: string;
}

/**
 * Pure filter function for skill lists based on search string and attribute filter.
 */
export function filterSkillsList<T extends SkillItemFilterable>(
	skills: T[],
	searchQuery: string,
	activeAttrFilter?: string | null,
): T[] {
	const normalizedQuery = searchQuery.trim().toLowerCase();

	return skills.filter((skill) => {
		if (activeAttrFilter && skill.attr !== activeAttrFilter) {
			return false;
		}
		if (!normalizedQuery) {
			return true;
		}
		return (
			skill.label.toLowerCase().includes(normalizedQuery) ||
			skill.key.toLowerCase().includes(normalizedQuery) ||
			skill.attr.toLowerCase().includes(normalizedQuery)
		);
	});
}
