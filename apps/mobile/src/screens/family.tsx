import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
	FadeIn,
	LinearTransition,
	useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Character } from "@/lib/store/types";
import { useCampaign } from "../campaign";
import { classLine } from "../character";
import { useCanEdit, useEntities } from "../data";
import { type Relative, relativesOf } from "../family";
import { type StackParams, useNav } from "../navigation";
import { CharacterAvatar } from "../portraits";
import { color, font, gutter, radius, text } from "../theme";
import { ink, toneOf } from "../tones";
import {
	Button,
	Empty,
	Failure,
	IconButton,
	ScreenHeader,
	Section,
	SkeletonRows,
	Touchable,
	tap,
} from "../ui";
import { relationNames } from "./quick";

/**
 * A árvore vista de uma pessoa por vez: pais acima, irmãos e par ao lado, filhos
 * abaixo. Tocar em alguém leva essa pessoa para o centro.
 */
export function FamilyScreen({
	route,
}: {
	route: RouteProp<StackParams, "Family">;
}) {
	const nav = useNav();
	const insets = useSafeAreaInsets();
	const { active, isStaff } = useCampaign();
	const query = useEntities("character");
	const everyone = query.items;
	const [chosen, setChosen] = useState(route.params?.characterId);
	const linked = useMemo(
		() =>
			everyone
				.map((person) => ({
					person,
					ties: relativesOf(person, everyone, isStaff).length,
				}))
				.filter(({ ties }) => ties > 0)
				.sort((a, b) => b.ties - a.ties)
				.map(({ person }) => person),
		[everyone, isStaff],
	);
	const focus =
		everyone.find((person) => person.id === chosen) ?? linked[0] ?? null;
	const canEdit = useCanEdit("character", focus ?? undefined);

	return (
		<View style={styles.screen}>
			<ScreenHeader
				onBack={() => nav.goBack()}
				subtitle={active?.name}
				title="Árvore genealógica"
			>
				{focus && canEdit ? (
					<IconButton
						icon="person-add-outline"
						label={`Ligar um parente a ${focus.characterName}`}
						onPress={() => nav.navigate("Relation", { characterId: focus.id })}
						tint={color.primary}
					/>
				) : null}
			</ScreenHeader>
			{query.isPending ? (
				<SkeletonRows count={4} />
			) : query.isError && everyone.length === 0 ? (
				<Failure error={query.error} onRetry={() => void query.refetch()} />
			) : focus ? (
				<ScrollView
					contentContainerStyle={[
						styles.content,
						{ paddingBottom: insets.bottom + 24 },
					]}
				>
					<Tree
						focus={focus}
						onFocus={(id) => {
							tap();
							setChosen(id);
						}}
						relatives={relativesOf(focus, everyone, isStaff)}
					/>
					{linked.length > 1 ? (
						<Section title="Quem tem laços">
							<ScrollView
								contentContainerStyle={styles.strip}
								horizontal
								showsHorizontalScrollIndicator={false}
								style={styles.bleed}
							>
								{linked.map((person) => (
									<Touchable
										key={person.id}
										accessibilityLabel={`Ver a família de ${person.characterName}`}
										accessibilityState={{ selected: person.id === focus.id }}
										onPress={() => setChosen(person.id)}
										style={styles.stripPerson}
									>
										<View
											style={[
												styles.ring,
												person.id === focus.id && styles.ringOn,
											]}
										>
											<CharacterAvatar character={person} size={48} />
										</View>
										<Text numberOfLines={1} style={text.label}>
											{person.characterName}
										</Text>
									</Touchable>
								))}
							</ScrollView>
						</Section>
					) : null}
				</ScrollView>
			) : (
				<Empty
					icon="RpgLineage"
					mascot
					title="Nenhuma família ainda"
					message="Abra uma ficha, vá em História e toque em Família para ligar os parentes."
					action="Ver as fichas"
					onAction={() => nav.navigate("Tabs", { screen: "Personagens" })}
				/>
			)}
		</View>
	);
}

function Tree({
	focus,
	relatives,
	onFocus,
}: {
	focus: Character;
	relatives: Relative[];
	onFocus: (id: string) => void;
}) {
	const nav = useNav();
	const still = useReducedMotion();
	const at = (branch: Relative["branch"]) =>
		relatives.filter((relative) => relative.branch === branch);
	const above = at("above");
	const beside = at("beside");
	const below = at("below");
	const other = at("other");
	const notes = relatives.filter((relative) => relative.note);
	return (
		<Animated.View
			key={focus.id}
			entering={still ? undefined : FadeIn.duration(220)}
			layout={still ? undefined : LinearTransition}
			style={styles.tree}
		>
			{above.length > 0 ? (
				<>
					<Row edge="bottom" onFocus={onFocus} relatives={above} />
					<View style={styles.trunk} />
				</>
			) : null}
			<View style={styles.center}>
				<LinearGradient
					colors={[ink(toneOf(focus), 0.28), ink(toneOf(focus), 0.02)]}
					style={StyleSheet.absoluteFill}
				/>
				<View style={[styles.focusRing, { borderColor: ink(toneOf(focus)) }]}>
					<CharacterAvatar character={focus} size={92} />
				</View>
				<Text numberOfLines={2} style={styles.focusName}>
					{focus.characterName || "Sem nome"}
				</Text>
				<Text
					numberOfLines={1}
					style={[text.small, { color: ink(toneOf(focus)) }]}
				>
					{classLine(focus)}
				</Text>
				<Button
					icon="RpgHero"
					label="Abrir ficha"
					onPress={() => nav.push("Sheet", { id: focus.id })}
					style={styles.open}
					variant="soft"
				/>
			</View>
			{below.length > 0 ? (
				<>
					<View style={styles.trunk} />
					<Row edge="top" onFocus={onFocus} relatives={below} />
				</>
			) : null}
			{relatives.length === 0 ? (
				<Text style={[text.small, styles.centered, styles.alone]}>
					Ninguém ligado a esta ficha ainda.
				</Text>
			) : null}
			{beside.length > 0 ? (
				<View style={styles.group}>
					<Text style={text.label}>Irmãos e par</Text>
					<Row onFocus={onFocus} relatives={beside} />
				</View>
			) : null}
			{other.length > 0 ? (
				<View style={styles.group}>
					<Text style={text.label}>Outros parentes</Text>
					<Row onFocus={onFocus} relatives={other} />
				</View>
			) : null}
			{notes.map(({ person, note }) => (
				<Text key={person.id} style={[text.small, styles.note]}>
					<Text style={styles.noteName}>{person.characterName}: </Text>
					{note}
				</Text>
			))}
		</Animated.View>
	);
}

/** Uma geração. `edge` é o lado em que os galhos se juntam ao tronco. */
function Row({
	relatives,
	edge,
	onFocus,
}: {
	relatives: Relative[];
	edge?: "top" | "bottom";
	onFocus: (id: string) => void;
}) {
	const last = relatives.length - 1;
	const people = relatives.map(({ person, kind, secret }, index) => {
		const branch = edge ? (
			<View style={styles.branch}>
				<View
					style={[
						styles.bar,
						edge === "top" ? styles.barTop : styles.barBottom,
						index === 0 && styles.barFirst,
						index === last && styles.barLast,
					]}
				/>
				<View style={styles.twig} />
			</View>
		) : null;
		return (
			<View
				key={person.id}
				style={relatives.length > 4 ? styles.fixedCell : styles.cell}
			>
				{edge === "top" ? branch : null}
				<Touchable
					accessibilityHint="Mostra a família desta pessoa"
					accessibilityLabel={`${person.characterName}, ${relationNames[kind]}${secret ? ", laço secreto" : ""}`}
					onPress={() => onFocus(person.id)}
					style={styles.person}
				>
					<CharacterAvatar character={person} size={56} />
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={[text.strong, styles.name]}
					>
						{person.characterName || "Sem nome"}
					</Text>
					<View style={styles.kind}>
						{secret ? (
							<Ionicons
								color={color.warning}
								name="eye-off-outline"
								size={12}
							/>
						) : null}
						<Text
							maxFontSizeMultiplier={1.1}
							numberOfLines={1}
							style={[text.label, secret && styles.secret]}
						>
							{relationNames[kind]}
						</Text>
					</View>
				</Touchable>
				{edge === "bottom" ? branch : null}
			</View>
		);
	});
	if (relatives.length <= 4) return <View style={styles.row}>{people}</View>;
	return (
		<ScrollView
			contentContainerStyle={styles.strip}
			horizontal
			showsHorizontalScrollIndicator={false}
			style={[styles.bleed, styles.wide]}
		>
			{people}
		</ScrollView>
	);
}

const line = "hsla(256, 60%, 72%, 0.45)";
const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 26, paddingHorizontal: gutter, paddingTop: 8 },
	bleed: { marginHorizontal: -gutter },
	wide: { alignSelf: "stretch" },
	strip: { paddingHorizontal: gutter },
	stripPerson: { width: 74, alignItems: "center", gap: 5 },
	ring: {
		padding: 3,
		borderRadius: 20,
		borderWidth: 2,
		borderColor: "transparent",
	},
	ringOn: { borderColor: color.primary },
	tree: { alignItems: "center" },
	row: { flexDirection: "row", alignSelf: "stretch" },
	cell: { flex: 1, minWidth: 0 },
	fixedCell: { width: 96 },
	person: { alignItems: "center", gap: 3, paddingVertical: 6 },
	name: { maxWidth: "94%", fontSize: 14 },
	kind: { flexDirection: "row", alignItems: "center", gap: 3 },
	secret: { color: color.warning },
	branch: { height: 16, alignItems: "center" },
	twig: { width: 2, height: 16, backgroundColor: line },
	bar: { position: "absolute", left: 0, right: 0, height: 2 },
	barTop: { top: 0, backgroundColor: line },
	barBottom: { bottom: 0, backgroundColor: line },
	barFirst: { left: "50%" },
	barLast: { right: "50%" },
	trunk: { width: 2, height: 18, backgroundColor: line },
	center: {
		width: "100%",
		maxWidth: 300,
		alignItems: "center",
		gap: 4,
		padding: 16,
		overflow: "hidden",
		borderRadius: radius.lg,
		borderWidth: 1,
		borderColor: line,
		backgroundColor: color.card,
	},
	focusRing: {
		padding: 4,
		marginBottom: 4,
		borderRadius: 34,
		borderWidth: 2,
	},
	focusName: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 20,
		lineHeight: 27,
		textAlign: "center",
	},
	centered: { textAlign: "center" },
	open: { marginTop: 8 },
	alone: { marginTop: 14 },
	group: { alignSelf: "stretch", gap: 4, marginTop: 20 },
	note: { alignSelf: "stretch", marginTop: 10 },
	noteName: { color: color.foreground },
});
