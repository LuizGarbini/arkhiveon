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
	return {
		...sanitizeCharacterFormValues(values, { emptyToZero: true }),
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
