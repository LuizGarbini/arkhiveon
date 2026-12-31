import { calculateAbilityModifier } from "@/core/rules";
import { characterAttributeScore } from "@/core/rules/ability-scores";
import {
	calculateDefesa,
	calculatePE,
	calculatePV,
	calculateSAN,
	levelToNex,
	type OrdemClasse,
} from "@/lib/ordem/calculations";
import { normalizeModuleOrders } from "@/lib/sheet-modules";
import type { RpgSystem, SheetModuleConfig } from "@/lib/store";
import { resolveSheetHealth, sanitizeCharacterFormValues } from "../helpers";
import type { CharacterFormValues } from "../types";

const ORDEM_CLASSES: readonly OrdemClasse[] = [
	"combatente",
	"especialista",
	"ocultista",
];

const filled = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);

/** Classe de Ordem escolhida na ficha, se for uma das três do livro. */
export function ordemClassOf(value: unknown): OrdemClasse | undefined {
	const chosen = String(value ?? "")
		.trim()
		.toLowerCase();
	return ORDEM_CLASSES.find((name) => name === chosen);
}

/**
 * Agente novo: PV, Sanidade, PE e Defesa que ficaram vazios saem da classe, do
 * NEX e dos atributos, como na importação do C.R.I.S. O que foi digitado fica.
 * Sem classe conhecida só a Defesa (10 + Agilidade) é calculada.
 */
export function ordemStartingStats(
	values: CharacterFormValues,
	saved: CharacterFormValues,
): Partial<CharacterFormValues> {
	const stats: Partial<CharacterFormValues> = {};
	if (!filled(values.armorClass)) {
		stats.armorClass = calculateDefesa(
			characterAttributeScore(saved, "agility"),
		);
	}
	const classe = ordemClassOf(saved.class);
	if (!classe) return stats;

	const nex = levelToNex(saved.level);
	if (!filled(values.health) && !filled(values.healthMax)) {
		const pv = calculatePV(
			classe,
			characterAttributeScore(saved, "vigor"),
			nex,
		);
		stats.health = pv;
		stats.healthMax = pv;
	}
	if (!filled(values.sanity) && !filled(values.sanityMax)) {
		const san = calculateSAN(classe, nex);
		stats.sanity = san;
		stats.sanityMax = san;
	}
	const fields = saved.systemFields ?? {};
	if (!fields.pe && !fields.peMax) {
		const pe = calculatePE(
			classe,
			characterAttributeScore(saved, "presence"),
			nex,
		);
		stats.effort = pe;
		stats.effortMax = pe;
		stats.systemFields = { ...fields, pe: String(pe), peMax: String(pe) };
	}
	return stats;
}

/** Dados que o assistente grava. A revisão usa os mesmos, para não divergir. */
export function buildNewCharacter(
	values: CharacterFormValues,
	{
		system,
		modules,
		layoutTemplateId,
	}: {
		system: RpgSystem;
		modules: SheetModuleConfig[];
		layoutTemplateId?: string;
	},
): CharacterFormValues {
	const saved = sanitizeCharacterFormValues(values, { emptyToZero: true });
	return {
		...saved,
		// CA vazia não vira 0: sem armadura, o D&D conta 10 mais a Destreza.
		...((system === "dnd5e" || system === "dnd2024") &&
			!Number.isFinite(values.armorClass) && {
				armorClass: 10 + calculateAbilityModifier(saved.dexterity || 10),
			}),
		// Campo de PV vazio não pode virar 0/0 nem 0/máximo (bug 05).
		...resolveSheetHealth(values),
		...(system === "ordem" && ordemStartingStats(values, saved)),
		sheetLayout: {
			version: 1,
			template: system,
			modules: normalizeModuleOrders(modules),
		},
		customTemplateId: layoutTemplateId,
	};
}
