import { characterAttributeScore } from "@/core/rules/ability-scores";
import { type KeepPool, ordemCheckPool } from "@/lib/vtt/keep-roll";
import { type GrauTreinamento, trainingDegreeToBonus } from "./calculations";

type OrdemAttributeKey =
	| "agility"
	| "strength"
	| "intellect"
	| "presence"
	| "vigor";

export interface OrdemSkill {
	/** Nome sem acento: é a chave em `customFields.pericias`. */
	id: string;
	name: string;
	attributeKey: OrdemAttributeKey;
	attributeShort: string;
}

const SHORT: Record<OrdemAttributeKey, string> = {
	agility: "AGI",
	strength: "FOR",
	intellect: "INT",
	presence: "PRE",
	vigor: "VIG",
};

function normalize(value: string): string {
	return value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

const skill = (name: string, attributeKey: OrdemAttributeKey): OrdemSkill => ({
	id: normalize(name),
	name,
	attributeKey,
	attributeShort: SHORT[attributeKey],
});

export const ORDEM_SKILLS: readonly OrdemSkill[] = [
	skill("Acrobacia", "agility"),
	skill("Adestramento", "presence"),
	skill("Artes", "presence"),
	skill("Atletismo", "strength"),
	skill("Atualidades", "intellect"),
	skill("Ciências", "intellect"),
	skill("Crime", "agility"),
	skill("Diplomacia", "presence"),
	skill("Enganação", "presence"),
	skill("Fortitude", "vigor"),
	skill("Furtividade", "agility"),
	skill("Iniciativa", "agility"),
	skill("Intimidação", "presence"),
	skill("Intuição", "presence"),
	skill("Investigação", "intellect"),
	skill("Luta", "strength"),
	skill("Medicina", "intellect"),
	skill("Ocultismo", "intellect"),
	skill("Percepção", "presence"),
	skill("Pilotagem", "agility"),
	skill("Pontaria", "agility"),
	skill("Profissão", "intellect"),
	skill("Reflexos", "agility"),
	skill("Religião", "presence"),
	skill("Sobrevivência", "intellect"),
	skill("Tática", "intellect"),
	skill("Tecnologia", "intellect"),
	skill("Vontade", "presence"),
];

export const ORDEM_SKILL_BONUS_MAX = 50;

const DEGREES: Record<string, GrauTreinamento> = {
	treinado: "treinado",
	treinada: "treinado",
	veterano: "veterano",
	veterana: "veterano",
	expert: "expert",
};

function asRecord(value: unknown): Record<string, unknown> {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}

/** Aceita número, "+5" ou o grau de treinamento por extenso. */
function parseBonus(value: unknown): number {
	if (typeof value === "string") {
		const degree = DEGREES[normalize(value)];
		if (degree) return trainingDegreeToBonus(degree);
	}
	const bonus =
		typeof value === "number" ? value : Number.parseInt(String(value), 10);
	if (!Number.isFinite(bonus)) return 0;
	return Math.max(
		-ORDEM_SKILL_BONUS_MAX,
		Math.min(ORDEM_SKILL_BONUS_MAX, Math.trunc(bonus)),
	);
}

/** "Profissão (Policial)" e "Profissão: Policial" também são Profissão. */
function matchesSkill(key: string, id: string): boolean {
	const name = normalize(key);
	return (
		name === id ||
		(name.startsWith(id) && /^\s*[(:-]/.test(name.slice(id.length)))
	);
}

/** Bônus de cada perícia, por id. A fonte é a mesma que o C.R.I.S. preenche. */
export function ordemSkillBonuses(
	customFields: unknown,
): Record<string, number> {
	const saved = Object.entries(asRecord(asRecord(customFields).pericias));
	const bonuses: Record<string, number> = {};
	for (const { id } of ORDEM_SKILLS) {
		const found =
			saved.find(([key]) => normalize(key) === id) ??
			saved.find(([key]) => matchesSkill(key, id));
		bonuses[id] = found ? parseBonus(found[1]) : 0;
	}
	return bonuses;
}

/** Novo `customFields` com o bônus trocado, sem mexer no resto. */
export function withOrdemSkillBonus(
	customFields: unknown,
	id: string,
	bonus: number,
): Record<string, unknown> {
	const fields = asRecord(customFields);
	const saved = asRecord(fields.pericias);
	const key =
		Object.keys(saved).find((name) => normalize(name) === id) ??
		Object.keys(saved).find((name) => matchesSkill(name, id)) ??
		id;
	return { ...fields, pericias: { ...saved, [key]: parseBonus(bonus) } };
}

/**
 * Iniciativa de Ordem: teste de Agilidade com o bônus da perícia. Sem bônus na
 * perícia, vale o que estiver no campo Iniciativa da ficha.
 */
export function ordemInitiative(character: object): {
	pool: KeepPool;
	bonus: number;
	agility: number;
} {
	const fields = character as Record<string, unknown>;
	const agility = characterAttributeScore(character, "agility");
	return {
		agility,
		pool: ordemCheckPool(agility),
		bonus:
			ordemSkillBonuses(fields.customFields).iniciativa ||
			parseBonus(fields.initiative),
	};
}

/** "3d20+5" nas fichas de Ordem; `null` nos outros sistemas. */
export function ordemInitiativeText(character: {
	system?: string;
}): string | null {
	if (character.system !== "ordem") return null;
	const { pool, bonus } = ordemInitiative(character);
	const signed = bonus === 0 ? "" : bonus > 0 ? `+${bonus}` : String(bonus);
	const dice = `${pool.count}d20${signed}`;
	return pool.keep === "lowest" ? `${dice} (menor)` : dice;
}
