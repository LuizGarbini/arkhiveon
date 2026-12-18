import { LinearGradient } from "expo-linear-gradient";
import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { toque } from "@/lib/toque";
import { ESPACO, IMPACTO, RAIO, SOBRE_IMPACTO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

type Props = {
	titulo: string;
	onPress: () => void;
	tipo?: "principal" | "secundario";
	desativado?: boolean;
	Icone?: LucideIcon;
};

export function Botao({
	titulo,
	onPress,
	tipo = "principal",
	desativado = false,
	Icone,
}: Props) {
	const { cores } = useTema();
	const principal = tipo === "principal";
	const cor = desativado
		? cores.textoSuave
		: principal
			? SOBRE_IMPACTO
			: cores.texto;

	return (
		<Tocavel
			disabled={desativado}
			accessibilityState={{ disabled: desativado }}
			onPress={() => {
				toque.leve();
				onPress();
			}}
			style={[
				estilos.base,
				principal
					? { backgroundColor: cores.superficie2 }
					: { borderWidth: 1, borderColor: cores.contorno },
			]}
		>
			{principal && !desativado && (
				<LinearGradient
					colors={IMPACTO}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={StyleSheet.absoluteFill}
				/>
			)}
			<View style={[estilos.linha, Icone && { paddingStart: ESPACO.lg - 2 }]}>
				{Icone && <Icone size={20} color={cor} strokeWidth={2} />}
				<Texto v="ui" cor={cor} centro style={{ flexShrink: 1 }}>
					{titulo}
				</Texto>
			</View>
		</Tocavel>
	);
}

const estilos = StyleSheet.create({
	base: {
		minHeight: 54,
		borderRadius: RAIO.md,
		overflow: "hidden",
		justifyContent: "center",
	},
	linha: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: ESPACO.sm,
		paddingHorizontal: ESPACO.lg,
		paddingVertical: ESPACO.md,
	},
});
