import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import {
	type ComponentProps,
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	ActivityIndicator,
	Pressable,
	type StyleProp,
	StyleSheet,
	Text,
	TextInput,
	View,
	type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "./backend";
import type { IconName } from "./entities";
import { color, font, gutter, radius, text, touch } from "./theme";

export const tap = () => void Haptics.selectionAsync().catch(() => {});

/** Ampliação de texto do sistema sem estourar linhas de altura contada. */
const compactScale = 1.25;

export function Touchable({
	onPress,
	style,
	children,
	haptic = false,
	...props
}: Omit<ComponentProps<typeof Pressable>, "style" | "children" | "onPress"> & {
	onPress?: () => void;
	style?: StyleProp<ViewStyle>;
	children: ReactNode;
	haptic?: boolean;
}) {
	return (
		<Pressable
			accessibilityRole="button"
			{...props}
			onPress={() => {
				if (haptic) tap();
				onPress?.();
			}}
			style={({ pressed }) => [
				style,
				pressed && styles.pressed,
				props.disabled && styles.disabled,
			]}
		>
			{children}
		</Pressable>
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
	variant?: "primary" | "soft" | "ghost" | "danger";
	busy?: boolean;
	disabled?: boolean;
	style?: StyleProp<ViewStyle>;
}) {
	const tint = {
		primary: color.onPrimary,
		soft: color.primary,
		ghost: color.foreground,
		danger: color.destructive,
	}[variant];
	const background = {
		primary: color.primaryStrong,
		soft: color.primaryMuted,
		ghost: color.elevated,
		danger: color.destructiveMuted,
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
				<Ionicons name={icon} size={18} color={tint} />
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
			<Ionicons name={icon} size={22} color={tint} />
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
}: {
	value: string;
	onChange: (value: string) => void;
	placeholder: string;
}) {
	return (
		<View style={styles.search}>
			<Ionicons name="search" size={17} color={color.mutedForeground} />
			<TextInput
				accessibilityLabel={placeholder}
				autoCorrect={false}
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
	return (
		<View accessibilityRole="tablist" style={styles.segments}>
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
						style={[styles.segment, selected && styles.segmentOn]}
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
	children,
}: {
	title: string;
	action?: string;
	onAction?: () => void;
	children: ReactNode;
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
						<Text style={styles.link}>{action}</Text>
					</Touchable>
				) : null}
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
			{icon ? <Ionicons name={icon} size={12} color={tint} /> : null}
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
	tint = color.primary,
}: {
	uri?: string;
	name: string;
	size?: number;
	icon?: IconName;
	tint?: string;
}) {
	const frame = { width: size, height: size, borderRadius: size * 0.28 };
	if (uri && /^https?:\/\//.test(uri))
		return (
			<Image
				accessible={false}
				contentFit="cover"
				contentPosition="top"
				source={{ uri }}
				style={[frame, styles.avatar]}
				transition={150}
			/>
		);
	const initials = name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((word) => word[0]?.toUpperCase())
		.join("");
	return (
		<View accessible={false} style={[frame, styles.avatar]}>
			{icon ? (
				<Ionicons name={icon} size={size * 0.44} color={tint} />
			) : (
				<Text
					allowFontScaling={false}
					style={{ color: tint, fontFamily: font.bold, fontSize: size * 0.34 }}
				>
					{initials || "?"}
				</Text>
			)}
		</View>
	);
}

export function hpTint(current: number, max: number): string {
	const ratio = max > 0 ? current / max : 0;
	return ratio > 0.5
		? color.success
		: ratio > 0.25
			? color.warning
			: color.destructive;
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
	return (
		<View style={[styles.track, { height, borderRadius: height / 2 }]}>
			<View
				style={{
					width: `${ratio * 100}%`,
					height,
					borderRadius: height / 2,
					backgroundColor: hpTint(current, max),
				}}
			/>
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
}: {
	icon: IconName;
	title: string;
	message: string;
	action?: string;
	onAction?: () => void;
}) {
	return (
		<View style={styles.empty}>
			<View style={styles.emptyIcon}>
				<Ionicons name={icon} size={26} color={color.primary} />
			</View>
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
			value.action || value.tone === "error" ? 6000 : 2800,
		);
	}, []);
	return (
		<ToastContext.Provider value={show}>
			{children}
			{toast ? (
				<View
					pointerEvents="box-none"
					style={[styles.toastArea, { bottom: insets.bottom + 64 }]}
				>
					<View
						accessibilityLiveRegion="polite"
						accessibilityRole="alert"
						style={[styles.toast, toast.tone === "error" && styles.toastError]}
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
				</View>
			) : null}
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
	pressed: { opacity: 0.72, transform: [{ scale: 0.985 }] },
	disabled: { opacity: 0.4 },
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
	segmentOn: { backgroundColor: color.primaryMuted },
	segmentLabel: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 13,
	},
	segmentLabelOn: { color: color.primary, fontFamily: font.semibold },
	card: {
		backgroundColor: color.card,
		borderColor: color.border,
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		padding: 14,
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
	emptyIcon: {
		width: 56,
		height: 56,
		marginBottom: 4,
		borderRadius: 18,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: color.primaryMuted,
	},
	emptyAction: { marginTop: 10 },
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
