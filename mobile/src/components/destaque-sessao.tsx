import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { contagem, dataPorExtenso, proximaSessao } from "@/lib/agenda";
import { useMesa } from "@/lib/mesa";
import { toque } from "@/lib/toque";
import {
	ESPACO,
	PROFUNDO,
	RAIO,
	SOBRE_IMPACTO,
	SOBRE_IMPACTO_SUAVE,
} from "@/theme/tokens";
import { MestreVinte } from "./mestre-vinte";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

/** Cartão de destaque: a próxima sessão é o motivo de abrir o app. */
export function DestaqueSessao() {
	const r = useMesa((s) => s.respostas);
	const [agora] = useState(() => new Date());
	const sessao = proximaSessao(r.ritmo, agora);
	const mesa = r.papel === "jogador" ? `Mesa de ${r.personagem}` : r.campanha;

	return (
		<LinearGradient
			colors={PROFUNDO}
			start={{ x: 0, y: 0 }}
			end={{ x: 1, y: 0.6 }}
			style={estilos.cartao}
		>
			<View style={estilos.mestre} pointerEvents="none">
				<MestreVinte pose="perguntar" tamanho={150} />
			</View>
			<View style={estilos.textos}>
				<Texto v="apoio" cor={SOBRE_IMPACTO_SUAVE} numberOfLines={2}>
					{mesa}
				</Texto>
				<Texto v="titulo" cor={SOBRE_IMPACTO}>
					{sessao ? contagem(sessao, agora) : "Sem sessão marcada"}
				</Texto>
				<Texto v="apoio" cor={SOBRE_IMPACTO_SUAVE}>
					{sessao ? dataPorExtenso(sessao) : "Deixe o próximo gancho anotado"}
				</Texto>
			</View>
			<Tocavel
				onPress={() => {
					toque.leve();
					router.push({
						pathname: "/registro",
						params: { categoria: "sessao" },
					});
				}}
				style={estilos.botao}
			>
				<Texto v="ui" cor={PROFUNDO[0]}>
					Preparar sessão
				</Texto>
			</Tocavel>
		</LinearGradient>
	);
}

const estilos = StyleSheet.create({
	cartao: {
		borderRadius: RAIO.lg,
		padding: ESPACO.lg,
		gap: ESPACO.lg,
		overflow: "hidden",
	},
	textos: { gap: ESPACO.xs, marginEnd: 124 },
	mestre: { position: "absolute", end: -8, bottom: -6 },
	botao: {
		alignSelf: "flex-start",
		minHeight: 46,
		justifyContent: "center",
		paddingHorizontal: ESPACO.lg,
		borderRadius: RAIO.md,
		backgroundColor: SOBRE_IMPACTO,
	},
});
