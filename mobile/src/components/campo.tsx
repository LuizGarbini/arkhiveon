import { useState } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { ESPACO, FONTE, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Texto } from "./texto";

type Props = TextInputProps & { rotulo: string };

export function Campo({
	rotulo,
	style,
	multiline,
	onFocus,
	onBlur,
	...resto
}: Props) {
	const { cores } = useTema();
	const [focado, setFocado] = useState(false);
	return (
		<View style={{ gap: ESPACO.sm }}>
			<Texto v="apoio" suave>
				{rotulo}
			</Texto>
			<TextInput
				accessibilityLabel={rotulo}
				placeholderTextColor={cores.textoSuave}
				selectionColor={cores.primaria}
				multiline={multiline}
				maxFontSizeMultiplier={1.6}
				{...resto}
				onFocus={(e) => {
					setFocado(true);
					onFocus?.(e);
				}}
				onBlur={(e) => {
					setFocado(false);
					onBlur?.(e);
				}}
				style={[
					estilos.campo,
					{
						color: cores.texto,
						backgroundColor: cores.superficie,
						borderColor: focado ? cores.primaria : cores.contorno,
					},
					multiline && { minHeight: 112, textAlignVertical: "top" },
					style,
				]}
			/>
		</View>
	);
}

const estilos = StyleSheet.create({
	campo: {
		minHeight: 56,
		borderWidth: 1.5,
		// o contorno padrão do navegador brigaria com a borda de foco (só afeta a web)
		outlineStyle: "solid",
		outlineWidth: 0,
		borderRadius: RAIO.md,
		paddingHorizontal: ESPACO.lg,
		paddingVertical: ESPACO.md,
		fontFamily: FONTE.medio,
		fontSize: 17,
	},
});
