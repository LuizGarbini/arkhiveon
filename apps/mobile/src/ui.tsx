import * as Haptics from "expo-haptics";
import { Image, type ImageSource } from "expo-image";
import {
	type ComponentProps,
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	ActivityIndicator,
	Platform,
	Pressable,
	type StyleProp,
	StyleSheet,
	Text,
	TextInput,
	Vibration,
	View,
	type ViewStyle,
} from "react-native";
import Animated, {
	cancelAnimation,
	FadeInDown,
	FadeInUp,
	FadeOutDown,
	FadeOutUp,
	interpolateColor,
	useAnimatedStyle,
	useDerivedValue,
	useReducedMotion,
	useSharedValue,
	withRepeat,
	withSpring,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { errorMessage } from "./backend";
import type { IconName } from "./entities";
import { Icon } from "./icon";
import { Mascot } from "./mascot";
import { color, font, gutter, radius, text, touch } from "./theme";

export const tap = () => void Haptics.selectionAsync().catch(() => {});
/** Toque mais firme, para o que muda o rumo da mesa: crítico, queda, cura. */
export const bump = () =>
	void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});

/** Chama quem está com o celular na mão, mas olhando para a mesa. */
export function callAttention() {
	if (Platform.OS === "android") return Vibration.vibrate([0, 180, 110, 260]);
	const ring = () =>
		void Haptics.notificationAsync(
			Haptics.NotificationFeedbackType.Success,
		).catch(() => {});
	ring();
	setTimeout(ring, 420);
}

/** Mola curta e sem balanço: a mesma em todo o app. */
export const spring = { damping: 22, stiffness: 260, mass: 0.8 };
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Ampliação de texto do sistema sem estourar linhas de altura contada. */
const compactScale = 1.25;

export function Touchable({
	onPress,
	style,
	children,
	haptic = false,
	solid = false,
	...props
}: Omit<ComponentProps<typeof Pressable>, "style" | "children" | "onPress"> & {
	onPress?: () => void;
	style?: StyleProp<ViewStyle>;
	children: ReactNode;
	haptic?: boolean;
	/** Desativado aqui é só "sem ação": o conteúdo continua com a cor cheia. */
	solid?: boolean;
}) {
	const press = useSharedValue(0);
	const off = Boolean(props.disabled);
	// Desativar no meio do toque não pode deixar o botão encolhido.
	const pressing = useAnimatedStyle(() => ({
		opacity: off && !solid ? 0.45 : off ? 1 : 1 - press.value * 0.22,
		transform: [{ scale: off ? 1 : 1 - press.value * 0.03 }],
	}));
	return (
		<AnimatedPressable
			accessibilityRole="button"
			{...props}
			onPress={() => {
				press.value = withSpring(0, spring);
				if (haptic) tap();
				onPress?.();
			}}
			onPressIn={() => {
				press.value = withTiming(1, { duration: 80 });
			}}
			onPressOut={() => {
				press.value = withSpring(0, spring);
			}}
			style={[style, pressing]}
		>
			{children}
		</AnimatedPressable>
	);
}

export function Button({
	label,
	onPress,
	icon,
	variant = "primary",
	busy = false,
	disabled = false,
	style,
}: {
	label: string;
	onPress: () => void;
	icon?: IconName;
	variant?:
		| "primary"
		| "soft"
		| "ghost"
		| "quiet"
		| "danger"
		| "success"
		| "quietDanger";
	busy?: boolean;
	disabled?: boolean;
	style?: StyleProp<ViewStyle>;
}) {
	const tint = {
		primary: color.onPrimary,
		soft: color.foreground,
		ghost: color.foreground,
		quiet: color.mutedForeground,
		danger: color.destructive,
		success: color.success,
		quietDanger: color.destructive,
	}[variant];
	const background = {
		primary: color.primaryStrong,
		soft: color.elevated,
		ghost: color.elevated,
		quiet: "transparent",
		danger: color.destructiveMuted,
		success: color.successMuted,
		quietDanger: "transparent",
	}[variant];
	return (
		<Touchable
			accessibilityLabel={label}
			accessibilityState={{ busy, disabled: disabled || busy }}
			disabled={disabled || busy}
			onPress={onPress}
			style={[styles.button, { backgroundColor: background }, style]}
		>
			{busy ? (
				<ActivityIndicator color={tint} />
			) : icon ? (
				<Icon name={icon} size={18} color={tint} />
			) : null}
			<Text
				maxFontSizeMultiplier={compactScale}
				numberOfLines={1}
				style={[styles.buttonLabel, { color: tint }]}
			>
				{label}
			</Text>
		</Touchable>
	);
}

export function IconButton({
	icon,
	label,
	onPress,
	tint = color.foreground,
	filled = false,
	disabled,
}: {
	icon: IconName;
	label: string;
	onPress: () => void;
	tint?: string;
	filled?: boolean;
	disabled?: boolean;
}) {
	return (
		<Touchable
			accessibilityLabel={label}
			disabled={disabled}
			onPress={onPress}
			style={[styles.iconButton, filled && styles.iconButtonFilled]}
		>
			<Icon name={icon} size={22} color={tint} />
		</Touchable>
	);
}

/** Cabeçalho das abas: título, uma linha de contexto e ações à direita. */
export function ScreenHeader({
	title,
	subtitle,
	children,
	onBack,
}: {
	title: string;
	subtitle?: string;
	children?: ReactNode;
	onBack?: () => void;
}) {
	const insets = useSafeAreaInsets();
	return (
		<View style={[styles.header, { paddingTop: insets.top + 6 }]}>
			{onBack ? (
				<View style={styles.back}>
					<IconButton icon="chevron-back" label="Voltar" onPress={onBack} />
				</View>
			) : null}
			<View style={styles.flex}>
				<Text
					accessibilityRole="header"
					maxFontSizeMultiplier={compactScale}
					numberOfLines={1}
					style={onBack ? text.heading : text.title}
				>
					{title}
				</Text>
				{subtitle ? (
					<Text
						maxFontSizeMultiplier={compactScale}
						numberOfLines={1}
						style={text.small}
					>
						{subtitle}
					</Text>
				) : null}
			</View>
			{children}
		</View>
	);
}

export function SearchField({
	value,
	onChange,
	placeholder,
	autoFocus,
}: {
	autoFocus?: boolean;
	value: string;
	onChange: (value: string) => void;
	placeholder: string;
}) {
	return (
		<View style={styles.search}>
			<Icon name="search" size={17} color={color.mutedForeground} />
			<TextInput
				accessibilityLabel={placeholder}
				autoCorrect={false}
				autoFocus={autoFocus}
				clearButtonMode="while-editing"
				onChangeText={onChange}
				placeholder={placeholder}
				placeholderTextColor={color.mutedForeground}
				returnKeyType="search"
				selectionColor={color.primary}
				style={styles.searchInput}
				value={value}
			/>
		</View>
	);
}

export function Segments<T extends string>({
	value,
	options,
	onChange,
}: {
	value: T;
	options: readonly { value: T; label: string }[];
	onChange: (value: T) => void;
}) {
	const [width, setWidth] = useState(0);
	const step = options.length > 0 ? (width - 6) / options.length : 0;
	const index = Math.max(
		0,
		options.findIndex((option) => option.value === value),
	);
	const x = useDerivedValue(() => withSpring(index * step, spring));
	const thumb = useAnimatedStyle(() => ({
		transform: [{ translateX: x.value }],
	}));
	return (
		<View
			accessibilityRole="tablist"
			onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
			style={styles.segments}
		>
			{width > 0 ? (
				<Animated.View style={[styles.segmentThumb, { width: step }, thumb]} />
			) : null}
			{options.map((option) => {
				const selected = option.value === value;
				return (
					<Pressable
						key={option.value}
						accessibilityRole="tab"
						accessibilityState={{ selected }}
						onPress={() => {
							tap();
							onChange(option.value);
						}}
						style={styles.segment}
					>
						<Text
							maxFontSizeMultiplier={1.15}
							numberOfLines={1}
							style={[styles.segmentLabel, selected && styles.segmentLabelOn]}
						>
							{option.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

export function Card({
	children,
	style,
}: {
	children: ReactNode;
	style?: StyleProp<ViewStyle>;
}) {
	return <View style={[styles.card, style]}>{children}</View>;
}

export function Section({
	title,
	action,
	onAction,
	aside,
	children,
}: {
	title: string;
	action?: string;
	onAction?: () => void;
	/** Controle no canto do título. */
	aside?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<View style={styles.section}>
			<View style={styles.sectionHeader}>
				<Text accessibilityRole="header" style={[text.heading, styles.flex]}>
					{title}
				</Text>
				{action && onAction ? (
					<Touchable
						hitSlop={{ top: 10, bottom: 10, left: 12, right: 8 }}
						onPress={onAction}
					>
						<Text style={styles.sectionAction}>{action}</Text>
					</Touchable>
				) : null}
				{aside}
			</View>
			{children}
		</View>
	);
}

export function Pill({
	label,
	tint = color.mutedForeground,
	icon,
}: {
	label: string;
	tint?: string;
	icon?: IconName;
}) {
	return (
		<View style={styles.pill}>
			{icon ? <Icon name={icon} size={12} color={tint} /> : null}
			<Text
				maxFontSizeMultiplier={compactScale}
				numberOfLines={1}
				style={[styles.pillLabel, { color: tint }]}
			>
				{label}
			</Text>
		</View>
	);
}

export function Avatar({
	uri,
	name,
	size = 48,
	icon,
	tint = color.mutedForeground,
	fallback,
	round = false,
}: {
	uri?: string;
	name: string;
	/** Arte usada enquanto não há imagem própria. */
	fallback?: ImageSource;
	size?: number;
	icon?: IconName;
	tint?: string;
	/** Gente é redonda, como a peça no mapa; coisa é quadrada. */
	round?: boolean;
}) {
	const frame = {
		width: size,
		height: size,
		borderRadius: size * (round ? 0.5 : 0.28),
	};
	// Foto apagada ou sem internet: volta para a arte ou para a inicial.
	const [broken, setBroken] = useState<string | null>(null);
	const source =
		uri && uri !== broken && /^https?:\/\//.test(uri) ? { uri } : fallback;
	if (source)
		return (
			<Image
				accessible={false}
				contentFit="cover"
				contentPosition={source === fallback ? "center" : "top"}
				onError={() => uri && source !== fallback && setBroken(uri)}
				source={source}
				style={[frame, styles.avatar]}
				transition={150}
			/>
		);
	// "Aldric, o ferreiro cego" vira "A"; "Irmã Veyra" vira "IV".
	const initials = (name.split(",")[0] ?? "")
		.split(/\s+/)
		.filter((word) => word.length > 2)
		.slice(0, 2)
		.map((word) => word[0]?.toUpperCase())
		.join("");
	return (
		<View accessible={false} style={[frame, styles.avatar]}>
			{icon ? (
				<Icon name={icon} size={size * 0.44} color={tint} />
			) : (
				<Text
					allowFontScaling={false}
					style={{ color: tint, fontFamily: font.bold, fontSize: size * 0.34 }}
				>
					{initials || name.trim()[0]?.toUpperCase() || "?"}
				</Text>
			)}
		</View>
	);
}

export function hpTint(current: number, max: number): string {
	const ratio = max > 0 ? current / max : 0;
	return ratio > 0.25 ? color.foreground : color.destructive;
}

export function HpBar({
	current,
	max,
	height = 6,
}: {
	current: number;
	max: number;
	height?: number;
}) {
	const ratio = max > 0 ? Math.min(1, Math.max(0, current / max)) : 0;
	// A barra corre até o valor novo. Só a vida baixa tem cor.
	const filled = useDerivedValue(() => withTiming(ratio, { duration: 420 }));
	const fill = useAnimatedStyle(() => ({
		width: `${filled.value * 100}%`,
		backgroundColor: interpolateColor(
			filled.value,
			[0.25, 0.26],
			[color.destructive, color.foreground],
		),
	}));
	return (
		<View style={[styles.track, { height, borderRadius: height / 2 }]}>
			<Animated.View style={[{ height, borderRadius: height / 2 }, fill]} />
		</View>
	);
}

export function Stepper({
	label,
	value,
	onMinus,
	onPlus,
	disabled,
}: {
	label: string;
	value: string;
	onMinus?: () => void;
	onPlus?: () => void;
	disabled?: boolean;
}) {
	return (
		<View style={styles.stepper}>
			<Text numberOfLines={2} style={[text.body, styles.flex]}>
				{label}
			</Text>
			{disabled ? null : (
				<IconButton
					disabled={!onMinus}
					icon="remove"
					label={`Diminuir ${label}`}
					onPress={() => {
						tap();
						onMinus?.();
					}}
				/>
			)}
			<Text accessibilityLabel={`${label}: ${value}`} style={styles.stepValue}>
				{value}
			</Text>
			{disabled ? null : (
				<IconButton
					disabled={!onPlus}
					icon="add"
					label={`Aumentar ${label}`}
					onPress={() => {
						tap();
						onPlus?.();
					}}
				/>
			)}
		</View>
	);
}

export function Empty({
	icon,
	title,
	message,
	action,
	onAction,
	mascot = false,
	inline = false,
}: {
	icon: IconName;
	title: string;
	message: string;
	action?: string;
	onAction?: () => void;
	/** Tela inteira vazia: o Grimório cochila no lugar do ícone. */
	mascot?: boolean;
	/** Logo abaixo do que já está na tela, sem descer até o meio. */
	inline?: boolean;
}) {
	return (
		<View style={[styles.empty, inline && styles.emptyInline]}>
			{mascot ? (
				<Mascot pose="dormir" size={190} />
			) : (
				<View style={styles.emptyIcon}>
					<Icon name={icon} size={26} color={color.foreground} />
				</View>
			)}
			<Text style={[text.heading, styles.center]}>{title}</Text>
			<Text style={[text.small, styles.center]}>{message}</Text>
			{action && onAction ? (
				<Button
					label={action}
					onPress={onAction}
					variant="soft"
					style={styles.emptyAction}
				/>
			) : null}
		</View>
	);
}

export function Loading({ label = "Carregando" }: { label?: string }) {
	return (
		<View style={styles.empty}>
			<ActivityIndicator accessibilityLabel={label} color={color.primary} />
		</View>
	);
}

/** Contorno do conteúdo enquanto ele chega: a tela não pula quando aparece. */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
	const still = useReducedMotion();
	const glow = useSharedValue(0.45);
	useEffect(() => {
		if (!still)
			glow.value = withRepeat(withTiming(1, { duration: 750 }), -1, true);
		return () => cancelAnimation(glow);
	}, [glow, still]);
	const pulse = useAnimatedStyle(() => ({ opacity: glow.value }));
	return <Animated.View style={[styles.skeleton, style, pulse]} />;
}

export function SkeletonRows({ count = 7 }: { count?: number }) {
	return (
		<View
			accessible
			accessibilityLabel="Carregando"
			accessibilityState={{ busy: true }}
			style={styles.skeletonRows}
		>
			{Array.from({ length: count }, (_, row) => `linha-${row}`).map((row) => (
				<View key={row} style={styles.skeletonRow}>
					<Skeleton style={styles.skeletonAvatar} />
					<View style={styles.skeletonText}>
						<Skeleton style={styles.skeletonTitle} />
						<Skeleton style={styles.skeletonLine} />
					</View>
				</View>
			))}
		</View>
	);
}

/** Painel que sobe por cima da tela: título e conteúdo curto. */
export function SheetFrame({
	title,
	action,
	children,
}: {
	title: string;
	action?: ReactNode;
	children: ReactNode;
}) {
	return (
		<View collapsable={false} style={styles.sheet}>
			<View style={styles.sheetTop}>
				<Text
					accessibilityRole="header"
					numberOfLines={2}
					style={[text.heading, styles.flex]}
				>
					{title}
				</Text>
				{action}
			</View>
			{children}
		</View>
	);
}

/** Linha de menu com ícone. */
export function MenuRow({
	icon,
	label,
	detail,
	onPress,
	external = false,
}: {
	icon: IconName;
	label: string;
	detail?: string;
	onPress: () => void;
	external?: boolean;
}) {
	return (
		<Touchable onPress={onPress} style={styles.menuRow}>
			<View style={styles.menuIcon}>
				<Icon name={icon} size={22} color={color.foreground} />
			</View>
			<View style={styles.flex}>
				<Text numberOfLines={1} style={text.body}>
					{label}
				</Text>
				{detail ? (
					<Text numberOfLines={1} style={text.small}>
						{detail}
					</Text>
				) : null}
			</View>
			<Icon
				name={external ? "open-outline" : "chevron-forward"}
				size={17}
				color={color.mutedForeground}
			/>
		</Touchable>
	);
}

// Nunca parte do zero: num aparelho engasgado a entrada pode parar no meio,
// e o conteúdo tem de continuar legível.
const rise = {
	from: { opacity: 0.35, transform: [{ translateY: 14 }] },
	to: { opacity: 1, transform: [{ translateY: 0 }] },
};

/**
 * Entrada suave e em sequência dos blocos de uma tela. Não usa `entering`: se o
 * bloco muda de altura no meio da entrada, ela pode parar e deixá-lo invisível.
 */
export function Appear({
	children,
	order = 0,
	style,
}: {
	children: ReactNode;
	order?: number;
	style?: StyleProp<ViewStyle>;
}) {
	const still = useReducedMotion();
	return (
		<Animated.View
			style={[
				style,
				!still && {
					animationName: rise,
					animationDuration: 320,
					animationDelay: Math.min(order, 8) * 45,
					animationFillMode: "backwards",
					animationTimingFunction: "ease-out",
				},
			]}
		>
			{children}
		</Animated.View>
	);
}

export function Failure({
	error,
	onRetry,
}: {
	error: unknown;
	onRetry: () => void;
}) {
	return (
		<Empty
			icon="cloud-offline-outline"
			title="Não foi possível carregar"
			message={errorMessage(error)}
			action="Tentar de novo"
			onAction={onRetry}
		/>
	);
}

// ── Aviso curto no rodapé ────────────────────────────────────────────

interface Toast {
	message: string;
	tone: "info" | "error";
	action?: { label: string; onPress: () => void };
}
const ToastContext = createContext<(toast: Toast | string) => void>(() => {});

/** No iPhone os painéis ficam acima do app: sem isto, cobririam o aviso. */
function AboveSheets({ children }: { children: ReactNode }) {
	return Platform.OS === "ios" ? (
		<FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
			{children}
		</FullWindowOverlay>
	) : (
		children
	);
}

export function ToastProvider({ children }: { children: ReactNode }) {
	const [toast, setToast] = useState<Toast | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const insets = useSafeAreaInsets();
	const show = useCallback((next: Toast | string) => {
		if (timer.current) clearTimeout(timer.current);
		const value: Toast =
			typeof next === "string" ? { message: next, tone: "info" } : next;
		setToast(value);
		timer.current = setTimeout(
			() => setToast(null),
			value.action || value.tone === "error" ? 6000 : 3500,
		);
	}, []);
	const failed = toast?.tone === "error";
	return (
		<ToastContext.Provider value={show}>
			{children}
			<AboveSheets>
				{toast ? (
					<Animated.View
						// Erro vem do alto: embaixo ficaria atrás do teclado ou sobre o botão.
						entering={(failed ? FadeInUp : FadeInDown)
							.springify()
							.damping(20)
							.stiffness(240)}
						exiting={(failed ? FadeOutUp : FadeOutDown).duration(160)}
						key={toast.message}
						pointerEvents="box-none"
						style={[
							styles.toastArea,
							failed ? { top: insets.top + 8 } : { bottom: insets.bottom + 64 },
						]}
					>
						<View
							accessibilityLiveRegion="polite"
							accessibilityRole="alert"
							style={[
								styles.toast,
								toast.tone === "error" && styles.toastError,
							]}
						>
							<Text style={[text.body, styles.flex]}>{toast.message}</Text>
							{toast.action ? (
								<Touchable
									hitSlop={12}
									onPress={() => {
										toast.action?.onPress();
										setToast(null);
									}}
								>
									<Text style={styles.link}>{toast.action.label}</Text>
								</Touchable>
							) : null}
						</View>
					</Animated.View>
				) : null}
			</AboveSheets>
		</ToastContext.Provider>
	);
}

export function useToast() {
	const show = useContext(ToastContext);
	return useMemo(
		() => ({
			show,
			fail: (error: unknown) =>
				show({ message: errorMessage(error), tone: "error" }),
		}),
		[show],
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	center: { textAlign: "center" },
	link: { color: color.primary, fontFamily: font.semibold, fontSize: 14 },
	button: {
		minHeight: 48,
		paddingHorizontal: 18,
		borderRadius: radius.md,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 8,
	},
	buttonLabel: { fontFamily: font.semibold, fontSize: 15, flexShrink: 1 },
	iconButton: {
		width: touch,
		height: touch,
		borderRadius: radius.md,
		alignItems: "center",
		justifyContent: "center",
	},
	iconButtonFilled: { backgroundColor: color.elevated },
	header: {
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
		paddingHorizontal: gutter,
		paddingBottom: 10,
		minHeight: 56,
	},
	back: { marginLeft: -12 },
	search: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		height: touch,
		paddingHorizontal: 12,
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	searchInput: {
		flex: 1,
		height: touch,
		padding: 0,
		color: color.foreground,
		fontFamily: font.regular,
		fontSize: 16,
	},
	segments: {
		flexDirection: "row",
		padding: 3,
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	segment: {
		flex: 1,
		minHeight: 38,
		paddingHorizontal: 4,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.sm + 1,
	},
	segmentThumb: {
		position: "absolute",
		top: 3,
		bottom: 3,
		left: 3,
		borderRadius: radius.sm + 1,
		backgroundColor: color.muted,
	},
	segmentLabel: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 13,
	},
	segmentLabelOn: { color: color.foreground, fontFamily: font.semibold },
	card: {
		backgroundColor: color.card,
		borderRadius: radius.lg,
		padding: 14,
	},
	sectionAction: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 14,
	},
	section: { gap: 10 },
	sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
	pill: {
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
		paddingHorizontal: 9,
		paddingVertical: 4,
		borderRadius: radius.pill,
		backgroundColor: color.muted,
		flexShrink: 1,
	},
	pillLabel: { fontFamily: font.medium, fontSize: 12, flexShrink: 1 },
	avatar: {
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: color.muted,
		overflow: "hidden",
	},
	track: {
		alignSelf: "stretch",
		backgroundColor: color.muted,
		overflow: "hidden",
	},
	stepper: { flexDirection: "row", alignItems: "center", minHeight: touch },
	stepValue: { ...text.number, minWidth: 44, textAlign: "center" },
	empty: {
		flexGrow: 1,
		minHeight: 220,
		alignItems: "center",
		justifyContent: "center",
		gap: 8,
		padding: 28,
	},
	emptyInline: { flexGrow: 0 },
	emptyIcon: {
		width: 56,
		height: 56,
		marginBottom: 4,
		borderRadius: 18,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: color.elevated,
	},
	emptyAction: { marginTop: 10 },
	sheet: { gap: 14, padding: gutter, paddingTop: 22, paddingBottom: 28 },
	sheetTop: {
		minHeight: 28,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
	},
	menuRow: {
		minHeight: 56,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	menuIcon: { width: 28, alignItems: "center" },
	skeleton: { borderRadius: radius.sm, backgroundColor: color.elevated },
	skeletonRows: { paddingHorizontal: gutter, gap: 20, paddingTop: 10 },
	skeletonRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	skeletonAvatar: { width: 48, height: 48, borderRadius: radius.md },
	skeletonText: { flex: 1, gap: 8 },
	skeletonTitle: { width: "62%", height: 14 },
	skeletonLine: { width: "40%", height: 11 },
	toastArea: { position: "absolute", left: gutter, right: gutter },
	toast: {
		flexDirection: "row",
		alignItems: "center",
		gap: 14,
		paddingHorizontal: 16,
		paddingVertical: 13,
		borderRadius: radius.md,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.muted,
	},
	toastError: { borderColor: color.destructive },
});

/**
 * Puxar para atualizar. A roda só aparece quando a pessoa puxou: se seguisse
 * toda atualização de fundo, a lista desceria sozinha e podia ficar presa.
 */
export function usePull(refetch: () => Promise<unknown>) {
	const [refreshing, setRefreshing] = useState(false);
	return {
		refreshing,
		onRefresh: () => {
			setRefreshing(true);
			void refetch().finally(() => setRefreshing(false));
		},
	};
}
