import { StyleSheet, type TextStyle } from "react-native";

// Equivalentes em HSL dos tokens escuros de src/styles.css.
export const color = {
	background: "hsl(253, 17%, 5%)",
	card: "hsl(252, 18%, 9%)",
	elevated: "hsl(252, 17%, 13%)",
	muted: "hsl(252, 15%, 17%)",
	foreground: "hsl(250, 30%, 95%)",
	mutedForeground: "hsl(251, 13%, 66%)",
	primary: "hsl(256, 91%, 75%)",
	primaryStrong: "hsl(257, 70%, 58%)",
	primaryMuted: "hsla(256, 91%, 73%, 0.14)",
	onPrimary: "hsl(253, 30%, 99%)",
	border: "hsla(252, 24%, 65%, 0.15)",
	destructive: "hsl(357, 92%, 72%)",
	destructiveMuted: "hsla(357, 92%, 70%, 0.14)",
	success: "hsl(156, 60%, 58%)",
	successMuted: "hsla(156, 60%, 55%, 0.14)",
	warning: "hsl(42, 92%, 66%)",
	warningMuted: "hsla(42, 92%, 62%, 0.14)",
	info: "hsl(204, 88%, 72%)",
	scrim: "hsla(253, 30%, 3%, 0.35)",
	heroFrom: "hsl(258, 62%, 38%)",
	heroTo: "hsl(263, 55%, 14%)",
};

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };
/** Margem lateral de todas as telas. */
export const gutter = 16;
/** Menor alvo de toque. */
export const touch = 44;

export const font = {
	regular: "Inter_400Regular",
	medium: "Inter_500Medium",
	semibold: "Inter_600SemiBold",
	bold: "Inter_700Bold",
	/** Títulos: a mesma letra de capa do site. */
	display: "Cinzel_700Bold",
};

/**
 * Tamanho de um título de capa para o nome caber inteiro. O ajuste automático
 * do iPhone às vezes encolhe um texto de duas linhas até sumir.
 */
export function titleSize(
	name: string,
	size: number,
	lines: number,
	screenWidth: number,
) {
	const width = screenWidth - gutter * 2;
	const letter = 0.74;
	const longest = Math.max(...name.split(/\s+/).map((word) => word.length), 1);
	const fit = Math.min(
		size,
		width / (longest * letter),
		// Quebrar entre palavras desperdiça parte de cada linha.
		(width * lines * 0.85) / (name.length * letter),
	);
	const fontSize = Math.round(Math.max(size * 0.6, fit));
	return { fontSize, lineHeight: Math.round(fontSize * 1.25) };
}

export const text = StyleSheet.create({
	title: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 24,
		lineHeight: 32,
	},
	heading: {
		color: color.foreground,
		fontFamily: font.semibold,
		fontSize: 17,
		letterSpacing: -0.2,
	},
	body: {
		color: color.foreground,
		fontFamily: font.regular,
		fontSize: 15,
		lineHeight: 22,
	},
	strong: { color: color.foreground, fontFamily: font.semibold, fontSize: 15 },
	small: {
		color: color.mutedForeground,
		fontFamily: font.regular,
		fontSize: 13,
		lineHeight: 18,
	},
	label: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 12,
	},
	number: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 20,
		fontVariant: ["tabular-nums"],
	} satisfies TextStyle,
});
