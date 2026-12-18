import { Text, type TextProps, type TextStyle } from "react-native";
import { FONTE } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";

/** Escala única: tamanho, entrelinha e peso andam juntos. */
const VARIANTES = {
	display: {
		fontFamily: FONTE.titulo,
		fontSize: 34,
		lineHeight: 40,
		letterSpacing: -0.5,
	},
	titulo: {
		fontFamily: FONTE.titulo,
		fontSize: 24,
		lineHeight: 31,
		letterSpacing: -0.24,
	},
	secao: { fontFamily: FONTE.extra, fontSize: 18, lineHeight: 25 },
	fala: { fontFamily: FONTE.forte, fontSize: 17, lineHeight: 25 },
	corpo: { fontFamily: FONTE.corpo, fontSize: 16, lineHeight: 24 },
	ui: { fontFamily: FONTE.forte, fontSize: 16, lineHeight: 22 },
	apoio: { fontFamily: FONTE.corpo, fontSize: 14, lineHeight: 21 },
	legenda: { fontFamily: FONTE.medio, fontSize: 12, lineHeight: 17 },
	numero: {
		fontFamily: FONTE.extra,
		fontSize: 34,
		lineHeight: 40,
		letterSpacing: -0.5,
		fontVariant: ["tabular-nums"],
	},
} satisfies Record<string, TextStyle>;

type Props = TextProps & {
	v?: keyof typeof VARIANTES;
	cor?: string;
	suave?: boolean;
	centro?: boolean;
};

export function Texto({
	v = "corpo",
	cor,
	suave,
	centro,
	style,
	...resto
}: Props) {
	const { cores } = useTema();
	const titulo = v === "display" || v === "titulo" || v === "secao";
	return (
		<Text
			accessibilityRole={titulo ? "header" : undefined}
			maxFontSizeMultiplier={1.6}
			{...resto}
			style={[
				VARIANTES[v],
				{ color: cor ?? (suave ? cores.textoSuave : cores.texto) },
				centro && { textAlign: "center" },
				style,
			]}
		/>
	);
}
