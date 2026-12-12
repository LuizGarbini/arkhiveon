export const TOKEN_FIGURES = [
	{ id: "traveler", label: "Viajante" },
	{ id: "scout", label: "Batedora" },
	{ id: "guard", label: "Guardião" },
	{ id: "mystic", label: "Acólita" },
] as const;

export type TokenFigure = (typeof TOKEN_FIGURES)[number]["id"];

export function readTokenFigure(value: unknown): TokenFigure | null {
	return TOKEN_FIGURES.find(({ id }) => id === value)?.id ?? null;
}
