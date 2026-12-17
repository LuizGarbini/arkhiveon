import { router } from "expo-router";
import { Check, ChevronRight, Dices } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { CATEGORIA, categoriasPorFoco } from "@/lib/categorias";
import { useMesa } from "@/lib/mesa";
import { ESPACO, RAIO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Cartao } from "./cartao";
import { Texto } from "./texto";
import { Tocavel } from "./tocavel";

/** Conta nova: o que a pessoa disse que mais se perde vira a lista do que fazer. */
export function PrimeirosPassos() {
	const { cores } = useTema();
	const foco = useMesa((s) => s.respostas.foco);
	const registros = useMesa((s) => s.registros);
	const rolagem = useMesa((s) => s.primeiraRolagem);

	const passos = categoriasPorFoco(foco)
		.slice(0, 3)
		.map((c) => ({
			id: c,
			titulo: CATEGORIA[c].primeiro,
			Icone: CATEGORIA[c].Icone,
			feito: registros.some((r) => r.categoria === c),
		}));
	const feitos = passos.filter((p) => p.feito).length;
	if (feitos === passos.length) return null;

	return (
		<View style={{ gap: ESPACO.md }}>
			<View style={estilos.topo}>
				<Texto v="secao">Primeiros passos</Texto>
				<Texto v="apoio" suave style={{ fontVariant: ["tabular-nums"] }}>
					{`${feitos + 1} de ${passos.length + 1}`}
				</Texto>
			</View>
			<Cartao style={{ paddingVertical: ESPACO.xs }}>
				<View
					style={estilos.linha}
					accessible
					accessibilityLabel={`Primeira rolagem feita: ${rolagem}`}
				>
					<Marca feito>
						<Dices size={18} strokeWidth={2} color={cores.textoSuave} />
					</Marca>
					<Texto suave style={estilos.texto}>
						{`Primeiro d20: deu ${rolagem}`}
					</Texto>
				</View>
				{passos.map(({ id, titulo, Icone, feito }) => (
					<Tocavel
						key={id}
						disabled={feito}
						accessibilityState={{ checked: feito, disabled: feito }}
						onPress={() =>
							router.push({ pathname: "/registro", params: { categoria: id } })
						}
						style={estilos.linha}
					>
						<Marca feito={feito}>
							<Icone size={18} strokeWidth={2} color={cores.primaria} />
						</Marca>
						<Texto
							v={feito ? "corpo" : "ui"}
							suave={feito}
							style={estilos.texto}
						>
							{titulo}
						</Texto>
						{!feito && (
							<ChevronRight
								size={20}
								strokeWidth={2}
								color={cores.textoSuave}
							/>
						)}
					</Tocavel>
				))}
			</Cartao>
		</View>
	);
}

function Marca({
	feito,
	children,
}: {
	feito: boolean;
	children: React.ReactNode;
}) {
	const { cores } = useTema();
	return (
		<View
			style={[
				estilos.marca,
				{ backgroundColor: feito ? cores.primaria : cores.primariaSuave },
			]}
		>
			{feito ? (
				<Check size={18} strokeWidth={2.5} color={cores.fundo} />
			) : (
				children
			)}
		</View>
	);
}

const estilos = StyleSheet.create({
	topo: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		gap: ESPACO.md,
	},
	linha: {
		flexDirection: "row",
		alignItems: "center",
		gap: ESPACO.md,
		minHeight: 56,
		paddingVertical: ESPACO.sm,
	},
	texto: { flex: 1, minWidth: 0 },
	marca: {
		width: 34,
		height: 34,
		flexShrink: 0,
		borderRadius: RAIO.sm,
		alignItems: "center",
		justifyContent: "center",
	},
});
