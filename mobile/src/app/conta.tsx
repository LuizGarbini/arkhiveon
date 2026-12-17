import { router } from "expo-router";
import { View } from "react-native";
import { Botao } from "@/components/botao";
import { MestreVinte } from "@/components/mestre-vinte";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { TopoModal } from "@/components/topo-modal";
import { ESPACO } from "@/theme/tokens";

/** Lugar reservado: o login e o cadastro reais (Supabase) entram aqui na próxima etapa. */
export default function Conta() {
	return (
		<>
			<TopoModal titulo="Conta" />
			<Tela
				semTopo
				centro
				rodape={
					<Botao
						titulo="Entendi"
						onPress={() =>
							router.canGoBack() ? router.back() : router.replace("/")
						}
					/>
				}
			>
				<View style={{ alignItems: "center", gap: ESPACO.lg }}>
					<MestreVinte pose="dormir" tamanho={220} />
					<View style={{ gap: ESPACO.sm, maxWidth: 320 }}>
						<Texto v="secao" centro>
							Login e cadastro chegam em breve
						</Texto>
						<Texto suave centro>
							Nesta versão, tudo o que você criar fica salvo só neste aparelho.
						</Texto>
					</View>
				</View>
			</Tela>
		</>
	);
}
