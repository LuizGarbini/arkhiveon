import type { Character } from "../store/types";
import type { OrdemAtributos } from "./calculations";

/**
 * Onde a ficha guarda os atributos de Ordem: FOR no topo (chave padrão) e os
 * demais em `systemAttributes`.
 */
export function ordemAttributesToSheet(
	atributos: OrdemAtributos,
): Required<Pick<Character, "strength" | "systemAttributes">> {
	return {
		strength: atributos.for,
		systemAttributes: {
			agility: atributos.agi,
			intellect: atributos.int,
			presence: atributos.pre,
			vigor: atributos.vig,
		},
	};
}

/** Campos de texto que a ficha de Ordem mostra (`systemFields`). */
export function ordemSystemFields(input: {
	nex: number;
	origem?: string;
	trilha?: string;
	patente?: string;
	pe?: number;
	peMax?: number;
	defesa?: number;
}): Record<string, string> {
	const fields: Record<string, string> = {};
	for (const [key, value] of Object.entries(input)) {
		if (value !== undefined && value !== "") fields[key] = String(value);
	}
	return fields;
}
