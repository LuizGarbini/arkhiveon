import { Image } from "expo-image";
import { useId } from "react";
import { StyleSheet } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";
import { color } from "./theme";

const poses = {
	acenar: require("../assets/mestre/acenar.webp"),
	perguntar: require("../assets/mestre/perguntar.webp"),
	preparar: require("../assets/mestre/preparar.webp"),
	celebrar: require("../assets/mestre/celebrar.webp"),
	dormir: require("../assets/mestre/dormir.webp"),
};

/** O Mestre Vinte, mascote do Arkhiveon. Arte de Gabriel Arroyo. */
export function MestreVinte({
	pose,
	size,
}: {
	pose: keyof typeof poses;
	size: number;
}) {
	const still = useReducedMotion();
	// Os dois-pontos do useId quebram a referência url(#…) no SVG nativo.
	const id = useId().replace(/\W/g, "");
	return (
		<Animated.View
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			pointerEvents="none"
			style={{
				width: size,
				height: size,
				transitionProperty: ["width", "height"],
				transitionDuration: still ? 0 : 250,
			}}
		>
			{/* O busto é cortado na borda: não tem chão nem halo. */}
			{pose === "perguntar" ? null : (
				<Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 100">
					<Defs>
						<RadialGradient cx="50%" cy="50%" id={`halo${id}`} r="50%">
							<Stop
								offset="0"
								stopColor={color.primaryStrong}
								stopOpacity={0.34}
							/>
							<Stop
								offset="1"
								stopColor={color.primaryStrong}
								stopOpacity={0}
							/>
						</RadialGradient>
					</Defs>
					<Ellipse cx={50} cy={50} fill={`url(#halo${id})`} rx={50} ry={50} />
				</Svg>
			)}
			<Image
				autoplay={!still}
				contentFit="contain"
				source={poses[pose]}
				style={StyleSheet.absoluteFill}
			/>
		</Animated.View>
	);
}
