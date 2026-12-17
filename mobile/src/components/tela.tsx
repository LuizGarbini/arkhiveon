import type { ReactNode } from "react";
import {
	KeyboardAvoidingView,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ESPACO, LARGURA_MAX } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";

type Props = {
	children: ReactNode;
	/** Ação fixa: fica acima do teclado e fora da rolagem. */
	rodape?: ReactNode;
	centro?: boolean;
	semTopo?: boolean;
};

export function Tela({
	children,
	rodape,
	centro = false,
	semTopo = false,
}: Props) {
	const { cores } = useTema();
	const bordas = useSafeAreaInsets();
	return (
		<KeyboardAvoidingView
			behavior="padding"
			style={{ flex: 1, backgroundColor: cores.fundo }}
		>
			<ScrollView
				style={{ flex: 1 }}
				keyboardShouldPersistTaps="handled"
				showsVerticalScrollIndicator={false}
				contentContainerStyle={[
					estilos.conteudo,
					{ paddingTop: semTopo ? ESPACO.lg : bordas.top + ESPACO.lg },
					!rodape && { paddingBottom: bordas.bottom + ESPACO.xl },
					centro && { justifyContent: "center" },
				]}
			>
				{children}
			</ScrollView>
			{rodape && (
				<View
					style={[
						estilos.rodape,
						{ paddingBottom: Math.max(bordas.bottom, ESPACO.lg) },
					]}
				>
					{rodape}
				</View>
			)}
		</KeyboardAvoidingView>
	);
}

const largura = {
	width: "100%",
	maxWidth: LARGURA_MAX,
	alignSelf: "center",
} as const;
const estilos = StyleSheet.create({
	conteudo: {
		...largura,
		flexGrow: 1,
		paddingHorizontal: ESPACO.lg,
		paddingBottom: ESPACO.lg,
	},
	rodape: {
		...largura,
		paddingHorizontal: ESPACO.lg,
		paddingTop: ESPACO.md,
		gap: ESPACO.md,
	},
});
