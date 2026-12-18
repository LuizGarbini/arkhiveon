import type { Character, InventoryItem } from "@/lib/store/types";
import {
	calculateDTRitual,
	calculatePETurno,
	getMaxRitualCircle,
	type OrdemPatente,
} from "./calculations";

export interface OrdemPatenteInfo {
	value: OrdemPatente;
	label: string;
	/** Pontos de prestígio para chegar nela. */
	pp: number;
	/** Itens permitidos das categorias I a IV. */
	limits: readonly [number, number, number, number];
	credit: string;
}

export const ORDEM_PATENTES: readonly OrdemPatenteInfo[] = [
	{
		value: "recruta",
		label: "Recruta",
		pp: 0,
		limits: [2, 0, 0, 0],
		credit: "Baixo",
	},
	{
		value: "operador",
		label: "Operador",
		pp: 20,
		limits: [3, 1, 0, 0],
		credit: "Médio",
	},
	{
		value: "agente_especial",
		label: "Agente Especial",
		pp: 50,
		limits: [3, 2, 1, 0],
		credit: "Médio",
	},
	{
		value: "oficial_operacoes",
		label: "Oficial de Operações",
		pp: 100,
		limits: [3, 3, 2, 1],
		credit: "Alto",
	},
	{
		value: "agente_elite",
		label: "Agente de Elite",
		pp: 200,
		limits: [3, 3, 3, 2],
		credit: "Ilimitado",
	},
];

export const ORDEM_CATEGORY_LABELS = ["0", "I", "II", "III", "IV"] as const;

const plain = (text: string) =>
	text
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z]+/g, " ")
		.trim();

/** Aceita a chave ("agente_especial") ou o nome do C.R.I.S. ("Agente Especial"). */
export function ordemPatenteInfo(value: unknown): OrdemPatenteInfo {
	const text = plain(String(value ?? ""));
	return (
		ORDEM_PATENTES.find(
			(p) => plain(p.value) === text || plain(p.label) === text,
		) ?? ORDEM_PATENTES[0]
	);
}

/** A maior patente que os pontos de prestígio alcançam. */
export function patenteForPrestige(pp: number): OrdemPatenteInfo {
	return ORDEM_PATENTES.filter((p) => pp >= p.pp).at(-1) ?? ORDEM_PATENTES[0];
}

/** "II", "2" ou "Categoria III" viram 2 ou 3; o resto, categoria 0. */
export function parseOrdemCategory(value: unknown): number {
	const text = String(value ?? "")
		.replace(/^\s*categoria\s*/i, "")
		.trim()
		.toUpperCase();
	const roman = ORDEM_CATEGORY_LABELS.indexOf(
		text as (typeof ORDEM_CATEGORY_LABELS)[number],
	);
	if (roman >= 0) return roman;
	const n = Math.trunc(Number(text));
	return n >= 0 && n <= 4 ? n : 0;
}

const CATEGORY_IN_TEXT = /^Categoria (\S+)$/m;

/** Categoria do item: o campo, senão o texto das importações antigas, senão 0. */
export function ordemItemCategory(
	item: Pick<InventoryItem, "ordemCategory" | "description">,
): number {
	if (item.ordemCategory !== undefined)
		return parseOrdemCategory(item.ordemCategory);
	return parseOrdemCategory(CATEGORY_IN_TEXT.exec(item.description ?? "")?.[1]);
}

export interface OrdemCategoryUsage {
	category: number;
	label: string;
	used: number;
	limit: number;
}

/** Itens de categoria I a IV contra o limite da patente. */
export function ordemCategoryUsage(
	inventory: readonly InventoryItem[],
	patente: OrdemPatenteInfo,
): OrdemCategoryUsage[] {
	return patente.limits.map((limit, index) => {
		const category = index + 1;
		const used = inventory
			.filter((item) => ordemItemCategory(item) === category)
			.reduce((sum, item) => sum + (item.quantity || 1), 0);
		return { category, label: ORDEM_CATEGORY_LABELS[category], used, limit };
	});
}

/** NEX da ficha: o campo próprio, senão o nível × 5. */
export function ordemNex(character: Pick<Character, "systemFields" | "level">) {
	const raw = Number.parseInt(String(character.systemFields?.nex ?? ""), 10);
	const nex = Number.isNaN(raw) ? (character.level || 1) * 5 : raw;
	return Math.max(5, Math.min(99, nex));
}

/** DT, limite de PE por turno e círculo máximo dos rituais do agente. */
export function ordemRitualStats(
	character: Pick<Character, "systemFields" | "level" | "systemAttributes">,
) {
	const nex = ordemNex(character);
	const presence = Number(character.systemAttributes?.presence) || 0;
	const peTurn = calculatePETurno(nex);
	return {
		dt: calculateDTRitual(nex, presence),
		dtParts: `10 + ${peTurn} PE + ${presence} PRE`,
		peTurn,
		maxCircle: getMaxRitualCircle(nex),
	};
}
