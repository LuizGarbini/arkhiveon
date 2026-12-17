import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ultimosSeteDias } from "@/lib/agenda";
import { useMesa } from "@/lib/mesa";
import { ESPACO } from "@/theme/tokens";
import { useTema } from "@/theme/use-tema";
import { Cartao } from "./cartao";
import { Texto } from "./texto";

const ALTURA = 56;

/** Uma série só: sem legenda nem eixo. O total é o número grande; as barras dão a forma da semana. */
export function Semana() {
	const { cores } = useTema();
	const registros = useMesa((s) => s.registros);
	const [agora] = useState(() => new Date());
	const dias = ultimosSeteDias(
		registros.map((r) => r.criadoEm),
		agora,
	);
	const total = dias.reduce((soma, d) => soma + d.total, 0);
	const maior = Math.max(1, ...dias.map((d) => d.total));

	return (
		<Cartao>
			<View
				accessible
				accessibilityLabel={`${total} anotações nos últimos 7 dias. ${dias.map((d) => `${d.dia}: ${d.total}`).join(", ")}`}
				style={estilos.linha}
			>
				<View style={{ flex: 1, minWidth: 0 }}>
					<Texto v="ui">Suas anotações</Texto>
					<Texto v="numero" style={{ marginTop: ESPACO.sm }}>
						{total}
					</Texto>
					<Texto v="apoio" suave>
						{total === 0 ? "nenhuma ainda" : "nos últimos 7 dias"}
					</Texto>
				</View>
				<View style={estilos.barras}>
					{dias.map((d, i) => (
						<View key={d.dia} style={estilos.coluna}>
							<View
								style={[
									estilos.barra,
									d.total > 0
										? {
												height: Math.max(8, (d.total / maior) * ALTURA),
												backgroundColor: cores.primaria,
											}
										: {
												height: 3,
												borderTopStartRadius: 2,
												borderTopEndRadius: 2,
												backgroundColor: cores.contorno,
											},
								]}
							/>
							<Texto v="legenda" suave={i !== 6} allowFontScaling={false}>
								{d.dia[0]}
							</Texto>
						</View>
					))}
				</View>
			</View>
		</Cartao>
	);
}

const estilos = StyleSheet.create({
	linha: { flexDirection: "row", alignItems: "flex-end", gap: ESPACO.lg },
	barras: {
		flexDirection: "row",
		alignItems: "flex-end",
		gap: 6,
		flexShrink: 0,
	},
	coluna: { alignItems: "center", gap: ESPACO.xs, width: 16 },
	barra: { width: 14, borderTopStartRadius: 4, borderTopEndRadius: 4 },
});
