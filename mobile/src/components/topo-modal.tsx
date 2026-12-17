import { router } from "expo-router";
import { X } from "lucide-react-native";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ESPACO, LARGURA_MAX } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

export function TopoModal({ titulo }: { titulo: string }) {
	const { cores } = useTema();
	const bordas = useSafeAreaInsets();
	// no iOS o modal é um cartão que já nasce abaixo da barra de status
	const topo = Platform.OS === "ios" ? ESPACO.md : bordas.top + ESPACO.sm;
	return (
		<View style={{ backgroundColor: cores.fundo, paddingTop: topo }}>
			<View style={estilos.linha}>
				<Texto v="titulo" style={{ flex: 1, minWidth: 0 }}>
					{titulo}
				</Texto>
				<Tocavel
					accessibilityLabel="Fechar"
					escala={0.92}
					onPress={() =>
						router.canGoBack() ? router.back() : router.replace("/")
					}
					style={estilos.fechar}
				>
					<X size={24} strokeWidth={2} color={cores.texto} />
				</Tocavel>
			</View>
		</View>
	);
}

const estilos = StyleSheet.create({
	linha: {
		width: "100%",
		maxWidth: LARGURA_MAX,
		alignSelf: "center",
		flexDirection: "row",
		alignItems: "center",
		gap: ESPACO.md,
		paddingHorizontal: ESPACO.lg,
	},
	fechar: {
		width: 44,
		height: 44,
		marginEnd: -10,
		alignItems: "center",
		justifyContent: "center",
	},
});
