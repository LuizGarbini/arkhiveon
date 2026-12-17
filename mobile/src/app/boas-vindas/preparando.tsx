import { router } from "expo-router";
import { Check } from "lucide-react-native";
import { useEffect } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { MestreVinte } from "@/components/mestre-vinte";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { DIAS } from "@/lib/agenda";
import { CATEGORIA } from "@/lib/categorias";
import { type Respostas, useMesa } from "@/lib/mesa";
import { ESPACO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";

const INTERVALO = 650;

function etapas(r: Respostas): string[] {
	const criacao =
		r.papel === "jogador"
			? [`${r.personagem} entrou na mesa`]
			: [`${r.mundo} apareceu no mapa`, `${r.campanha} começou`];
	const nomes = r.foco.map((c) => CATEGORIA[c].plural);
	const foco =
		nomes.length > 2
			? `Na frente: ${nomes[0]}, ${nomes[1]} e mais ${nomes.length - 2}`
			: `Na frente: ${nomes.join(" e ")}`;
	const agenda =
		r.ritmo?.tipo === "fixo"
			? `Sessão marcada: ${DIAS[r.ritmo.dia].longo}, ${r.ritmo.hora}h`
			: "Agenda livre, sem cobrança";
	return [...criacao, foco, agenda];
}

export default function Preparando() {
	const { cores } = useTema();
	const { width } = useWindowDimensions();
	const respostas = useMesa((s) => s.respostas);
	const lista = etapas(respostas);
	const total = lista.length;

	// Único efeito do fluxo: a tela avança sozinha e precisa cancelar o relógio se for desmontada.
	useEffect(() => {
		const relogio = setTimeout(
			() => router.replace("/boas-vindas/rolagem"),
			INTERVALO * (total + 1.5),
		);
		return () => clearTimeout(relogio);
	}, [total]);

	return (
		<Tela centro>
			<View style={{ alignItems: "center", gap: ESPACO.xl }}>
				<MestreVinte pose="preparar" tamanho={Math.min(width * 0.7, 300)} />
				<Texto v="titulo" centro>
					Montando sua mesa…
				</Texto>
				<View
					style={{ gap: ESPACO.md, maxWidth: 320 }}
					accessibilityLiveRegion="polite"
				>
					{lista.map((texto, i) => (
						<Animated.View
							key={texto}
							entering={FadeInDown.delay(INTERVALO * (i + 0.6)).duration(260)}
							style={{ flexDirection: "row", gap: ESPACO.md }}
						>
							<View style={{ paddingTop: 2, flexShrink: 0 }}>
								<Check size={20} strokeWidth={2.5} color={cores.primaria} />
							</View>
							<Texto style={{ flexShrink: 1 }}>{texto}</Texto>
						</Animated.View>
					))}
				</View>
			</View>
		</Tela>
	);
}
