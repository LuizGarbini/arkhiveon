import { router } from "expo-router";
import { ChevronRight, CloudUpload } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { D20 } from "@/components/d20";
import { DestaqueSessao } from "@/components/destaque-sessao";
import { Dicas } from "@/components/dicas";
import { PrimeirosPassos } from "@/components/primeiros-passos";
import { Semana } from "@/components/semana";
import { Tela } from "@/components/tela";
import { Texto } from "@/components/texto";
import { Tocavel } from "@/components/tocavel";
import { useMesa } from "@/lib/mesa";
import { sistemaPorValor } from "@/lib/sistemas";
import { ESPACO, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";

const PAPEL = {
	mestre: "Mestre",
	jogador: "Na mesa",
	ambos: "Mestre e na mesa",
} as const;

export default function Inicio() {
	const { cores } = useTema();
	const { nome, papel, sistema } = useMesa((s) => s.respostas);
	const detalhe = [papel && PAPEL[papel], sistemaPorValor(sistema)?.nome]
		.filter(Boolean)
		.join(" · ");
	return (
		<Tela>
			<View style={{ gap: ESPACO.xl }}>
				<View style={estilos.topo}>
					<View
						style={[estilos.avatar, { backgroundColor: cores.primariaSuave }]}
					>
						<Texto
							v="secao"
							accessibilityRole="none"
							cor={cores.primaria}
							allowFontScaling={false}
						>
							{Array.from(nome)[0]?.toUpperCase()}
						</Texto>
					</View>
					<View style={{ flex: 1, minWidth: 0 }}>
						<Texto v="secao" numberOfLines={1}>
							{nome}
						</Texto>
						<Texto v="apoio" suave numberOfLines={1}>
							{detalhe}
						</Texto>
					</View>
					<Tocavel
						accessibilityLabel="Rolar dado"
						escala={0.92}
						onPress={() => router.push("/dado")}
						style={estilos.dado}
					>
						<D20 tamanho={34} />
					</Tocavel>
				</View>

				<DestaqueSessao />
				<PrimeirosPassos />
				<Semana />
				<Dicas />

				<Tocavel
					onPress={() => router.push("/conta")}
					style={[estilos.conta, { borderColor: cores.linha }]}
				>
					<CloudUpload size={22} strokeWidth={2} color={cores.primaria} />
					<View style={{ flex: 1, minWidth: 0 }}>
						<Texto v="ui">Crie sua conta</Texto>
						<Texto v="apoio" suave>
							Por enquanto, a mesa vive só neste aparelho
						</Texto>
					</View>
					<ChevronRight size={20} strokeWidth={2} color={cores.textoSuave} />
				</Tocavel>
			</View>
		</Tela>
	);
}

const estilos = StyleSheet.create({
	topo: { flexDirection: "row", alignItems: "center", gap: ESPACO.md },
	avatar: {
		width: 48,
		height: 48,
		flexShrink: 0,
		borderRadius: RAIO.total,
		alignItems: "center",
		justifyContent: "center",
	},
	dado: {
		width: 48,
		height: 48,
		flexShrink: 0,
		alignItems: "center",
		justifyContent: "center",
	},
	conta: {
		flexDirection: "row",
		alignItems: "center",
		gap: ESPACO.md,
		padding: ESPACO.lg,
		borderWidth: 1,
		borderRadius: RAIO.lg,
	},
});
