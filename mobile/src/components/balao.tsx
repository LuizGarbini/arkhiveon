import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { ESPACO, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Texto } from "./texto";

type Props = { children: ReactNode; lado: "esquerda" | "baixo"; chave: string };

/** Fala do Mestre Vinte. `chave` troca o texto com um fade curto, sem remontar o balão. */
export function Balao({ children, lado, chave }: Props) {
	const { cores } = useTema();
	const cor = { backgroundColor: cores.superficie2 };
	return (
		<View style={[estilos.balao, cor, lado === "esquerda" && { flex: 1 }]}>
			<View
				style={[
					estilos.ponta,
					cor,
					lado === "esquerda" ? estilos.pontaEsq : estilos.pontaBaixo,
				]}
			/>
			<Animated.View
				key={chave}
				entering={FadeIn.duration(200)}
				accessibilityLiveRegion="polite"
			>
				<Texto v="fala" centro={lado === "baixo"}>
					{children}
				</Texto>
			</Animated.View>
		</View>
	);
}

const estilos = StyleSheet.create({
	balao: {
		borderRadius: RAIO.lg,
		paddingHorizontal: ESPACO.lg,
		paddingVertical: ESPACO.md,
	},
	ponta: {
		position: "absolute",
		width: 16,
		height: 16,
		borderRadius: 3,
		transform: [{ rotate: "45deg" }],
	},
	pontaEsq: { start: -6, top: "50%", marginTop: -8 },
	pontaBaixo: { bottom: -6, start: "50%" },
});
