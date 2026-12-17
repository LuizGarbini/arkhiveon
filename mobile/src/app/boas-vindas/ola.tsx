import { router } from "expo-router";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { Balao } from "@/components/balao";
import { Botao } from "@/components/botao";
import { MestreVinte } from "@/components/mestre-vinte";
import { Tela } from "@/components/tela";
import { ESPACO } from "@/theme/tokens";

const FALAS = [
	"Oi! Eu sou o Mestre Vinte. Guardo nomes, missões e segredos da mesa para você não ter que guardar.",
	"Vou fazer algumas perguntas rápidas. No fim, sua mesa já sai montada.",
];

export default function Ola() {
	const { width, height } = useWindowDimensions();
	const [fala, setFala] = useState(0);
	const ultima = fala === FALAS.length - 1;

	function seguir() {
		if (!ultima) return setFala(fala + 1);
		router.push({
			pathname: "/boas-vindas/perguntas/[passo]",
			params: { passo: "nome" },
		});
	}

	return (
		<Tela
			centro
			rodape={
				<Botao
					titulo={ultima ? "Pode perguntar" : "Continuar"}
					onPress={seguir}
				/>
			}
		>
			<View style={{ alignItems: "center", gap: ESPACO.lg }}>
				<View
					style={{ maxWidth: 340, minHeight: 124, justifyContent: "flex-end" }}
				>
					<Balao lado="baixo" chave={`fala-${fala}`}>
						{FALAS[fala]}
					</Balao>
				</View>
				<MestreVinte
					pose="acenar"
					tamanho={Math.min(width * 0.74, height * 0.4, 340)}
				/>
			</View>
		</Tela>
	);
}
