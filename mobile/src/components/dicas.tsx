import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { MonitorSmartphone, NotebookPen } from "lucide-react-native";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { ESPACO, PROFUNDO, RAIO, SOBRE_IMPACTO } from "@/theme/tokens";
import { D20 } from "./d20";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

const CLARO = "hsl(256, 100%, 82%)";

const DICAS: { titulo: string; arte: ReactNode; abrir: () => void }[] = [
	{
		titulo: "Role um d20 sem sair do app",
		arte: <D20 tamanho={72} valor={20} />,
		abrir: () => router.push("/dado"),
	},
	{
		titulo: "Anote no meio da sessão pelo botão +",
		arte: <NotebookPen size={56} strokeWidth={1.5} color={CLARO} />,
		abrir: () => router.push("/registro"),
	},
	{
		titulo: "Abra a mesa virtual no computador",
		arte: <MonitorSmartphone size={56} strokeWidth={1.5} color={CLARO} />,
		abrir: () => void openBrowserAsync("https://www.arkhiveon.com.br"),
	},
];

export function Dicas() {
	return (
		<View style={{ gap: ESPACO.md }}>
			<Texto v="secao">Dicas do Mestre Vinte</Texto>
			<ScrollView
				horizontal
				showsHorizontalScrollIndicator={false}
				style={{ marginHorizontal: -ESPACO.lg }}
				contentContainerStyle={{ gap: ESPACO.md, paddingHorizontal: ESPACO.lg }}
			>
				{DICAS.map((d) => (
					<Tocavel key={d.titulo} onPress={d.abrir}>
						<LinearGradient colors={PROFUNDO} style={estilos.cartao}>
							<View style={estilos.arte}>{d.arte}</View>
							<Texto v="ui" cor={SOBRE_IMPACTO} centro>
								{d.titulo}
							</Texto>
						</LinearGradient>
					</Tocavel>
				))}
			</ScrollView>
		</View>
	);
}

// 152 de largura: em telas de 360 a 430 o terceiro cartão sempre aparece cortado na borda
const estilos = StyleSheet.create({
	cartao: {
		width: 152,
		minHeight: 184,
		flexGrow: 1,
		padding: ESPACO.lg,
		gap: ESPACO.md,
		borderRadius: RAIO.lg,
	},
	arte: {
		flexGrow: 1,
		minHeight: 72,
		alignItems: "center",
		justifyContent: "center",
	},
});
