import { router } from "expo-router";
import { useWindowDimensions, View } from "react-native";
import { Botao } from "@/components/botao";
import { MestreVinte } from "@/components/mestre-vinte";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { ESPACO } from "@/theme/tokens";

export default function BoasVindas() {
	const { width, height } = useWindowDimensions();
	return (
		<Tela
			centro
			rodape={
				<>
					<Botao
						titulo="Montar minha mesa"
						onPress={() => router.push("/boas-vindas/ola")}
					/>
					<Botao
						titulo="Já tenho conta"
						tipo="secundario"
						onPress={() => router.push("/conta")}
					/>
				</>
			}
		>
			<View style={{ alignItems: "center", gap: ESPACO.xl }}>
				<MestreVinte
					pose="acenar"
					tamanho={Math.min(width * 0.82, height * 0.42, 380)}
				/>
				<View style={{ alignItems: "center", gap: ESPACO.sm }}>
					<Texto v="display" centro>
						Arkhiveon
					</Texto>
					<Texto suave centro>
						{"Você conta a história.\nA gente lembra de tudo."}
					</Texto>
				</View>
			</View>
		</Tela>
	);
}
