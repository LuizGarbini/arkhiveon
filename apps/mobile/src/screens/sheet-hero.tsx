import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { createContext, type ReactNode, useContext } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
	Extrapolation,
	interpolate,
	type SharedValue,
	scrollTo,
	useAnimatedReaction,
	useAnimatedRef,
	useAnimatedScrollHandler,
	useAnimatedStyle,
	useSharedValue,
	withDelay,
	withSequence,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Polygon } from "react-native-svg";
import type { Character } from "@/lib/store/types";
import { classLine, type SheetNumbers, signed } from "../character";
import { Icon } from "../icon";
import { useNav } from "../navigation";
import { nexOf } from "../ordem";
import { chosenArt } from "../portraits";
import { color, font, gutter, text, titleSize } from "../theme";
import { IconButton, Touchable } from "../ui";

/** Altura da capa aberta e recolhida, sem a área do relógio. Sem retrato, só o nome. */
const tall = 236;
const short = 132;
const closed = 52;
/** Vida, números e abas: ficam sempre à vista. */
const dock = 106;

/** O retrato de quem joga, ou a arte que a pessoa escolheu. Nunca uma arte de enfeite. */
function heroArt(character: Character) {
	const url = character.imageUrl ?? "";
	return /^https?:/.test(url) ? { uri: url } : chosenArt(character);
}
export const heroOpen = (character: Character) =>
	heroArt(character) ? tall : short;

// ── Rolagem ligada à capa ────────────────────────────────────────────

interface Frame {
	index: number;
	/** Página à vista: só ela move a capa. */
	active: SharedValue<number>;
	y: SharedValue<number>;
	/** Altura da capa aberta. */
	open: number;
}
const FrameContext = createContext<Frame | null>(null);

export function PageFrame({
	children,
	...frame
}: Frame & { children: ReactNode }) {
	return (
		<FrameContext.Provider value={frame}>{children}</FrameContext.Provider>
	);
}

/** Página da ficha. A capa recolhe com a rolagem e vale para todas as abas. */
export function SheetPage({ children }: { children: ReactNode }) {
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	const frame = useContext(FrameContext);
	const open = frame?.open ?? tall;
	const range = open - closed;
	const own = useSharedValue(0);
	const list = useAnimatedRef<Animated.ScrollView>();
	const index = frame?.index ?? 0;
	const active = frame?.active;
	const y = frame?.y;

	const onScroll = useAnimatedScrollHandler((event) => {
		own.value = event.contentOffset.y;
		if (y && active?.value === index) y.value = event.contentOffset.y;
	});
	// As abas ao lado acompanham a capa, para não abrirem com um vão.
	useAnimatedReaction(
		() => ({ on: active?.value === index, top: y?.value ?? 0 }),
		(now, before) => {
			if (!y) return;
			if (now.on) {
				if (before && !before.on) y.value = own.value;
				return;
			}
			const target =
				now.top >= range ? Math.max(own.value, range) : Math.max(0, now.top);
			if (Math.abs(target - own.value) < 0.5) return;
			own.value = target;
			scrollTo(list, 0, target, false);
		},
	);

	return (
		<Animated.ScrollView
			ref={list}
			contentContainerStyle={[
				styles.page,
				{
					minHeight: height + range,
					paddingTop: insets.top + open + dock + 16,
					paddingBottom: insets.bottom + 24,
				},
			]}
			onScroll={onScroll}
			scrollEventThrottle={16}
			scrollIndicatorInsets={{ top: open + dock }}
		>
			{children}
		</Animated.ScrollView>
	);
}

// ── Capa ─────────────────────────────────────────────────────────────

export function SheetHero({
	character,
	canEdit,
	maxHealth,
	y,
	children,
}: {
	character: Character;
	canEdit: boolean;
	maxHealth: number;
	y: SharedValue<number>;
	/** Vida, números e abas. */
	children: ReactNode;
}) {
	const nav = useNav();
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
	const name = character.characterName || "Sem nome";
	const url = character.imageUrl ?? "";
	const own = /^https?:/.test(url);
	const picture = heroArt(character);
	const open = heroOpen(character);
	const range = open - closed;
	const height = insets.top + open + dock;
	const health = character.health;
	const hurt = maxHealth > 0 && health <= maxHealth * 0.25;

	const seen = useSharedValue<number | null>(null);
	const flash = useSharedValue(0);
	const healed = useSharedValue(0);
	const shake = useSharedValue(0);
	// Dano treme e avermelha a capa; cura ilumina de verde.
	useAnimatedReaction(
		() => health,
		(now) => {
			const before = seen.value;
			seen.value = now;
			if (before === null || before === now) return;
			healed.value = now > before ? 1 : 0;
			// Espera o painel de vida, que cobre a capa, terminar de descer.
			flash.value = withDelay(
				340,
				withSequence(
					withTiming(1, { duration: 90 }),
					withTiming(0, { duration: 750 }),
				),
			);
			if (now < before)
				shake.value = withDelay(
					340,
					withSequence(
						withTiming(-9, { duration: 45 }),
						withTiming(8, { duration: 60 }),
						withTiming(-5, { duration: 60 }),
						withTiming(3, { duration: 60 }),
						withTiming(0, { duration: 70 }),
					),
				);
		},
		[health],
	);

	const move = useAnimatedStyle(() => ({
		transform: [{ translateY: -Math.min(range, Math.max(0, y.value)) }],
	}));
	const art = useAnimatedStyle(() => ({
		transform: [
			{ translateX: shake.value },
			{
				translateY: interpolate(
					y.value,
					[0, range],
					[0, range * 0.55],
					Extrapolation.CLAMP,
				),
			},
			{
				scale: interpolate(y.value, [-160, 0], [1.3, 1.04], {
					extrapolateRight: Extrapolation.CLAMP,
				}),
			},
		],
	}));
	const shade = useAnimatedStyle(() => ({
		opacity: interpolate(
			y.value,
			[range * 0.3, range],
			[0, 0.78],
			Extrapolation.CLAMP,
		),
	}));
	const title = useAnimatedStyle(() => ({
		opacity: interpolate(
			y.value,
			[0, range * 0.6],
			[1, 0],
			Extrapolation.CLAMP,
		),
	}));
	const compact = useAnimatedStyle(() => {
		const shown = interpolate(
			y.value,
			[range * 0.65, range],
			[0, 1],
			Extrapolation.CLAMP,
		);
		return { opacity: shown, transform: [{ translateY: (1 - shown) * 10 }] };
	});
	const red = useAnimatedStyle(() => ({
		opacity: healed.value ? 0 : flash.value * 0.5,
	}));
	const green = useAnimatedStyle(() => ({
		opacity: healed.value ? flash.value * 0.38 : 0,
	}));

	return (
		<>
			<Animated.View
				pointerEvents="box-none"
				style={[styles.hero, { height }, move]}
			>
				<View pointerEvents="none" style={StyleSheet.absoluteFill}>
					<Animated.View style={[styles.art, { height: height - 70 }, art]}>
						{picture ? (
							<Image
								accessible={false}
								contentFit="cover"
								contentPosition={own ? "top" : "center"}
								source={picture}
								style={StyleSheet.absoluteFill}
								transition={200}
							/>
						) : null}
					</Animated.View>
					{picture ? (
						<LinearGradient
							colors={[
								"hsla(253, 9%, 5%, 0.55)",
								"hsla(253, 9%, 5%, 0)",
								"hsla(253, 9%, 5%, 0.72)",
								color.background,
							]}
							locations={[0, 0.26, 0.56, 0.74]}
							style={StyleSheet.absoluteFill}
						/>
					) : null}
					{hurt && picture ? (
						<LinearGradient
							colors={["hsla(357, 80%, 38%, 0.5)", "hsla(357, 80%, 38%, 0)"]}
							style={StyleSheet.absoluteFill}
						/>
					) : null}
					<Animated.View style={[StyleSheet.absoluteFill, styles.red, red]} />
					<Animated.View
						style={[StyleSheet.absoluteFill, styles.green, green]}
					/>
					<Animated.View
						style={[StyleSheet.absoluteFill, styles.shade, shade]}
					/>
				</View>
				<View pointerEvents="box-none" style={styles.bottom}>
					<Animated.View pointerEvents="none" style={[styles.title, title]}>
						<Text
							accessibilityRole="header"
							maxFontSizeMultiplier={1.1}
							numberOfLines={2}
							style={[styles.name, titleSize(name, 30, 2, width)]}
						>
							{name}
						</Text>
						<Text
							maxFontSizeMultiplier={1.15}
							numberOfLines={1}
							style={styles.line}
						>
							{classLine(character)}
						</Text>
					</Animated.View>
					<View style={styles.dock}>{children}</View>
				</View>
			</Animated.View>
			<View
				pointerEvents="box-none"
				style={[styles.bar, { top: insets.top + 4 }]}
			>
				<View style={styles.round}>
					<IconButton
						icon="chevron-back"
						label="Voltar"
						onPress={() => nav.goBack()}
					/>
				</View>
				<Animated.View
					accessibilityElementsHidden
					importantForAccessibility="no-hide-descendants"
					pointerEvents="none"
					style={[styles.compact, compact]}
				>
					<Text
						maxFontSizeMultiplier={1.15}
						numberOfLines={1}
						style={text.heading}
					>
						{name}
					</Text>
				</Animated.View>
				{own ? (
					<View style={styles.round}>
						<IconButton
							icon="expand-outline"
							label={`Ver o retrato de ${name}`}
							onPress={() => nav.navigate("Photo", { url, title: name })}
						/>
					</View>
				) : null}
				{canEdit ? (
					<View style={styles.round}>
						<IconButton
							icon="create-outline"
							label="Editar ficha"
							onPress={() =>
								nav.navigate("EditCharacter", { id: character.id })
							}
						/>
					</View>
				) : null}
			</View>
		</>
	);
}

// ── Atributos ────────────────────────────────────────────────────────

type Ability = SheetNumbers["abilities"][number];

const wheel = { radius: 104, node: 86 };
const wheelWidth = 2 * wheel.radius * Math.sin((72 * Math.PI) / 180);
const wheelHeight = wheel.radius * (1 + Math.cos((36 * Math.PI) / 180));
/** A mesma ordem da ficha oficial, a partir do topo no sentido do relógio. */
const around = ["AGI", "INT", "VIG", "PRE", "FOR"];

const corner = (index: number, size: number) => {
	const angle = ((-90 + index * 72) * Math.PI) / 180;
	return {
		x: wheelWidth / 2 + size * Math.cos(angle),
		y: wheel.radius + size * Math.sin(angle),
	};
};
const ring = (size: number, step = 1) =>
	around
		.map((_, i) => corner((i * step) % 5, size))
		.map(({ x, y }) => `${x},${y}`)
		.join(" ");

export const fitsWheel = (abilities: Ability[]) =>
	abilities.length === 5 &&
	around.every((label) => abilities.some((a) => a.label === label));

/** Ordem Paranormal: os cinco atributos em volta do NEX, como na ficha. */
export function AbilityWheel({
	character,
	abilities,
	onRoll,
}: {
	character: Character;
	abilities: Ability[];
	onRoll: (ability: Ability) => void;
}) {
	return (
		<View style={styles.wheel}>
			<Svg
				accessible={false}
				height={wheelHeight}
				style={styles.wheelLines}
				width={wheelWidth}
			>
				<Polygon
					fill="none"
					points={ring(wheel.radius)}
					stroke={color.muted}
					strokeWidth={1.5}
				/>
				<Polygon
					fill="none"
					points={ring(wheel.radius, 2)}
					stroke={color.elevated}
					strokeWidth={1}
				/>
			</Svg>
			<View accessible style={styles.nex}>
				<Text maxFontSizeMultiplier={1.1} style={text.label}>
					NEX
				</Text>
				<Text maxFontSizeMultiplier={1.1} style={styles.nexValue}>
					{nexOf(character)}%
				</Text>
			</View>
			{around.map((label, i) => {
				const ability = abilities.find((a) => a.label === label);
				if (!ability) return null;
				const { x, y } = corner(i, wheel.radius);
				return (
					<View key={label} style={[styles.node, { left: x, top: y }]}>
						<Touchable
							accessibilityLabel={`${label} ${ability.score}. Rolar teste`}
							haptic
							onPress={() => onRoll(ability)}
							style={styles.nodeFace}
						>
							<Text maxFontSizeMultiplier={1.1} style={styles.nodeValue}>
								{ability.score}
							</Text>
							<Text maxFontSizeMultiplier={1.1} style={styles.nodeLabel}>
								{label}
							</Text>
						</Touchable>
					</View>
				);
			})}
		</View>
	);
}

/** Sistemas de d20: sigla, bônus grande e o valor por baixo. */
export function AbilityFace({ ability }: { ability: Ability }) {
	return (
		<>
			<Text maxFontSizeMultiplier={1.1} style={styles.faceLabel}>
				{ability.label}
			</Text>
			<Text maxFontSizeMultiplier={1.1} style={styles.faceValue}>
				{ability.modifier === null ? ability.score : signed(ability.modifier)}
			</Text>
			{ability.modifier === null ? null : (
				<Text maxFontSizeMultiplier={1.1} style={text.label}>
					{ability.score}
				</Text>
			)}
		</>
	);
}

/** Ataque pronto para rolar: o que se soma vem primeiro e bem grande. */
export function AttackCard({
	name,
	detail,
	bonus,
	label,
	onPress,
}: {
	name: string;
	detail: string;
	bonus: string;
	label: string;
	onPress: () => void;
}) {
	return (
		<Touchable
			accessibilityLabel={label}
			haptic
			onPress={onPress}
			style={styles.attack}
		>
			<Text
				adjustsFontSizeToFit
				maxFontSizeMultiplier={1.1}
				numberOfLines={1}
				style={styles.attackBonus}
			>
				{bonus}
			</Text>
			<View style={styles.compact}>
				<Text numberOfLines={2} style={text.strong}>
					{name}
				</Text>
				<Text numberOfLines={2} style={text.small}>
					{detail}
				</Text>
			</View>
			<Icon color={color.mutedForeground} name="dice" size={22} />
		</Touchable>
	);
}

const styles = StyleSheet.create({
	attack: {
		minHeight: 76,
		flexDirection: "row",
		alignItems: "center",
		gap: 14,
		paddingVertical: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	attackBonus: {
		...text.number,
		minWidth: 48,
		maxWidth: 104,
		fontSize: 26,
		lineHeight: 32,
	},
	page: { gap: 16, paddingHorizontal: gutter },
	hero: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		overflow: "hidden",
		backgroundColor: color.background,
	},
	art: { position: "absolute", top: 0, left: 0, right: 0 },
	red: { backgroundColor: color.destructive },
	green: { backgroundColor: color.success },
	shade: { backgroundColor: color.background },
	bottom: { flex: 1, justifyContent: "flex-end" },
	title: { paddingHorizontal: gutter, paddingBottom: 14, gap: 2 },
	name: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 30,
		lineHeight: 37,
		textShadowColor: "hsla(253, 40%, 3%, 0.8)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 10,
	},
	line: {
		color: "hsl(250, 25%, 84%)",
		fontFamily: font.medium,
		fontSize: 14,
		lineHeight: 20,
	},
	dock: { height: dock, justifyContent: "space-between" },
	bar: {
		position: "absolute",
		left: 12,
		right: 12,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
	},
	round: { borderRadius: 22, backgroundColor: "hsla(253, 25%, 6%, 0.55)" },
	compact: { flex: 1, minWidth: 0 },
	wheel: {
		alignSelf: "center",
		width: wheelWidth + wheel.node,
		height: wheelHeight + wheel.node,
		padding: wheel.node / 2,
	},
	wheelLines: {
		position: "absolute",
		left: wheel.node / 2,
		top: wheel.node / 2,
	},
	nex: {
		position: "absolute",
		left: 0,
		right: 0,
		top: wheel.node / 2 + wheel.radius - 24,
		alignItems: "center",
	},
	nexValue: { ...text.number, fontSize: 24, lineHeight: 30 },
	node: { position: "absolute", width: wheel.node, height: wheel.node },
	nodeFace: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: wheel.node / 2,
		backgroundColor: color.card,
	},
	nodeValue: { ...text.number, fontSize: 32, lineHeight: 36 },
	nodeLabel: {
		color: color.mutedForeground,
		fontFamily: font.semibold,
		fontSize: 12,
		letterSpacing: 0.8,
	},
	faceLabel: {
		color: color.mutedForeground,
		fontFamily: font.semibold,
		fontSize: 12,
	},
	faceValue: { ...text.number, fontSize: 30, lineHeight: 36 },
});
