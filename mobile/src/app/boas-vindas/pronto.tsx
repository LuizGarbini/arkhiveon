import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { Botao } from "@/components/botao";
import { MestreVinte } from "@/components/mestre-vinte";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { dataPorExtenso, proximaSessao } from "@/lib/agenda";
import { useMesa } from "@/lib/mesa";
import { ESPACO, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";

export default function Pronto() {
	const { cores } = useTema();
	const { width, height } = useWindowDimensions();
	const r = useMesa((s) => s.respostas);
	const rolagem = useMesa((s) => s.primeiraRolagem);
	const concluir = useMesa((s) => s.concluirOnboarding);
	const [agora] = useState(() => new Date());
	const sessao = proximaSessao(r.ritmo, agora);
	const linhas: [string, string][] = [
		r.papel === "jogador"
			? ["Personagem", r.personagem]
			: ["Campanha", r.campanha],
		["Próxima sessão", sessao ? dataPorExtenso(sessao) : "Sem dia fixo"],
		["Primeira rolagem", String(rolagem ?? "—")],
	];
	return (
		<Tela centro rodape={<Botao titulo="Entrar na mesa" onPress={concluir} />}>
			<View style={{ alignItems: "center", gap: ESPACO.lg }}>
				<MestreVinte
					pose="celebrar"
					tamanho={Math.min(width * 0.72, height * 0.36, 320)}
				/>
				<Texto v="titulo" centro>
					{`Tudo pronto, ${r.nome}!`}
				</Texto>
				<View
					style={{
						alignSelf: "stretch",
						gap: ESPACO.lg,
						padding: ESPACO.lg,
						borderRadius: RAIO.lg,
						backgroundColor: cores.superficie2,
					}}
				>
					{linhas.map(([rotulo, valor]) => (
						<View key={rotulo} accessible style={{ gap: 2 }}>
							<Texto v="apoio" suave>
								{rotulo}
							</Texto>
							<Texto v="ui">{valor}</Texto>
						</View>
					))}
				</View>
			</View>
		</Tela>
	);
}
