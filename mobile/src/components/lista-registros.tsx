import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { dataCurta } from "@/lib/agenda";
import { CATEGORIA } from "@/lib/categorias";
import type { Registro } from "@/lib/mesa";
import { ESPACO, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Botao } from "./botao";
import { MestreVinte } from "./mestre-vinte";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

export function LinhaRegistro({ registro }: { registro: Registro }) {
	const { cores } = useTema();
	const { Icone } = CATEGORIA[registro.categoria];
	return (
		<Tocavel
			onPress={() =>
				router.push({ pathname: "/registro", params: { id: registro.id } })
			}
			style={[estilos.linha, { backgroundColor: cores.superficie2 }]}
		>
			<Icone size={22} strokeWidth={2} color={cores.primaria} />
			<View style={{ flex: 1, minWidth: 0 }}>
				<Texto v="ui" numberOfLines={2}>
					{registro.titulo}
				</Texto>
				<Texto v="apoio" suave numberOfLines={1}>
					{registro.nota
						? `${dataCurta(registro.criadoEm)} · ${registro.nota}`
						: dataCurta(registro.criadoEm)}
				</Texto>
			</View>
			<ChevronRight size={20} strokeWidth={2} color={cores.textoSuave} />
		</Tocavel>
	);
}

type VazioProps = {
	titulo: string;
	texto: string;
	acao: string;
	onPress: () => void;
};

export function Vazio({ titulo, texto, acao, onPress }: VazioProps) {
	return (
		<View style={estilos.vazio}>
			<MestreVinte pose="dormir" tamanho={220} />
			<View style={{ gap: ESPACO.sm, maxWidth: 300 }}>
				<Texto v="secao" centro>
					{titulo}
				</Texto>
				<Texto suave centro>
					{texto}
				</Texto>
			</View>
			<View style={{ alignSelf: "stretch" }}>
				<Botao titulo={acao} onPress={onPress} />
			</View>
		</View>
	);
}

const estilos = StyleSheet.create({
	linha: {
		minHeight: 68,
		flexDirection: "row",
		alignItems: "center",
		gap: ESPACO.md,
		padding: ESPACO.lg,
		borderRadius: RAIO.md,
	},
	vazio: {
		flexGrow: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: ESPACO.lg,
		paddingBottom: ESPACO.xl,
	},
});
