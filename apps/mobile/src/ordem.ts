import {
	calculateDefesa,
	calculatePE,
	calculatePV,
	calculateSAN,
	type OrdemClasse,
} from "@/lib/ordem/calculations";
import type { Character } from "@/lib/store/types";

/** Ordem Paranormal usa os campos da ficha com outros nomes, iguais aos do site. */
export const ordemClasses = [
	{ value: "combatente", label: "Combatente" },
	{ value: "especialista", label: "Especialista" },
	{ value: "ocultista", label: "Ocultista" },
];

const same = (names: string[]) =>
	names.map((name) => ({ value: name, label: name }));

/** Guardadas em `subclass`. */
export const ordemPaths: Record<string, { value: string; label: string }[]> = {
	combatente: same([
		"Aniquilador",
		"Comandante de Campo",
		"Guerreiro",
		"Operador de Armas",
		"Tropa de Choque",
	]),
	especialista: same([
		"Atirador de Elite",
		"Infiltrador",
		"Médico de Campo",
		"Especialista em Elementos",
		"Técnico",
	]),
	ocultista: same([
		"Conduíte",
		"Graduado",
		"Intuitivo",
		"Lâmina Paranormal",
		"Flagelador",
	]),
};

/** Guardadas em `race`. */
export const ordemOrigins = same([
	"Acadêmico",
	"Agente de Saúde",
	"Amnésico",
	"Artista",
	"Atleta",
	"Chef",
	"Criminoso",
	"Cultista Arrependido",
	"Desgarrado",
	"Engenheiro",
	"Executivo",
	"Experimento",
	"Investigador",
	"Lutador",
	"Magnata",
	"Mercenário",
	"Médico",
	"Policial",
	"Religioso",
	"Servidor Público",
	"T.I.",
	"Trabalhador de Equipe",
	"Vítima",
	"Outra",
]);

/** Guardadas em `systemFields.patente`. */
export const ordemRanks = [
	{ value: "recruta", label: "Recruta" },
	{ value: "operador", label: "Operador" },
	{ value: "agente_especial", label: "Agente Especial" },
	{ value: "oficial_operacoes", label: "Oficial de Operações" },
	{ value: "agente_elite", label: "Agente de Elite" },
];

/** O nível acompanha o NEX: cada 5% vale um. */
export const nexOf = (
	character: Pick<Character, "level" | "systemFields">,
): number =>
	Number(character.systemFields?.nex) || Math.max(1, character.level || 1) * 5;

/** Pelas regras, todo atributo começa em 1. */
export const ordemStart = {
	strength: 1,
	systemAttributes: { agility: 1, intellect: 1, presence: 1, vigor: 1 },
	systemFields: { nex: "5", patente: "recruta" },
};

/** Máximos que as regras dão para a classe, o NEX e os atributos. */
function ordemLimits(character: Character) {
	if (!ordemClasses.some((option) => option.value === character.class))
		return null;
	const role = character.class as OrdemClasse;
	const nex = nexOf(character);
	const score = (key: string) => Number(character.systemAttributes?.[key]) || 0;
	return {
		healthMax: calculatePV(role, score("vigor"), nex),
		sanityMax: calculateSAN(role, nex),
		armorClass: calculateDefesa(score("agility")),
		peMax: calculatePE(role, score("presence"), nex),
	};
}

/**
 * O que muda junto quando a pessoa troca classe, NEX ou atributo. Só mexe no
 * que ainda está no valor das regras: número escrito à mão continua como está.
 */
export function ordemFollow(
	before: Character,
	after: Character,
): Partial<Character> {
	const limits = ordemLimits(after);
	if (!limits) return {};
	const old = ordemLimits(before) ?? {
		healthMax: 10,
		sanityMax: 0,
		armorClass: 10,
		peMax: 0,
	};
	const patch: Partial<Character> = {};
	for (const key of ["healthMax", "sanityMax", "armorClass"] as const)
		if (limits[key] !== old[key] && (before[key] || 0) === old[key])
			patch[key] = limits[key];
	if (
		limits.peMax !== old.peMax &&
		(Number(before.systemFields?.peMax) || 0) === old.peMax
	)
		patch.systemFields = {
			...after.systemFields,
			peMax: String(limits.peMax),
		};
	return patch;
}
