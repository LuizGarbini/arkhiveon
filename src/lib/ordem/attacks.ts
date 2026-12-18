import { characterAttributeScore } from "@/core/rules/ability-scores";
import type {
	Character,
	InventoryItem,
	OrdemWeaponMode,
	OrdemWeaponStats,
} from "@/lib/store/types";
import { type ParsedDiceFormula, tryParseDiceFormula } from "@/lib/vtt/dice";
import { type KeepPool, ordemCheckPool } from "@/lib/vtt/keep-roll";
import { ordemSkillBonuses } from "./skills";

interface ModeRule {
	label: string;
	skill: "luta" | "pontaria";
	attack: "strength" | "agility";
	/** Atributo somado ao dano; armas de disparo e de fogo não somam. */
	damage: "strength" | "agility" | null;
}

export const ORDEM_WEAPON_MODES: Record<OrdemWeaponMode, ModeRule> = {
	melee: {
		label: "Corpo a corpo",
		skill: "luta",
		attack: "strength",
		damage: "strength",
	},
	agile: {
		label: "Corpo a corpo ágil",
		skill: "luta",
		attack: "agility",
		damage: "agility",
	},
	thrown: {
		label: "Arremesso",
		skill: "pontaria",
		attack: "agility",
		damage: "strength",
	},
	ranged: {
		label: "Disparo ou fogo",
		skill: "pontaria",
		attack: "agility",
		damage: null,
	},
};

export interface OrdemAttack {
	id: string;
	name: string;
	mode: OrdemWeaponMode;
	pool: KeepPool;
	bonus: number;
	damage: string;
	/** Dano do acerto crítico: só os dados multiplicam. */
	critDamage: string | null;
	/** "19/x3": a partir de que dado e por quanto multiplica. */
	critLabel: string;
}

function buildFormula(
	parsed: ParsedDiceFormula,
	flat: number,
	times = 1,
): string | null {
	const dice = parsed.pools
		.map((pool) => `${pool.count * times}d${pool.faces}`)
		.join("+");
	const modifier = parsed.modifier + flat;
	const signed =
		modifier === 0 ? "" : modifier > 0 ? `+${modifier}` : String(modifier);
	return tryParseDiceFormula(dice + signed)?.formula ?? null;
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
	const number = Number(value);
	return value !== undefined && Number.isFinite(number)
		? Math.max(min, Math.min(max, Math.trunc(number)))
		: fallback;
}

/** Aceita só o que veio válido do formulário ou do banco. */
export function normalizeOrdemWeapon(
	weapon: OrdemWeaponStats,
): Required<OrdemWeaponStats> {
	return {
		damage: String(weapon.damage ?? "").trim(),
		mode: weapon.mode in ORDEM_WEAPON_MODES ? weapon.mode : "melee",
		attackBonus: clampInt(weapon.attackBonus, -50, 50, 0),
		critRange: clampInt(weapon.critRange, 2, 20, 20),
		critMultiplier: clampInt(weapon.critMultiplier, 2, 10, 2),
	};
}

const isEquippedWeapon = (item: InventoryItem) =>
	item.location === "equipped" && item.category === "weapon";

/** Ataques das armas "No corpo" que têm dano cadastrado. */
export function ordemAttacks(character: Character): OrdemAttack[] {
	const skills = ordemSkillBonuses(character.customFields);
	const attacks: OrdemAttack[] = [];
	for (const item of character.inventoryList ?? []) {
		if (!isEquippedWeapon(item) || !item.ordemWeapon) continue;
		const weapon = normalizeOrdemWeapon(item.ordemWeapon);
		const rule = ORDEM_WEAPON_MODES[weapon.mode];
		const parsed = tryParseDiceFormula(weapon.damage);
		if (!parsed) continue;
		const flat = rule.damage
			? characterAttributeScore(character, rule.damage)
			: 0;
		const damage = buildFormula(parsed, flat);
		if (!damage) continue;
		attacks.push({
			id: item.id,
			name: item.name,
			mode: weapon.mode,
			pool: ordemCheckPool(characterAttributeScore(character, rule.attack)),
			bonus: skills[rule.skill] + weapon.attackBonus,
			damage,
			critDamage: buildFormula(parsed, flat, weapon.critMultiplier),
			critLabel:
				weapon.critRange < 20
					? `${weapon.critRange}/x${weapon.critMultiplier}`
					: `x${weapon.critMultiplier}`,
		});
	}
	return attacks;
}

/** Armas "No corpo" que ainda não viram ataque por falta de dano. */
export function ordemWeaponsWithoutDamage(character: Character): string[] {
	return (character.inventoryList ?? [])
		.filter(
			(item) =>
				isEquippedWeapon(item) &&
				!tryParseDiceFormula(String(item.ordemWeapon?.damage ?? "")),
		)
		.map((item) => item.name);
}
