import type { RouteProp } from "@react-navigation/native";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
	Easing,
	FadeIn,
	LinearTransition,
	useAnimatedStyle,
	useDerivedValue,
	useReducedMotion,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Character } from "@/lib/store/types";
import type { Combatant } from "@/lib/vtt/combat";
import { tryParseDiceFormula } from "@/lib/vtt/dice";
import type { TableRollResult } from "@/lib/vtt/roll-store";
import type { VTTToken } from "@/lib/vtt/types";
import { sheetNumbers, signed } from "../character";
import { useEntity, useItemsById } from "../data";
import { type StackParams, useNav } from "../navigation";
import {
	type Reach,
	type TableScene,
	useCombatActions,
	useFeedActions,
	useTableRole,
} from "../table";
import type { TokenLook } from "../table-map";
import { color, font, gutter, radius, text, touch } from "../theme";
import {
	Avatar,
	Button,
	Empty,
	IconButton,
	Segments,
	SheetFrame,
	Touchable,
	tap,
	useToast,
} from "../ui";
import { Outcome } from "./table-sheets";

/** Mesma curva da câmera do mapa: tudo anda junto quando a vez muda. */
const glide = { duration: 420, easing: Easing.bezier(0.3, 0, 0.1, 1) };
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export interface Turner {
	fighter: Combatant;
	token: VTTToken;
}

// ── Fila ─────────────────────────────────────────────────────────────

const face = 34;
const faceStep = face + 8;

/** Quem joga e quem vem depois. O anel corre até a pessoa da vez. */
export function TurnRail({
	line,
	turnId,
	looks,
	onPick,
}: {
	line: readonly Turner[];
	turnId: string | null;
	looks: ReadonlyMap<string, TokenLook>;
	onPick: (token: VTTToken) => void;
}) {
	const still = useReducedMotion();
	const at = line.findIndex(({ fighter }) => fighter.id === turnId);
	const [size, setSize] = useState({ box: 0, line: 0 });
	const x = useDerivedValue(() =>
		withTiming(Math.max(0, at) * faceStep, still ? { duration: 0 } : glide),
	);
	const ring = useAnimatedStyle(() => ({
		transform: [{ translateX: x.value }],
	}));
	return (
		<ScrollView
			contentContainerStyle={styles.rail}
			// Muda só com a vez: a fila não rola sozinha durante o toque.
			contentOffset={{
				x: Math.max(0, Math.min((at - 2) * faceStep, size.line - size.box)),
				y: 0,
			}}
			horizontal
			onContentSizeChange={(width) =>
				setSize((old) => (old.line === width ? old : { ...old, line: width }))
			}
			onLayout={({ nativeEvent: { layout } }) =>
				setSize((old) =>
					old.box === layout.width ? old : { ...old, box: layout.width },
				)
			}
			showsHorizontalScrollIndicator={false}
			style={styles.railBox}
		>
			{line.map(({ fighter, token }, index) => (
				<Touchable
					key={fighter.id}
					accessibilityLabel={`${token.name}${index === at ? ", na vez" : ""}`}
					hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
					onPress={() => onPick(token)}
					style={[styles.face, at >= 0 && index < at && styles.facePast]}
				>
					<Avatar
						fallback={looks.get(token.id)?.photo ?? undefined}
						name={token.name}
						round
						size={face}
						tint={looks.get(token.id)?.tint}
					/>
				</Touchable>
			))}
			{at >= 0 ? (
				<Animated.View pointerEvents="none" style={[styles.ring, ring]} />
			) : null}
		</ScrollView>
	);
}

// ── Barra de baixo ───────────────────────────────────────────────────

/**
 * Uma barra só, que muda com o momento: fora de combate rola dados, no combate
 * diz quem joga e, na própria vez, vira as ações da pessoa.
 */
export function TableDock({
	scene,
	line,
	fighters,
	called,
	character,
	reach,
	hasMagic,
	hero,
	onLocate,
	onWhole,
	onAdd,
}: {
	scene: TableScene;
	line: readonly Turner[];
	fighters: readonly Combatant[];
	/** A peça da própria pessoa, quando é a vez dela. */
	called: VTTToken | undefined;
	character: Character | undefined;
	reach: Reach | null;
	hasMagic: boolean;
	hero: VTTToken | undefined;
	onLocate: () => void;
	onWhole: () => void;
	/** Só para quem pode pôr uma peça no mapa. */
	onAdd: (() => void) | undefined;
}) {
	const nav = useNav();
	const toast = useToast();
	const insets = useSafeAreaInsets();
	const { isGM, canManage } = useTableRole();
	const combat = useCombatActions(scene, fighters);
	const [busy, setBusy] = useState(false);
	const { round, turnId } = scene.turn;
	const dice = () =>
		nav.navigate("TableDice", {
			sceneId: scene.id,
			characterId: (called ?? hero)?.characterId ?? undefined,
		});

	async function pass() {
		setBusy(true);
		try {
			await (canManage ? combat.next() : combat.pass());
		} catch (error) {
			toast.fail(error);
		} finally {
			setBusy(false);
		}
	}

	const locate = (
		<IconButton
			filled
			icon={hero ? "locate" : "scan-outline"}
			label={hero ? "Ir até o meu personagem" : "Ver o mapa inteiro"}
			onPress={hero ? onLocate : onWhole}
		/>
	);

	let body = (
		<View style={styles.row}>
			{locate}
			<Button
				icon="dice"
				label="Rolar dados"
				onPress={dice}
				style={styles.flex}
			/>
			{onAdd ? (
				<IconButton
					filled
					icon="person-add-outline"
					label="Colocar uma peça no mapa"
					onPress={onAdd}
				/>
			) : (
				<IconButton
					filled
					icon="scan-outline"
					label="Ver o mapa inteiro"
					onPress={onWhole}
				/>
			)}
		</View>
	);

	if (called)
		body = (
			<View style={styles.mine}>
				<View style={styles.row}>
					<Text
						accessibilityLiveRegion="assertive"
						accessibilityRole="header"
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={[styles.heading, styles.flex]}
					>
						{`${firstName(called.name)}, você joga`}
					</Text>
					{locate}
					<IconButton filled icon="dice" label="Rolar dados" onPress={dice} />
				</View>
				{reach ? <Steps reach={reach} scene={scene} /> : null}
				<View style={styles.row}>
					{character ? (
						<Button
							label="Atacar"
							onPress={() =>
								character.system === "ordem"
									? nav.navigate("Sheet", { id: character.id, tab: "combat" })
									: nav.navigate("TableAttack", {
											sceneId: scene.id,
											characterId: character.id,
										})
							}
							style={styles.action}
						/>
					) : null}
					{character && hasMagic ? (
						<Button
							label={character.system === "ordem" ? "Ritual" : "Magia"}
							onPress={() =>
								nav.navigate("Sheet", { id: character.id, tab: "magic" })
							}
							style={styles.action}
							variant="ghost"
						/>
					) : null}
					<Button
						busy={busy}
						label={character ? "Passar" : "Passar a vez"}
						onPress={() => void pass()}
						style={styles.action}
						variant="ghost"
					/>
				</View>
			</View>
		);
	else if (round !== null) {
		const at = line.findIndex(({ fighter }) => fighter.id === turnId);
		const now = line[at]?.token.name;
		const mine = hero
			? line.findIndex(({ token }) => token.id === hero.id)
			: -1;
		const wait =
			mine < 0 || at < 0 ? 0 : (mine - at + line.length) % line.length;
		body = (
			<View style={styles.row}>
				<View style={styles.flex}>
					<Text
						accessibilityLiveRegion="polite"
						adjustsFontSizeToFit
						maxFontSizeMultiplier={1.2}
						minimumFontScale={0.75}
						numberOfLines={1}
						style={styles.heading}
					>
						{now
							? `Vez de ${firstName(now)}`
							: isGM
								? "Escolha a vez"
								: "Vez do mestre"}
					</Text>
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={text.small}
					>
						{wait === 1
							? "Você joga em seguida"
							: wait > 1
								? `Faltam ${wait} para a sua vez`
								: `Rodada ${round}`}
					</Text>
				</View>
				{onAdd && canManage ? (
					<IconButton
						filled
						icon="person-add-outline"
						label="Colocar uma peça no mapa"
						onPress={onAdd}
					/>
				) : (
					locate
				)}
				<IconButton filled icon="dice" label="Rolar dados" onPress={dice} />
				{canManage ? (
					<Button busy={busy} label="Próximo" onPress={() => void pass()} />
				) : null}
			</View>
		);
	}

	return (
		<Animated.View
			layout={LinearTransition.duration(glide.duration).easing(glide.easing)}
			style={[styles.dock, { paddingBottom: insets.bottom + 10 }]}
		>
			<Animated.View
				key={called ? "minha" : round === null ? "livre" : "espera"}
				entering={FadeIn.delay(140).duration(220)}
			>
				{body}
			</Animated.View>
		</Animated.View>
	);
}

/** Cada traço é uma casa. Apagam conforme a peça anda. */
function Steps({ reach, scene }: { reach: Reach; scene: TableScene }) {
	const per = scene.gridScaleDistance || 1;
	const total = Math.max(1, Math.round(reach.total / per));
	const left = Math.floor(reach.left / per + 0.001);
	const unit = { m: "m", ft: "pés", sq: "casas" }[scene.gridScaleUnit];
	const say = (value: number) => String(value).replace(".", ",");
	const label =
		reach.left > 0
			? `${say(reach.left)} de ${say(reach.total)} ${unit} para andar`
			: "Movimento gasto";
	return (
		<View accessibilityLabel={label} accessible style={styles.steps}>
			<View style={styles.track}>
				{total <= 16 ? (
					Array.from({ length: total }, (_, index) => index).map((index) => (
						<View
							key={index}
							style={[styles.step, index >= left && styles.stepOff]}
						/>
					))
				) : (
					<View style={[styles.step, styles.stepOff]}>
						<View
							style={[
								styles.stepFill,
								{
									width: `${Math.min(100, (reach.left / reach.total) * 100)}%`,
								},
							]}
						/>
					</View>
				)}
			</View>
			<Text maxFontSizeMultiplier={1.2} style={text.small}>
				{label}
			</Text>
		</View>
	);
}

// ── Atacar ───────────────────────────────────────────────────────────

type Mode = "kl1" | "normal" | "kh1";
const modes: { value: Mode; label: string }[] = [
	{ value: "kl1", label: "Desvantagem" },
	{ value: "normal", label: "Normal" },
	{ value: "kh1", label: "Vantagem" },
];
const plus = (value: number) =>
	value === 0 ? "" : value > 0 ? `+${value}` : String(value);
/** Crítico dobra os dados, não o bônus. */
const doubled = (formula: string) =>
	formula.replace(
		/(\d*)d(\d+)/gi,
		(_, count: string, faces: string) => `${Number(count || 1) * 2}d${faces}`,
	);

/** Os ataques da ficha, rolados no servidor: a mesa inteira vê o resultado. */
export function TableAttackScreen({
	route,
}: {
	route: RouteProp<StackParams, "TableAttack">;
}) {
	const { sceneId, characterId } = route.params;
	const nav = useNav();
	const toast = useToast();
	const { entity: character } = useEntity("character", characterId);
	const items = useItemsById();
	const feed = useFeedActions(sceneId);
	const [mode, setMode] = useState<Mode>("normal");
	const [busy, setBusy] = useState<string | null>(null);
	const [last, setLast] = useState<{
		result: TableRollResult;
		name: string;
		/** Só depois do ataque: o dano que ele causa. */
		damage: string | null;
	} | null>(null);
	const attacks = useMemo(
		() => (character ? sheetNumbers(character, items).attacks : []),
		[character, items],
	);

	async function roll(
		id: string,
		name: string,
		formula: string,
		label: string,
		damage: string | null,
	) {
		setBusy(id);
		try {
			const result = await feed.roll({ formula, label, characterId });
			tap();
			const natural = result.details.rolls;
			const best = mode === "kl1" ? Math.min(...natural) : Math.max(...natural);
			setLast({
				result,
				name,
				damage: damage && best === 20 ? doubled(damage) : damage,
			});
		} catch (error) {
			toast.fail(error);
		} finally {
			setBusy(null);
		}
	}

	if (attacks.length === 0)
		return (
			<SheetFrame title="Atacar">
				<Empty
					action="Abrir a Mochila"
					icon="flash-outline"
					inline
					message="Equipe uma arma na Mochila e ela aparece aqui, já calculada."
					onAction={() => nav.replace("Sheet", { id: characterId, tab: "bag" })}
					title="Nenhuma arma equipada"
				/>
			</SheetFrame>
		);

	return (
		<SheetFrame title={last ? last.name : "Atacar"}>
			{last ? (
				<>
					<Outcome key={last.result.rollId} result={last.result} />
					{last.damage && tryParseDiceFormula(last.damage) ? (
						<Button
							busy={busy === "dano"}
							label={`Rolar dano ${last.damage}`}
							onPress={() =>
								void roll(
									"dano",
									last.name,
									last.damage ?? "",
									`Dano: ${last.name}`,
									null,
								)
							}
						/>
					) : null}
					<View style={styles.row}>
						<Button
							label="Outro ataque"
							onPress={() => setLast(null)}
							style={styles.flex}
							variant="ghost"
						/>
						<Button
							label="Pronto"
							onPress={() => nav.goBack()}
							style={styles.flex}
							variant="ghost"
						/>
					</View>
				</>
			) : (
				<>
					<View>
						{attacks.map((attack) => (
							<Touchable
								key={attack.itemId}
								accessibilityLabel={`${attack.name}, ${signed(attack.attackBonus)} para acertar, dano ${attack.formula}. Atacar`}
								disabled={busy !== null}
								haptic
								onPress={() =>
									void roll(
										attack.itemId,
										attack.name,
										mode === "normal"
											? `1d20${plus(attack.attackBonus)}`
											: `2d20${mode}${plus(attack.attackBonus)}`,
										attack.name,
										attack.formula,
									)
								}
								style={styles.attack}
							>
								<View style={styles.flex}>
									<Text numberOfLines={2} style={text.strong}>
										{attack.name}
									</Text>
									<Text numberOfLines={1} style={text.small}>
										{`Dano ${attack.formula}`}
									</Text>
								</View>
								<Text style={styles.bonus}>{signed(attack.attackBonus)}</Text>
							</Touchable>
						))}
					</View>
					<Segments onChange={setMode} options={modes} value={mode} />
				</>
			)}
		</SheetFrame>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	row: { flexDirection: "row", alignItems: "center", gap: 8 },
	railBox: {
		flexGrow: 0,
		flexShrink: 1,
		borderRadius: radius.pill,
		backgroundColor: color.background,
	},
	rail: { gap: 8, padding: 5 },
	face: {
		width: face,
		height: face,
		overflow: "hidden",
		borderRadius: face / 2,
	},
	facePast: { opacity: 0.4 },
	ring: {
		position: "absolute",
		left: 2,
		top: 2,
		width: face + 6,
		height: face + 6,
		borderRadius: face,
		borderWidth: 2,
		borderColor: color.foreground,
	},
	dock: {
		overflow: "hidden",
		paddingTop: 12,
		paddingHorizontal: gutter,
		backgroundColor: color.background,
	},
	mine: { gap: 12 },
	heading: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 20,
		lineHeight: 26,
		letterSpacing: -0.4,
	},
	action: { flex: 1, minHeight: 52, paddingHorizontal: 8 },
	steps: { gap: 6 },
	track: { flexDirection: "row", gap: 3 },
	step: { flex: 1, height: 8, backgroundColor: color.primary },
	stepOff: { backgroundColor: color.muted },
	stepFill: { height: 8, backgroundColor: color.primary },
	attack: {
		minHeight: 64,
		flexDirection: "row",
		alignItems: "center",
		gap: 14,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	bonus: { ...text.number, minWidth: touch, fontSize: 24, textAlign: "right" },
});
