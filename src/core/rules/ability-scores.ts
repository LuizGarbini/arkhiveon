import { weaponAbilityScores } from "./weapon-damage";

const WEAPON_KEYS = [
	"strength",
	"dexterity",
	"constitution",
	"intelligence",
	"wisdom",
	"charisma",
] as const;
type WeaponKey = (typeof WEAPON_KEYS)[number];
const EXTRA_STANDARD_KEYS = ["power", "size", "education"] as const;

function isWeaponKey(key: string): key is WeaponKey {
	return (WEAPON_KEYS as readonly string[]).includes(key);
}

/** Atributo de Ordem → sigla usada no C.R.I.S. e nos agentes prontos. */
const ORDEM_ATTRIBUTE_ALIASES: Record<string, string> = {
	agility: "agi",
	strength: "for",
	intellect: "int",
	presence: "pre",
	vigor: "vig",
};
/** Todo agente começa com 1 em cada atributo. */
export const ORDEM_ATTRIBUTE_DEFAULT = 1;
/** 10 (padrão antigo do D&D) e a escala de 0 a 99 nunca valeram em Ordem. */
const ORDEM_ATTRIBUTE_LIMIT = 10;

function asRecord(value: unknown): Record<string, unknown> {
	return value && typeof value === "object"
		? (value as Record<string, unknown>)
		: {};
}

function validOrdemScore(value: unknown): number | null {
	if (value === null || value === undefined || value === "") return null;
	const score = Number(value);
	return Number.isFinite(score) && score >= 0 && score < ORDEM_ATTRIBUTE_LIMIT
		? Math.trunc(score)
		: null;
}

/**
 * Atributo de Ordem Paranormal: 0 é um valor válido. Fichas importadas antes
 * guardavam os atributos só em `customFields.atributos` (C.R.I.S.) ou
 * `systemFields.atributos` (agentes prontos): servem de reserva na leitura.
 */
function ordemAttributeScore(
	fields: Record<string, unknown>,
	key: string,
): number {
	const alias = ORDEM_ATTRIBUTE_ALIASES[key] ?? key;
	const own =
		key === "strength"
			? fields.strength
			: asRecord(fields.systemAttributes)[key];
	return (
		validOrdemScore(own) ??
		validOrdemScore(asRecord(asRecord(fields.customFields).atributos)[alias]) ??
		validOrdemScore(asRecord(asRecord(fields.systemFields).atributos)[alias]) ??
		ORDEM_ATTRIBUTE_DEFAULT
	);
}

/**
 * Score de um atributo como a ficha exibe: valor salvo, ou 10 quando ausente,
 * vazio, inválido ou 0 (fichas antigas). Só leitura: nada é gravado.
 * Chaves padrão vêm do topo da ficha; as demais, de `systemAttributes`.
 * Ordem Paranormal tem escala própria (ver `ordemAttributeScore`).
 */
export function characterAttributeScore(
	character: object,
	key: string,
): number {
	const fields = character as Record<string, unknown>;
	if (fields.system === "ordem") return ordemAttributeScore(fields, key);
	if (isWeaponKey(key)) return weaponAbilityScores(fields)[key];
	if ((EXTRA_STANDARD_KEYS as readonly string[]).includes(key)) {
		return Number(fields[key]) || 10;
	}
	const extra = fields.systemAttributes;
	if (!extra || typeof extra !== "object") return 10;
	return Number((extra as Record<string, unknown>)[key]) || 10;
}
