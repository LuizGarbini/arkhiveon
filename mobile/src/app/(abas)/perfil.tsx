import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Botao } from "@/components/botao";
import { Cartao } from "@/components/cartao";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { DIAS } from "@/lib/agenda";
import { useMesa } from "@/lib/mesa";
import { sistemaPorValor } from "@/lib/sistemas";
import { ESPACO } from "@/theme/tokens";

export default function Perfil() {
	const r = useMesa((s) => s.respostas);
	const total = useMesa((s) => s.registros.length);
	const recomecar = useMesa((s) => s.recomecar);
	const [confirmando, setConfirmando] = useState(false);
	const linhas: [string, string][] = [
		...(r.papel === "jogador"
			? ([["Personagem", r.personagem]] as [string, string][])
			: ([
					["Mundo", r.mundo],
					["Campanha", r.campanha],
				] as [string, string][])),
		["Sistema", sistemaPorValor(r.sistema)?.nome ?? "—"],
		[
			"Quando jogam",
			r.ritmo?.tipo === "fixo"
				? `${DIAS[r.ritmo.dia].longo}, ${r.ritmo.hora}h`
				: "Sem dia fixo",
		],
	];
	return (
		<Tela>
			<View style={{ gap: ESPACO.xl }}>
				<Texto v="titulo">{r.nome}</Texto>
				<Cartao style={{ gap: ESPACO.lg }}>
					{linhas.map(([rotulo, valor]) => (
						<View key={rotulo} accessible style={{ gap: 2 }}>
							<Texto v="apoio" suave>
								{rotulo}
							</Texto>
							<Texto v="ui">{valor}</Texto>
						</View>
					))}
				</Cartao>
				<Botao titulo="Criar conta" onPress={() => router.push("/conta")} />
				<View style={{ gap: ESPACO.md }}>
					<Texto v="secao">Começar do zero</Texto>
					<Texto v="apoio" suave>
						{confirmando
							? `Isso apaga a mesa deste aparelho${total ? `, com ${total} ${total === 1 ? "anotação" : "anotações"}` : ""}. Não dá para desfazer.`
							: "Volta para a primeira tela, como numa conta nova."}
					</Texto>
					{confirmando ? (
						<>
							{/* a saída segura fica sob o dedo: toque duplo não apaga a mesa */}
							<Botao
								tipo="secundario"
								titulo="Manter minha mesa"
								onPress={() => setConfirmando(false)}
							/>
							<Botao
								tipo="secundario"
								titulo="Apagar e recomeçar"
								onPress={recomecar}
							/>
						</>
					) : (
						<Botao
							tipo="secundario"
							titulo="Refazer o onboarding"
							onPress={() => setConfirmando(true)}
						/>
					)}
				</View>
			</View>
		</Tela>
	);
}
