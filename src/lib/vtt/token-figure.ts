export const HERO_FIGURES = [
	{ id: "traveler", label: "Viajante" },
	{ id: "scout", label: "Batedora" },
	{ id: "guard", label: "Guardião" },
	{ id: "mystic", label: "Acólita" },
] as const;

export const CREATURE_FIGURES = [
	{ id: "wolf", label: "Lobo glacial" },
	{ id: "spider", label: "Aranha da cripta" },
	{ id: "drake", label: "Draco de brasas" },
] as const;

// Ordem de renderização das miniaturas em vtt-figure-sprite.webp.
export const TOKEN_FIGURES = [...HERO_FIGURES, ...CREATURE_FIGURES] as const;
export type CreatureFigure = (typeof CREATURE_FIGURES)[number]["id"];
export type TokenFigure = (typeof TOKEN_FIGURES)[number]["id"];

export function readTokenFigure(value: unknown): TokenFigure | null {
	return TOKEN_FIGURES.find(({ id }) => id === value)?.id ?? null;
}
