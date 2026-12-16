import { calculateAbilityModifier } from "@/core/rules";
import { normalizeModuleOrders } from "@/lib/sheet-modules";
import type { RpgSystem, SheetModuleConfig } from "@/lib/store";
import { resolveSheetHealth, sanitizeCharacterFormValues } from "../helpers";
import type { CharacterFormValues } from "../types";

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
		sheetLayout: {
			version: 1,
			template: system,
			modules: normalizeModuleOrders(modules),
		},
		customTemplateId: layoutTemplateId,
	};
}
