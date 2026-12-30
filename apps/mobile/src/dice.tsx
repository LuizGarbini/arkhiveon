import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useRef,
	useState,
} from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
	Easing,
	FadeInDown,
	FadeOutDown,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withSequence,
	withSpring,
	withTiming,
	ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Polygon } from "react-native-svg";
import { signed } from "./character";
import { color, font, gutter, radius, text, touch } from "./theme";
import { bump, IconButton, Touchable, tap } from "./ui";

type Mode = "normal" | "advantage" | "disadvantage";
interface RollRequest {
	label: string;
	modifier: number;
	/** Fórmula de dano ("1d8+4"): abre o botão de dano depois do ataque. */
	damage?: string;
	/** Sistema sem ataque em d20: rola só o dano. */
	damageOnly?: boolean;
	/** Ordem Paranormal: rola tantos d20 e fica com o maior; com zero, o menor de dois. */
	pool?: number;
	/** Dano do crítico já pronto; sem ele, os dados dobram. */
	critDamage?: string;
	/** Menor valor no d20 que é crítico. */
	critFrom?: number;
}
interface Result extends RollRequest {
	/** Muda a cada rolagem e reinicia a animação. */
	id: number;
	kind: "check" | "damage";
	mode: Mode;
	dice: number[];
	kept: number;
	total: number;
}

const die = (sides: number) => 1 + Math.floor(Math.random() * sides);

function check(request: RollRequest, mode: Mode, id: number): Result {
	const extra = mode === "advantage" ? 1 : mode === "disadvantage" ? -1 : 0;
	const pool = request.pool === undefined ? 1 + extra : request.pool + extra;
	const dice = Array.from(
		// Sem dados sobrando, rola dois (ou mais) e fica com o pior.
		{ length: pool > 0 ? pool : 2 - pool },
		() => die(20),
	);
	const kept = pool > 0 ? Math.max(...dice) : Math.min(...dice);
	return {
		...request,
		id,
		kind: "check",
		mode,
		dice,
		kept,
		total: kept + request.modifier,
	};
}

/** Soma "2d6 + 1d4 + 3"; crítico dobra os dados, não o bônus. */
function damageRoll(request: RollRequest, critical: boolean, id: number) {
	const dice: number[] = [];
	let modifier = 0;
	const ready = critical ? request.critDamage : undefined;
	for (const [, sign, count, sides, flat] of (ready ?? request.damage ?? "")
		.replace(/−/g, "-")
		.matchAll(/([+-]?)\s*(?:(\d*)d(\d+)|(\d+))/gi)) {
		const factor = sign === "-" ? -1 : 1;
		if (!sides) {
			modifier += factor * Number(flat);
			continue;
		}
		const times = Math.min(
			60,
			Number(count || 1) * (critical && !ready ? 2 : 1),
		);
		for (let i = 0; i < times; i++) dice.push(factor * die(Number(sides)));
	}
	const sum = dice.reduce((total, value) => total + value, 0);
	return {
		...request,
		modifier,
		id,
		kind: "damage" as const,
		mode: "normal" as const,
		dice,
		kept: sum,
		total: Math.max(0, sum + modifier),
	};
}

const DiceContext = createContext<(request: RollRequest) => void>(() => {});
/** Rolagem no próprio aparelho: não vai para a mesa. */
export const useDice = () => useContext(DiceContext);

const CloseDiceContext = createContext<() => void>(() => {});
/** Fecha o resultado: ao trocar de tela ele cobriria a barra de abas. */
export const useCloseDice = () => useContext(CloseDiceContext);

export function DiceProvider({ children }: { children: ReactNode }) {
	const [result, setResult] = useState<Result | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const count = useRef(0);

	const show = useCallback((next: Result) => {
		if (timer.current) clearTimeout(timer.current);
		setResult(next);
		timer.current = setTimeout(() => setResult(null), 7000);
		const natural = next.kind === "check" && [1, 20].includes(next.kept);
		setTimeout(() => (natural ? bump() : tap()), 420);
	}, []);
	const nextId = () => {
		count.current += 1;
		return count.current;
	};
	const roll = useCallback(
		(request: RollRequest) => {
			tap();
			count.current += 1;
			show(
				request.damageOnly
					? damageRoll(request, false, count.current)
					: check(request, "normal", count.current),
			);
		},
		[show],
	);
	const close = useCallback(() => {
		if (timer.current) clearTimeout(timer.current);
		setResult(null);
	}, []);

	return (
		<DiceContext.Provider value={roll}>
			<CloseDiceContext.Provider value={close}>
				{children}
			</CloseDiceContext.Provider>
			{result ? (
				<ResultCard
					onClose={close}
					onDamage={(critical) => show(damageRoll(result, critical, nextId()))}
					onMode={(mode) => show(check(result, mode, nextId()))}
					result={result}
				/>
			) : null}
		</DiceContext.Provider>
	);
}

const modes: { value: Mode; label: string; pool: string }[] = [
	{ value: "disadvantage", label: "Desvantagem", pool: "−1 dado" },
	{ value: "normal", label: "Normal", pool: "Normal" },
	{ value: "advantage", label: "Vantagem", pool: "+1 dado" },
];

function ResultCard({
	result,
	onClose,
	onMode,
	onDamage,
}: {
	result: Result;
	onClose: () => void;
	onMode: (mode: Mode) => void;
	onDamage: (critical: boolean) => void;
}) {
	const insets = useSafeAreaInsets();
	const attack = result.kind === "check";
	const critical = attack && result.kept >= (result.critFrom ?? 20);
	const fumble = attack && result.kept === 1;
	const tint = critical
		? color.success
		: fumble
			? color.destructive
			: color.primary;
	const keptAt = result.dice.indexOf(result.kept);
	const dice = attack
		? result.dice
				.map((value, index) => (index === keptAt ? `${value}` : `(${value})`))
				.join(" ")
		: result.dice.join(" + ").replace(/\+ -/g, "− ") || "0";
	return (
		<Animated.View
			entering={FadeInDown.springify().damping(18).stiffness(220)}
			exiting={FadeOutDown.duration(160)}
			pointerEvents="box-none"
			style={[styles.area, { bottom: insets.bottom + 12 }]}
		>
			<View accessibilityLiveRegion="polite" style={styles.card}>
				<View style={styles.main}>
					<Die key={result.id} tint={tint} value={result.total} />
					<View
						accessible
						accessibilityLabel={`${result.label}: ${result.total}${critical ? ", crítico" : fumble ? ", 1 natural" : ""}`}
						style={styles.text}
					>
						<Text numberOfLines={1} style={text.heading}>
							{result.label}
						</Text>
						<Text numberOfLines={1} style={[text.small, { color: tint }]}>
							{critical
								? result.kept === 20
									? "20 natural!"
									: `Crítico com ${result.kept}!`
								: fumble
									? "1 natural"
									: `${dice}  ${result.modifier ? signed(result.modifier) : ""}`}
						</Text>
					</View>
					<IconButton icon="close" label="Fechar rolagem" onPress={onClose} />
				</View>
				{attack ? (
					<View style={styles.modes}>
						{modes.map((mode) => {
							const on = mode.value === result.mode;
							return (
								<Pressable
									key={mode.value}
									accessibilityLabel={`Rolar ${mode.label.toLowerCase()}`}
									accessibilityRole="button"
									accessibilityState={{ selected: on }}
									onPress={() => onMode(mode.value)}
									style={[styles.mode, on && styles.modeOn]}
								>
									<Text
										maxFontSizeMultiplier={1.1}
										numberOfLines={1}
										style={[styles.modeLabel, on && styles.modeLabelOn]}
									>
										{result.pool === undefined ? mode.label : mode.pool}
									</Text>
								</Pressable>
							);
						})}
					</View>
				) : null}
				{result.damage ? (
					<Touchable
						haptic
						onPress={() => onDamage(critical)}
						style={styles.damage}
					>
						<Text style={styles.damageLabel}>
							{attack
								? `Rolar dano${critical ? " crítico" : ""} · ${(critical && result.critDamage) || result.damage}`
								: "Rolar dano de novo"}
						</Text>
					</Touchable>
				) : null}
			</View>
		</Animated.View>
	);
}

/** O d20 gira, assenta e só então mostra o total. */
export function Die({ value, tint }: { value: number; tint: string }) {
	const still = useReducedMotion();
	const spin = useSharedValue(still ? 1 : 0);
	const scale = useSharedValue(1);
	const [started] = useState(() => {
		if (still) return true;
		spin.value = withTiming(1, {
			duration: 620,
			easing: Easing.out(Easing.cubic),
		});
		scale.value = withSequence(
			withTiming(0.78, { duration: 160 }),
			withSpring(1, { damping: 9, stiffness: 190 }),
		);
		return true;
	});
	const turning = useAnimatedStyle(() => ({
		transform: [{ rotate: `${spin.value * 720}deg` }, { scale: scale.value }],
	}));
	return (
		<View accessible={false} style={styles.die}>
			<Animated.View style={[StyleSheet.absoluteFill, turning]}>
				<Svg height="100%" viewBox="0 0 64 64" width="100%">
					<Polygon
						fill={tint}
						fillOpacity={0.16}
						points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5"
						stroke={tint}
						strokeLinejoin="round"
						strokeWidth={2.5}
					/>
					<Path
						d="M32 3 L14 41 L50 41 Z M14 41 L7 17.5 M50 41 L57 17.5 M14 41 L32 61 L50 41 M7 46.5 L14 41 M57 46.5 L50 41"
						fill="none"
						stroke={tint}
						strokeLinejoin="round"
						strokeOpacity={0.38}
						strokeWidth={1.4}
					/>
				</Svg>
			</Animated.View>
			{started ? (
				<Animated.Text
					allowFontScaling={false}
					entering={still ? undefined : ZoomIn.delay(330).springify()}
					style={[styles.total, value > 99 && styles.totalLong]}
				>
					{value}
				</Animated.Text>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	area: { position: "absolute", left: gutter, right: gutter },
	card: {
		gap: 12,
		padding: 12,
		borderRadius: radius.lg + 4,
		borderWidth: 1,
		borderColor: color.border,
		backgroundColor: color.elevated,
		shadowColor: "#000",
		shadowOpacity: 0.45,
		shadowRadius: 24,
		shadowOffset: { width: 0, height: 10 },
		elevation: 12,
	},
	main: { flexDirection: "row", alignItems: "center", gap: 12 },
	text: { flex: 1, minWidth: 0, gap: 2 },
	die: {
		width: 68,
		height: 68,
		alignItems: "center",
		justifyContent: "center",
	},
	total: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 27,
		fontVariant: ["tabular-nums"],
		textShadowColor: color.elevated,
		textShadowRadius: 8,
	},
	totalLong: { fontSize: 21 },
	modes: {
		flexDirection: "row",
		padding: 3,
		borderRadius: radius.md,
		backgroundColor: color.card,
	},
	mode: {
		flex: 1,
		minHeight: touch,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.sm + 1,
	},
	modeOn: { backgroundColor: color.primaryMuted },
	modeLabel: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 13,
	},
	modeLabelOn: { color: color.primary, fontFamily: font.semibold },
	damage: {
		minHeight: 46,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.primaryStrong,
	},
	damageLabel: {
		color: color.onPrimary,
		fontFamily: font.semibold,
		fontSize: 15,
	},
});
