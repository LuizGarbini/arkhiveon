import { router } from "expo-router";
import { View } from "react-native";
import { DestaqueSessao } from "@/components/destaque-sessao";
import { LinhaRegistro, Vazio } from "@/components/lista-registros";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { useMesa } from "@/lib/mesa";
import { ESPACO } from "@/theme/tokens";

export default function Sessoes() {
	const registros = useMesa((s) => s.registros);
	const sessoes = registros.filter((r) => r.categoria === "sessao");
	return (
		<Tela>
			<View style={{ gap: ESPACO.xl, flexGrow: 1 }}>
				<Texto v="titulo">Sessões</Texto>
				{sessoes.length > 0 ? (
					<>
						<DestaqueSessao />
						<View style={{ gap: ESPACO.md }}>
							<Texto v="secao">Diário</Texto>
							<View style={{ gap: ESPACO.sm }}>
								{sessoes.map((r) => (
									<LinhaRegistro key={r.id} registro={r} />
								))}
							</View>
						</View>
					</>
				) : (
					<Vazio
						titulo="Nenhuma sessão no diário"
						texto="Escreva o resumo enquanto está fresco. Na próxima, ninguém pergunta “onde a gente parou?”"
						acao="Escrever a primeira"
						onPress={() =>
							router.push({
								pathname: "/registro",
								params: { categoria: "sessao" },
							})
						}
					/>
				)}
			</View>
		</Tela>
	);
}
