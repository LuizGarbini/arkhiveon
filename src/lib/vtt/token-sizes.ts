export const TOKEN_SIZE_LABELS = {
	tiny: "Miúdo",
	small: "Pequeno",
	medium: "Médio",
	large: "Grande",
	huge: "Enorme",
	gargantuan: "Imenso",
	colossal: "Colossal",
};

export type TokenSizeKey = keyof typeof TOKEN_SIZE_LABELS;
export type TokenSizePresets = Record<TokenSizeKey, number>;

export const TOKEN_SIZE_KEYS = Object.keys(TOKEN_SIZE_LABELS) as TokenSizeKey[];
export const DEFAULT_TOKEN_SIZES: TokenSizePresets = {
	tiny: 0.5,
	small: 1,
	medium: 1,
	large: 2,
	huge: 3,
	gargantuan: 4,
	colossal: 5,
};

export const MIN_TOKEN_SIZE = 0.5;
export const MAX_TOKEN_SIZE = 10;
export const TOKEN_SIZE_STEP = 0.5;

export function isValidTokenSize(size: number) {
	return (
		size >= MIN_TOKEN_SIZE &&
		size <= MAX_TOKEN_SIZE &&
		size % TOKEN_SIZE_STEP === 0
	);
}

export function formatTokenSize(size: number) {
	const side = size.toLocaleString("pt-BR");
	return `${side} × ${side}`;
}
