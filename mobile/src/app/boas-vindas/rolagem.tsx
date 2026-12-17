import { router } from "expo-router";
import { useWindowDimensions, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Botao } from "@/components/botao";
import { comentario, Rolador } from "@/components/rolador";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { useMesa } from "@/lib/mesa";
import { ESPACO } from "@/theme/tokens";

/** Antes de pedir qualquer cadastro, a pessoa já joga: o primeiro d20 da mesa. */
export default function Rolagem() {
	const { width, height } = useWindowDimensions();
	const valor = useMesa((s) => s.primeiraRolagem);
	const guardar = useMesa((s) => s.guardarRolagem);
	const rolou = valor !== null;
	return (
		<Tela
			centro
			rodape={
				<Botao
					titulo="Continuar"
					desativado={!rolou}
					onPress={() => router.replace("/boas-vindas/pronto")}
				/>
			}
		>
			<View style={{ alignItems: "center", gap: ESPACO.xxl * 1.5 }}>
				<Animated.View
					key={rolou ? "depois" : "antes"}
					entering={FadeIn.duration(200)}
					accessibilityLiveRegion="polite"
					style={{ alignItems: "center", gap: ESPACO.sm, maxWidth: 320 }}
				>
					<Texto v="titulo" centro>
						{rolou ? `Deu ${valor}` : "Role o primeiro d20"}
					</Texto>
					<Texto suave centro style={{ minHeight: 48 }}>
						{rolou
							? comentario(valor)
							: "Toque no dado. O resultado fica na história da mesa."}
					</Texto>
				</Animated.View>
				<Rolador
					tamanho={Math.min(width * 0.6, height * 0.32, 260)}
					valor={valor}
					onResultado={guardar}
					travado={rolou}
				/>
			</View>
		</Tela>
	);
}
