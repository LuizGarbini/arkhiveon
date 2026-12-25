/**
 * Atributos e unidade de deslocamento por sistema. Só dados: o app nativo
 * (`apps/mobile`) lê daqui sem carregar ícones nem o store da versão web.
 */
export interface SystemAttribute {
	key: string;
	label: string;
}

export const SYSTEM_ATTRIBUTES = {
	default: [
		{ key: "strength", label: "FOR" },
		{ key: "dexterity", label: "DES" },
		{ key: "constitution", label: "CON" },
		{ key: "intelligence", label: "INT" },
		{ key: "wisdom", label: "SAB" },
		{ key: "charisma", label: "CAR" },
	],
	vampire: [
		{ key: "strength", label: "FOR" },
		{ key: "dexterity", label: "DES" },
		{ key: "stamina", label: "VIG" },
		{ key: "charisma", label: "CAR" },
		{ key: "manipulation", label: "MAN" },
		{ key: "composure", label: "AUT" },
		{ key: "intelligence", label: "INT" },
		{ key: "wits", label: "RAC" },
		{ key: "resolve", label: "PER" },
	],
	coc: [
		{ key: "strength", label: "FOR" },
		{ key: "constitution", label: "CON" },
		{ key: "size", label: "TAM" },
		{ key: "dexterity", label: "DES" },
		{ key: "appearance", label: "APA" },
		{ key: "intelligence", label: "INT" },
		{ key: "power", label: "POD" },
		{ key: "education", label: "EDU" },
	],
	ordem: [
		{ key: "agility", label: "AGI" },
		{ key: "strength", label: "FOR" },
		{ key: "intellect", label: "INT" },
		{ key: "presence", label: "PRE" },
		{ key: "vigor", label: "VIG" },
	],
	fallout2d20: [
		{ key: "strength", label: "STR" },
		{ key: "perception", label: "PER" },
		{ key: "endurance", label: "END" },
		{ key: "charisma", label: "CHA" },
		{ key: "intelligence", label: "INT" },
		{ key: "agility", label: "AGI" },
		{ key: "luck", label: "LCK" },
	],
	"3det": [
		{ key: "power", label: "POD" },
		{ key: "skill", label: "HAB" },
		{ key: "resistance", label: "RES" },
	],
	sacramento: [
		{ key: "gunslinger", label: "PIS" },
		{ key: "brute", label: "BRO" },
		{ key: "cold", label: "FRI" },
	],
	generic: [
		{ key: "a1", label: "A1" },
		{ key: "a2", label: "A2" },
		{ key: "a3", label: "A3" },
		{ key: "a4", label: "A4" },
		{ key: "a5", label: "A5" },
		{ key: "a6", label: "A6" },
	],
} satisfies Record<string, SystemAttribute[]>;

const FEET_SYSTEMS = new Set<string>(["dnd5e", "dnd2024", "pathfinder"]);

export function systemAttributes(system: string): SystemAttribute[] {
	return (
		(SYSTEM_ATTRIBUTES as Record<string, SystemAttribute[]>)[system] ??
		SYSTEM_ATTRIBUTES.default
	);
}

export function systemSpeedUnit(system: string): "m" | "ft" {
	return FEET_SYSTEMS.has(system) ? "ft" : "m";
}
