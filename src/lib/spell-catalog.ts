import type { Spell } from "@/lib/store/types";

const ALIASES = {
	alarme: "Alarm",
	"armadura arcana": "Mage Armor",
	"bola de fogo": "Fireball",
	"cura completa em massa": "Mass Heal",
	"curar ferimentos": "Cure Wounds",
	"curar ferimentos em massa": "Mass Cure Wounds",
	"misseis magicos": "Magic Missile",
	"passo nebuloso": "Misty Step",
	perdicao: "Bane",
	revivificar: "Revivify",
	"espinho mental": "Mind Spike Espiga Mental",
	"espiga mental": "Mind Spike Espinho Mental",
	"sopro do dragao": "Dragon's Breath Sopro de Dragão",
	"sopro de dragao": "Dragon's Breath Sopro do Dragão",
} as const satisfies Record<string, string>;

export function normalizeSpellSearch(value: string) {
	return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function spellSearchName(spell: Spell) {
	const name = normalizeSpellSearch(spell.name);
	const baseName = name.split(" (")[0];
	const aliases = (ALIASES as Readonly<Record<string, string>>)[baseName];
	return aliases ? `${name} ${normalizeSpellSearch(aliases)}` : name;
}

export function sameSpell(a: Spell, b: Spell) {
	return a.id === b.id || a.name.toLowerCase() === b.name.toLowerCase();
}
