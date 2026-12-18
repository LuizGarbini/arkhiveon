import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
	Easing,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withSequence,
	withSpring,
	withTiming,
} from "react-native-reanimated";
import Svg, { Polygon } from "react-native-svg";
import { color, font } from "./theme";
import { bump, tap } from "./ui";

/** Faces do d20 visto de frente, da mais clara (em cima) à mais escura. */
const faces = [
	["50,4 28,37 72,37", "hsl(256, 88%, 80%)"],
	["50,4 10,27 28,37", "hsl(256, 72%, 68%)"],
	["50,4 72,37 90,27", "hsl(256, 72%, 64%)"],
	["28,37 72,37 50,76", "hsl(256, 68%, 56%)"],
	["10,27 28,37 10,73", "hsl(256, 60%, 54%)"],
	["90,27 72,37 90,73", "hsl(257, 60%, 46%)"],
	["28,37 10,73 50,76", "hsl(257, 60%, 45%)"],
	["72,37 90,73 50,76", "hsl(258, 60%, 38%)"],
	["10,73 50,76 50,96", "hsl(258, 58%, 32%)"],
	["90,73 50,76 50,96", "hsl(259, 56%, 27%)"],
] as const;

export function D20({ size, value }: { size: number; value?: number }) {
	return (
		<View
			accessible={false}
			style={[styles.die, { width: size, height: size }]}
		>
			<Svg height={size} viewBox="0 0 100 100" width={size}>
				{faces.map(([points, fill]) => (
					<Polygon
						key={points}
						fill={fill}
						points={points}
						stroke="hsla(255, 100%, 92%, 0.55)"
						strokeLinejoin="round"
						strokeWidth={0.8}
					/>
				))}
			</Svg>
			{value === undefined ? null : (
				<Text
					allowFontScaling={false}
					style={[
						styles.value,
						{ fontSize: size * 0.17, lineHeight: size * 0.24 },
					]}
				>
					{value}
				</Text>
			)}
		</View>
	);
}

const float = {
	from: { transform: [{ translateY: -5 }] },
	to: { transform: [{ translateY: 5 }] },
};

/** Um toque, uma rolagem: o dado gira, assenta e mostra o número. */
export function RollableD20({
	size,
	value,
	onRoll,
}: {
	size: number;
	value: number | null;
	onRoll: (value: number) => void;
}) {
	const still = useReducedMotion();
	const [rolling, setRolling] = useState(false);
	const done = useRef(false);
	const turn = useSharedValue(0);
	const scale = useSharedValue(1);
	const height = useSharedValue(0);
	const moving = useAnimatedStyle(() => ({
		transform: [
			{ translateY: height.value },
			{ rotate: `${turn.value}deg` },
			{ scale: scale.value },
		],
	}));

	function roll() {
		if (done.current) return;
		done.current = true;
		tap();
		const result = 1 + Math.floor(Math.random() * 20);
		const finish = () => {
			setRolling(false);
			onRoll(result);
			bump();
		};
		if (still) return finish();
		setRolling(true);
		turn.value = withTiming(1080, {
			duration: 1150,
			easing: Easing.out(Easing.cubic),
		});
		height.value = withSequence(
			withTiming(-size * 0.35, {
				duration: 440,
				easing: Easing.out(Easing.quad),
			}),
			withTiming(0, { duration: 660, easing: Easing.bounce }),
		);
		scale.value = withSequence(
			withTiming(0.82, { duration: 550 }),
			withSpring(1, { damping: 9, stiffness: 160 }),
		);
		setTimeout(finish, 1100);
	}

	return (
		<Pressable
			accessibilityLabel={value ? `O dado deu ${value}` : "Rolar o d20"}
			accessibilityRole="button"
			accessibilityState={{ busy: rolling, disabled: value !== null }}
			disabled={value !== null}
			onPress={roll}
		>
			<Animated.View
				style={
					!still && !rolling && value === null
						? {
								animationName: float,
								animationDuration: 1600,
								animationIterationCount: "infinite",
								animationDirection: "alternate",
								animationTimingFunction: "ease-in-out",
							}
						: undefined
				}
			>
				<Animated.View style={moving}>
					<D20 size={size} value={rolling ? undefined : (value ?? 20)} />
				</Animated.View>
			</Animated.View>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	die: { alignItems: "center", justifyContent: "center" },
	value: {
		position: "absolute",
		top: "37%",
		color: color.onPrimary,
		fontFamily: font.bold,
		fontVariant: ["tabular-nums"],
	},
});
