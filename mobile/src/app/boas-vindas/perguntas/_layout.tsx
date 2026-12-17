import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useGlobalSearchParams } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, {
	useAnimatedStyle,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Balao } from "@/components/balao";
import { MestreVinte } from "@/components/mestre-vinte";
import { Tocavel } from "@/components/tocavel";
import { useMesa } from "@/lib/mesa";
import { ehPasso, falaDoPasso, passosPara } from "@/lib/passos";
import { ESPACO, LARGURA_MAX, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";

/**
 * O Mestre Vinte, a fala e o progresso ficam parados; só as respostas deslizam
 * por baixo. Assim parece uma conversa, não um formulário em páginas.
 */
export default function PerguntasLayout() {
	const { cores } = useTema();
	const bordas = useSafeAreaInsets();
	const respostas = useMesa((s) => s.respostas);
	const { passo: param } = useGlobalSearchParams<{ passo?: string }>();
	const passo = ehPasso(param) ? param : "nome";
	const passos = passosPara(respostas.papel);
	const atual = passos.indexOf(passo) + 1;
	const fracao = atual / passos.length;
	const barra = useAnimatedStyle(() => ({
		width: withTiming(`${fracao * 100}%`, { duration: 280 }),
	}));

	return (
		<View style={{ flex: 1, backgroundColor: cores.fundo }}>
			<View style={[estilos.topo, { paddingTop: bordas.top + ESPACO.sm }]}>
				<View style={estilos.linha}>
					<Tocavel
						accessibilityLabel="Voltar"
						escala={0.92}
						onPress={() =>
							router.canGoBack()
								? router.back()
								: router.replace("/boas-vindas")
						}
						style={estilos.voltar}
					>
						<ArrowLeft size={24} strokeWidth={2} color={cores.texto} />
					</Tocavel>
					<View
						accessible
						accessibilityRole="progressbar"
						accessibilityLabel={`Pergunta ${atual} de ${passos.length}`}
						accessibilityValue={{ min: 0, max: passos.length, now: atual }}
						style={[estilos.trilho, { backgroundColor: cores.superficie2 }]}
					>
						<Animated.View
							style={[
								estilos.barra,
								{ backgroundColor: cores.primaria },
								barra,
							]}
						/>
					</View>
				</View>
				<View style={[estilos.linha, { gap: ESPACO.md, minHeight: 104 }]}>
					<View>
						<MestreVinte pose="perguntar" tamanho={104} />
						<LinearGradient
							pointerEvents="none"
							colors={[transparente(cores.fundo), cores.fundo]}
							style={estilos.esmaecer}
						/>
					</View>
					<Balao lado="esquerda" chave={passo}>
						{falaDoPasso(passo, respostas)}
					</Balao>
				</View>
			</View>
			<Stack
				screenOptions={{
					headerShown: false,
					contentStyle: { backgroundColor: cores.fundo },
				}}
			>
				<Stack.Screen name="[passo]" />
			</Stack>
		</View>
	);
}

// "transparent" puro vira cinza no meio do gradiente no iOS
const transparente = (hsl: string) =>
	hsl.replace("hsl(", "hsla(").replace(")", ", 0)");

const estilos = StyleSheet.create({
	topo: {
		width: "100%",
		maxWidth: LARGURA_MAX,
		alignSelf: "center",
		paddingHorizontal: ESPACO.lg,
		gap: ESPACO.sm,
	},
	linha: { flexDirection: "row", alignItems: "center", gap: ESPACO.sm },
	// o alvo tem 44, mas a seta alinha com a margem do conteúdo
	voltar: {
		width: 44,
		height: 44,
		marginStart: -10,
		alignItems: "center",
		justifyContent: "center",
	},
	// o busto é cortado reto na base do render; aqui ele some no fundo
	esmaecer: { position: "absolute", start: 0, end: 0, bottom: 0, height: 28 },
	trilho: { flex: 1, height: 10, borderRadius: RAIO.total, overflow: "hidden" },
	barra: { height: "100%", borderRadius: RAIO.total },
});
