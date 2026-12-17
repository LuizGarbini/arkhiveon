import {
	Pressable,
	type PressableProps,
	type StyleProp,
	type ViewStyle,
} from "react-native";
import Animated, {
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style"> & {
	style?: StyleProp<ViewStyle>;
	/** Alvos grandes encolhem menos. */
	escala?: number;
};

export function Tocavel({
	escala = 0.98,
	style,
	onPressIn,
	onPressOut,
	...resto
}: Props) {
	const s = useSharedValue(1);
	const animado = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
	return (
		<AnimatedPressable
			accessibilityRole="button"
			{...resto}
			onPressIn={(e) => {
				s.set(withTiming(escala, { duration: 90 }));
				onPressIn?.(e);
			}}
			onPressOut={(e) => {
				s.set(withTiming(1, { duration: 160 }));
				onPressOut?.(e);
			}}
			style={[style, animado]}
		/>
	);
}
