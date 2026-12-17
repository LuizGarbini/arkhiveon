import { StyleSheet, View } from "react-native";
import Svg, { Polygon } from "react-native-svg";
import { SOBRE_IMPACTO } from "@/theme/tokens";
import { Texto } from "./texto";

const V = ["50,2", "92,26", "92,74", "50,98", "8,74", "8,26"];
const [A, B, C] = ["25,35", "75,35", "50,78"];

/** Mesma geometria da marca: triângulo da frente apontando para baixo. */
const FACES: [pontos: string, cor: string][] = [
	[`${V[0]} ${A} ${B}`, "hsl(256, 100%, 79%)"],
	[`${V[0]} ${V[5]} ${A}`, "hsl(254, 92%, 70%)"],
	[`${V[0]} ${V[1]} ${B}`, "hsl(254, 86%, 66%)"],
	[`${V[5]} ${V[4]} ${A}`, "hsl(254, 76%, 58%)"],
	[`${V[1]} ${V[2]} ${B}`, "hsl(253, 68%, 49%)"],
	[`${V[4]} ${A} ${C}`, "hsl(254, 72%, 52%)"],
	[`${V[2]} ${B} ${C}`, "hsl(253, 66%, 43%)"],
	[`${V[4]} ${V[3]} ${C}`, "hsl(253, 66%, 38%)"],
	[`${V[2]} ${V[3]} ${C}`, "hsl(253, 68%, 33%)"],
	[`${A} ${B} ${C}`, "hsl(254, 72%, 56%)"],
];

export function D20({
	tamanho,
	valor,
}: {
	tamanho: number;
	valor?: number | null;
}) {
	return (
		<View style={{ width: tamanho, height: tamanho }}>
			<Svg width={tamanho} height={tamanho} viewBox="0 0 100 100">
				{FACES.map(([pontos, cor]) => (
					<Polygon
						key={pontos}
						points={pontos}
						fill={cor}
						stroke="hsl(256, 100%, 86%)"
						strokeWidth={0.6}
						strokeLinejoin="round"
					/>
				))}
			</Svg>
			{valor != null && (
				<View style={[StyleSheet.absoluteFill, estilos.centro]}>
					<Texto
						v="numero"
						cor={SOBRE_IMPACTO}
						allowFontScaling={false}
						style={{ fontSize: tamanho * 0.2, lineHeight: tamanho * 0.25 }}
					>
						{valor}
					</Texto>
				</View>
			)}
		</View>
	);
}

// o baricentro do triângulo da frente fica um pouco acima do meio
const estilos = StyleSheet.create({
	centro: {
		alignItems: "center",
		justifyContent: "center",
		paddingBottom: "3%",
	},
});
