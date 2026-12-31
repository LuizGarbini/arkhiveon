/**
 * Números da revisão e de onde cada um vem. Nada é calculado aqui: as contas
 * são as da ficha (`@/core/rules`). O que o projeto não calcula aparece como
 * valor informado, e o que ficou vazio aparece como não informado.
 */
import {
	ABILITY_FULL_LABELS,
	ABILITY_KEYS,
	calculateAbilityModifier,
	calculateEffectiveHealthMax,
	calculateProficiencyBonus,
	type EffectiveStats,
	explainArmorClass,
	explainInitiative,
	formatModifier,
	proseText,
	type SumStat,
} from "@/core/rules";
import type { Character } from "@/lib/store";
import type { SystemConfig } from "@/lib/systems";
import type { CharacterFormValues } from "../types";
import { ordemClassOf } from "./new-character";

export type StatSource = "calculated" | "informed" | "default" | "missing";

export const STAT_SOURCE_LABELS: Record<StatSource, string> = {
	calculated: "Calculado",
	informed: "Informado",
	default: "Valor padrão",
	missing: "Não informado",
};

export interface ReviewStat {
	id: string;
	label: string;
	value: string;
	source: StatSource;
	origin: string;
}

export interface ReviewAbility {
	key: string;
	label: string;
	score: number;
	modifier: string;
	/** Campo vazio: a ficha conta como 10. */
	assumed: boolean;
}

const EMPTY_VALUE = "—";

function filled(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function isDnd(config: SystemConfig): boolean {
	return config.value === "dnd5e" || config.value === "dnd2024";
}

function healthStat(
	values: CharacterFormValues,
	character: Character,
): ReviewStat {
	const max = calculateEffectiveHealthMax({
		baseHealthMax: character.healthMax,
		level: character.level,
		featsList: character.featsList,
		system: character.system,
	});
	const tough = max - character.healthMax;
	const typedMax = filled(values.healthMax);
	const typedCurrent = filled(values.health) && values.health > 0;
	// Agente de Ordem com classe: o assistente calcula o PV (`ordemStartingStats`).
	const byClass =
		!typedMax &&
		!filled(values.health) &&
		character.system === "ordem" &&
		Boolean(ordemClassOf(character.class));
	const origins = [
		typedMax
			? "Máximo digitado em Combate."
			: typedCurrent
				? "O máximo repete o PV atual digitado em Combate."
				: byClass
					? "Você não informou PV. O valor vem da classe, do Vigor e do NEX."
					: `Você não informou PV. A ficha começa com ${character.healthMax}, o padrão do Arkhiveon. Ajuste conforme a sua classe.`,
	];
	if (tough > 0) {
		origins.push(`O talento Robusto soma ${tough} ao máximo.`);
	}
	if (character.health > max) {
		origins.push("O PV atual está acima do máximo. Confira em Combate.");
	}
	return {
		id: "health",
		label: "Pontos de vida",
		value: `${character.health} / ${max}`,
		source:
			tough > 0 || byClass
				? "calculated"
				: typedMax || typedCurrent
					? "informed"
					: "default",
		origin: origins.join(" "),
	};
}

function armorStat(
	values: CharacterFormValues,
	stats: EffectiveStats,
	config: SystemConfig,
): ReviewStat {
	const base = {
		id: "armorClass",
		label: isDnd(config) ? "Classe de armadura (CA)" : "CA / Defesa",
	};
	if (stats.ac.source !== "manual") {
		return {
			...base,
			value: String(stats.ac.total),
			source: "calculated",
			origin: proseText(explainArmorClass(stats.ac).sentence),
		};
	}
	if (filled(values.armorClass)) {
		return {
			...base,
			value: String(stats.ac.total),
			source: "informed",
			origin: isDnd(config)
				? "Digitada em Combate. Ao equipar uma armadura da campanha, a ficha passa a calcular."
				: "Digitada em Combate. O Arkhiveon não calcula a defesa neste sistema.",
		};
	}
	if (isDnd(config)) {
		return {
			...base,
			value: String(stats.ac.total),
			source: "calculated",
			origin: `Sem armadura: 10 mais a Destreza (${formatModifier(stats.ac.unarmored - 10)}). Se mudar a Destreza depois, ajuste em Combate.`,
		};
	}
	if (config.value === "ordem") {
		return {
			...base,
			value: String(stats.ac.total),
			source: "calculated",
			origin:
				"Sem proteção: 10 mais a Agilidade. Se mudar a Agilidade depois, ajuste em Combate.",
		};
	}
	return {
		...base,
		value: EMPTY_VALUE,
		source: "missing",
		origin: "A ficha será salva com 0 até você preencher em Combate.",
	};
}

function initiativeStat(
	values: CharacterFormValues,
	stats: EffectiveStats,
): ReviewStat {
	const base = { id: "initiative", label: "Iniciativa" };
	if (stats.initiative.source !== "manual") {
		return {
			...base,
			value: formatModifier(stats.initiative.total),
			source: "calculated",
			origin: proseText(explainInitiative(stats.initiative).sentence),
		};
	}
	return filled(values.initiative)
		? {
				...base,
				value: formatModifier(stats.initiative.total),
				source: "informed",
				origin: "Digitado na ficha.",
			}
		: {
				...base,
				value: EMPTY_VALUE,
				source: "missing",
				origin: "A ficha será salva com +0 até você preencher em Combate.",
			};
}

function proficiencyStat(character: Character): ReviewStat {
	const base = { id: "proficiency", label: "Bônus de proficiência" };
	if (character.proficiencyBonus) {
		return {
			...base,
			value: formatModifier(character.proficiencyBonus),
			source: "informed",
			origin: "Digitado na ficha.",
		};
	}
	const level = character.level || 1;
	return {
		...base,
		value: formatModifier(calculateProficiencyBonus(level)),
		source: "calculated",
		origin: `Vem do nível ${level}.`,
	};
}

function spellStat(
	id: "spellDc" | "spellAttack",
	typed: unknown,
	stat: SumStat,
): ReviewStat {
	const base = {
		id,
		label: id === "spellDc" ? "CD de magia" : "Ataque mágico",
	};
	const format = (value: number) =>
		id === "spellDc" ? String(value) : formatModifier(value);
	const items = stat.parts
		.map((part) => `${part.label} ${formatModifier(part.value)}`)
		.join(", ");
	if (!filled(typed) && !items) {
		return {
			...base,
			value: EMPTY_VALUE,
			source: "missing",
			origin:
				"O Arkhiveon não calcula este número pela classe. Preencha em Combate, na parte de Magia.",
		};
	}
	return {
		...base,
		value: format(stat.total),
		source: items ? "calculated" : "informed",
		origin: items
			? `Base ${format(stat.base)} da ficha e itens: ${items}.`
			: "Digitado em Combate. O Arkhiveon não calcula este número pela classe.",
	};
}

export function buildReviewStats(
	/** Formulário como está: distingue campo vazio de zero digitado. */
	values: CharacterFormValues,
	/** O que será gravado (`buildNewCharacter`). */
	character: Character,
	stats: EffectiveStats,
	config: SystemConfig,
): ReviewStat[] {
	const rows = [
		healthStat(values, character),
		armorStat(values, stats, config),
		initiativeStat(values, stats),
	];
	if (isDnd(config)) rows.push(proficiencyStat(character));
	if (config.showSpells) {
		const castsSpells = Boolean(
			character.spellcastingClass?.trim() ||
				character.spellAbility?.trim() ||
				character.spellsList?.length ||
				filled(values.spellSaveDc) ||
				filled(values.spellAttackBonus) ||
				stats.spellDc.parts.length ||
				stats.spellAttack.parts.length,
		);
		if (castsSpells) {
			rows.push(
				spellStat("spellDc", values.spellSaveDc, stats.spellDc),
				spellStat("spellAttack", values.spellAttackBonus, stats.spellAttack),
			);
		} else {
			rows.push({
				id: "spellDc",
				label: "CD e ataque de magia",
				value: EMPTY_VALUE,
				source: "missing",
				origin:
					"Ficha sem magia. Se o personagem conjurar, preencha em Combate.",
			});
		}
	}
	return rows;
}

/** Modificadores de atributo, só onde o projeto usa a conta do D&D. */
export function buildReviewAbilities(
	values: CharacterFormValues,
	stats: EffectiveStats,
	config: SystemConfig,
): ReviewAbility[] {
	if (!isDnd(config)) return [];
	return ABILITY_KEYS.map((key) => ({
		key,
		label: ABILITY_FULL_LABELS[key],
		score: stats.scores[key],
		modifier: formatModifier(calculateAbilityModifier(stats.scores[key])),
		assumed: !values[key],
	}));
}
