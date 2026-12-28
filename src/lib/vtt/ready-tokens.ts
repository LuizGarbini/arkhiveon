import type { TokenSizeKey } from "./token-sizes";

/**
 * Tokens prontos da Biblioteca da mesa: arquétipos genéricos de fantasia,
 * sem nomes nem arte de jogo ou cenário publicado. A arte fica em
 * `public/vtt-tokens/<id>.webp` (256 × 256) e o caminho começa na raiz, como
 * toda arte que já vem no aplicativo (`BUILT_IN_IMAGE` do pacote portátil).
 */
export const READY_TOKEN_GROUPS = [
	{ id: "heroes", label: "Heróis" },
	{ id: "townsfolk", label: "Povo da cidade" },
	{ id: "beasts", label: "Feras" },
	{ id: "undead", label: "Mortos-vivos" },
	{ id: "monsters", label: "Monstros" },
	{ id: "bosses", label: "Chefes" },
] as const;

export type ReadyTokenGroup = (typeof READY_TOKEN_GROUPS)[number]["id"];

export interface ReadyToken {
	id: string;
	name: string;
	group: ReadyTokenGroup;
	hp: number;
	size: TokenSizeKey;
	image: string;
}

type Row = readonly [id: string, name: string, hp: number, size?: TokenSizeKey];

const ROWS: Record<ReadyTokenGroup, readonly Row[]> = {
	heroes: [
		["guerreiro", "Guerreiro", 28],
		["arqueira", "Arqueira", 22],
		["mago", "Mago", 14],
		["cleriga", "Clériga", 20],
		["ladino", "Ladino", 18],
		["barbaro", "Bárbaro", 32],
		["paladina", "Paladina", 28],
		["bardo", "Bardo", 18],
	],
	townsfolk: [
		["taverneiro", "Taverneiro", 9],
		["guarda", "Guarda", 11],
		["mercadora", "Mercadora", 6],
		["ferreiro", "Ferreiro", 12],
		["sacerdotisa", "Sacerdotisa", 10],
		["nobre", "Nobre", 9],
		["campones", "Camponês", 4],
		["erudita", "Erudita", 6],
	],
	beasts: [
		["lobo", "Lobo", 11],
		["urso", "Urso", 34, "large"],
		["pantera", "Pantera", 13],
		["corvo", "Corvo", 1, "tiny"],
		["rato-gigante", "Rato gigante", 7, "small"],
		["aranha-gigante", "Aranha gigante", 26, "large"],
		["serpente", "Serpente", 11],
		["tubarao", "Tubarão", 22, "large"],
	],
	undead: [
		["esqueleto", "Esqueleto", 13],
		["esqueleto-arqueiro", "Esqueleto arqueiro", 13],
		["zumbi", "Zumbi", 22],
		["carnical", "Carniçal", 22],
		["fantasma", "Fantasma", 45],
		["espectro", "Espectro", 22],
		["mumia", "Múmia", 58],
		["vampiro", "Vampiro", 82],
	],
	monsters: [
		["goblin", "Goblin", 7, "small"],
		["orc", "Orc", 15],
		["ogro", "Ogro", 59, "large"],
		["bandido", "Bandido", 11],
		["cultista", "Cultista", 9],
		["lobisomem", "Lobisomem", 58],
		["harpia", "Harpia", 38],
		["elemental-de-fogo", "Elemental de fogo", 90, "large"],
	],
	bosses: [
		["lich", "Lich", 135],
		["dragao", "Dragão", 178, "huge"],
		["necromante", "Necromante", 66],
		["senhor-vampiro", "Senhor vampiro", 144],
		["rainha-das-aranhas", "Rainha das aranhas", 110, "huge"],
		["gigante", "Gigante", 162, "huge"],
		["kraken", "Kraken", 240, "gargantuan"],
		["bruxa-ancia", "Bruxa anciã", 112],
	],
};

export const READY_TOKENS: readonly ReadyToken[] = READY_TOKEN_GROUPS.flatMap(
	({ id: group }) =>
		ROWS[group].map(([id, name, hp, size = "medium"]) => ({
			id,
			name,
			group,
			hp,
			size,
			image: `/vtt-tokens/${id}.webp`,
		})),
);

/** Caminho da arte de uma ficha pronta; vazio quando o id não existe. */
export function readyTokenImage(id: string): string | undefined {
	return READY_TOKENS.find((token) => token.id === id)?.image;
}

/** Nome de uma ficha pronta; o próprio id quando ela não existe. */
export function readyTokenName(id: string): string {
	return READY_TOKENS.find((token) => token.id === id)?.name ?? id;
}

export const MIN_READY_COPIES = 1;
export const MAX_READY_COPIES = 8;

export function clampReadyCopies(value: number): number {
	if (!Number.isFinite(value)) return MIN_READY_COPIES;
	return Math.min(
		MAX_READY_COPIES,
		Math.max(MIN_READY_COPIES, Math.round(value)),
	);
}

/** Minúsculas e sem acento: "leao" acha "Leão". */
function fold(value: string): string {
	return value
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLocaleLowerCase()
		.trim();
}

/** Busca por nome do token ou do grupo; termo vazio devolve tudo. */
export function searchReadyTokens(term: string): readonly ReadyToken[] {
	const needle = fold(term);
	if (!needle) return READY_TOKENS;
	const groups = new Set<ReadyTokenGroup>(
		READY_TOKEN_GROUPS.filter(({ label }) => fold(label).includes(needle)).map(
			({ id }) => id,
		),
	);
	return READY_TOKENS.filter(
		(token) => groups.has(token.group) || fold(token.name).includes(needle),
	);
}

/**
 * Nomes de `count` cópias. Uma só, sem xará na cena, fica com o nome puro;
 * várias viram "Goblin 1", "Goblin 2"… e continuam a contagem do que já está
 * na mesa ("Goblin 3" depois de "Goblin 2").
 */
export function readyTokenNames(
	base: string,
	count: number,
	existing: readonly string[],
): string[] {
	const copies = clampReadyCopies(count);
	let highest = 0;
	let taken = false;
	for (const raw of existing) {
		const name = raw.trim();
		if (name === base) {
			taken = true;
			highest = Math.max(highest, 1);
			continue;
		}
		if (!name.startsWith(`${base} `)) continue;
		const suffix = name.slice(base.length + 1);
		if (!/^\d+$/.test(suffix)) continue;
		taken = true;
		highest = Math.max(highest, Number(suffix));
	}
	if (copies === 1 && !taken) return [base];
	return Array.from(
		{ length: copies },
		(_, index) => `${base} ${highest + index + 1}`,
	);
}
