import type { WeaponAbility } from "@/lib/store/types";

/** As 18 perícias do D&D 5e, em ordem alfabética. */
export const DND5E_SKILLS: Array<{
	id: string;
	name: string;
	attributeKey: WeaponAbility;
	attributeName: string;
	attributeShort: string;
}> = [
	{
		id: "acrobatics",
		name: "Acrobacia",
		attributeKey: "dexterity",
		attributeName: "Destreza",
		attributeShort: "DES",
	},
	{
		id: "animalHandling",
		name: "Adestrar Animais",
		attributeKey: "wisdom",
		attributeName: "Sabedoria",
		attributeShort: "SAB",
	},
	{
		id: "arcana",
		name: "Arcanismo",
		attributeKey: "intelligence",
		attributeName: "Inteligência",
		attributeShort: "INT",
	},
	{
		id: "athletics",
		name: "Atletismo",
		attributeKey: "strength",
		attributeName: "Força",
		attributeShort: "FOR",
	},
	{
		id: "performance",
		name: "Atuação",
		attributeKey: "charisma",
		attributeName: "Carisma",
		attributeShort: "CAR",
	},
	{
		id: "deception",
		name: "Enganação",
		attributeKey: "charisma",
		attributeName: "Carisma",
		attributeShort: "CAR",
	},
	{
		id: "stealth",
		name: "Furtividade",
		attributeKey: "dexterity",
		attributeName: "Destreza",
		attributeShort: "DES",
	},
	{
		id: "history",
		name: "História",
		attributeKey: "intelligence",
		attributeName: "Inteligência",
		attributeShort: "INT",
	},
	{
		id: "intimidation",
		name: "Intimidação",
		attributeKey: "charisma",
		attributeName: "Carisma",
		attributeShort: "CAR",
	},
	{
		id: "insight",
		name: "Intuição",
		attributeKey: "wisdom",
		attributeName: "Sabedoria",
		attributeShort: "SAB",
	},
	{
		id: "investigation",
		name: "Investigação",
		attributeKey: "intelligence",
		attributeName: "Inteligência",
		attributeShort: "INT",
	},
	{
		id: "medicine",
		name: "Medicina",
		attributeKey: "wisdom",
		attributeName: "Sabedoria",
		attributeShort: "SAB",
	},
	{
		id: "nature",
		name: "Natureza",
		attributeKey: "intelligence",
		attributeName: "Inteligência",
		attributeShort: "INT",
	},
	{
		id: "perception",
		name: "Percepção",
		attributeKey: "wisdom",
		attributeName: "Sabedoria",
		attributeShort: "SAB",
	},
	{
		id: "persuasion",
		name: "Persuasão",
		attributeKey: "charisma",
		attributeName: "Carisma",
		attributeShort: "CAR",
	},
	{
		id: "sleightOfHand",
		name: "Prestidigitação",
		attributeKey: "dexterity",
		attributeName: "Destreza",
		attributeShort: "DES",
	},
	{
		id: "religion",
		name: "Religião",
		attributeKey: "intelligence",
		attributeName: "Inteligência",
		attributeShort: "INT",
	},
	{
		id: "survival",
		name: "Sobrevivência",
		attributeKey: "wisdom",
		attributeName: "Sabedoria",
		attributeShort: "SAB",
	},
];
