import { Image } from "expo-image";
import { useId } from "react";
import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";
import { useTema } from "@/theme/use-tema";

/** Loops renderizados por video/mestre-vinte/render_app.py. */
const POSES = {
	acenar: require("@/assets/mestre/acenar.webp"),
	perguntar: require("@/assets/mestre/perguntar.webp"),
	preparar: require("@/assets/mestre/preparar.webp"),
	celebrar: require("@/assets/mestre/celebrar.webp"),
	dormir: require("@/assets/mestre/dormir.webp"),
};

type Props = { pose: keyof typeof POSES; tamanho: number };

export function MestreVinte({ pose, tamanho }: Props) {
	const parado = useReducedMotion();
	// sem os dois-pontos do useId, que quebram a referência url(#...) no SVG nativo
	const id = useId().replace(/\W/g, "");
	const { cores, escuro } = useTema();
	return (
		<View
			style={{ width: tamanho, height: tamanho, flexShrink: 0 }}
			importantForAccessibility="no-hide-descendants"
			accessibilityElementsHidden
		>
			{pose !== "perguntar" && (
				<Svg
					style={StyleSheet.absoluteFill}
					viewBox="0 0 100 100"
					pointerEvents="none"
				>
					<Defs>
						<RadialGradient id={`aura${id}`} cx="50%" cy="50%" r="50%">
							<Stop
								offset="0"
								stopColor={cores.primaria}
								stopOpacity={escuro ? 0.34 : 0.16}
							/>
							<Stop offset="1" stopColor={cores.primaria} stopOpacity={0} />
						</RadialGradient>
						<RadialGradient id={`sombra${id}`} cx="50%" cy="50%" r="50%">
							<Stop
								offset="0"
								stopColor="black"
								stopOpacity={escuro ? 0.7 : 0.26}
							/>
							<Stop offset="1" stopColor="black" stopOpacity={0} />
						</RadialGradient>
					</Defs>
					<Ellipse cx={50} cy={50} rx={50} ry={50} fill={`url(#aura${id})`} />
					<Ellipse
						cx={51}
						cy={92}
						rx={26}
						ry={4.5}
						fill={`url(#sombra${id})`}
					/>
				</Svg>
			)}
			<Image
				source={POSES[pose]}
				autoplay={!parado}
				contentFit="contain"
				style={StyleSheet.absoluteFill}
			/>
		</View>
	);
}
