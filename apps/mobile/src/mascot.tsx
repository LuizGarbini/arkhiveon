import { Image } from "expo-image";
import { StyleSheet } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

const poses = {
	acenar: require("../assets/grimorio/acenar.webp"),
	perguntar: require("../assets/grimorio/perguntar.webp"),
	preparar: require("../assets/grimorio/preparar.webp"),
	celebrar: require("../assets/grimorio/celebrar.webp"),
	dormir: require("../assets/grimorio/dormir.webp"),
};

/** O Grimório, mascote do Arkhiveon. */
export function Mascot({
	pose,
	size,
}: {
	pose: keyof typeof poses;
	size: number;
}) {
	const still = useReducedMotion();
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
			<Image
				autoplay={!still}
				contentFit="contain"
				source={poses[pose]}
				style={StyleSheet.absoluteFill}
			/>
		</Animated.View>
	);
}
