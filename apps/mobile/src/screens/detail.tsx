import type { RouteProp } from "@react-navigation/native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import {
	Alert,
	StyleSheet,
	Text,
	useWindowDimensions,
	View,
} from "react-native";
import Animated, {
	Extrapolation,
	interpolate,
	useAnimatedScrollHandler,
	useAnimatedStyle,
	useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCampaign } from "../campaign";
import { useCanDelete, useCanEdit, useEntity, useSaveEntity } from "../data";
import { entityTitle, kinds, read } from "../entities";
import { type StackParams, useNav } from "../navigation";
import { color, font, gutter, radius, text, titleSize } from "../theme";
import {
	Avatar,
	Empty,
	Failure,
	IconButton,
	Loading,
	Pill,
	ScreenHeader,
	Touchable,
	useToast,
} from "../ui";
import {
	attitudeTints,
	bannerTint,
	dangerTints,
	fade,
	itemArt,
	kindArt,
	locationArt,
	rarityTint,
} from "../world-art";
import { LongText } from "./sheet";
import { Banner, categoryLabel, dangerLabel, ownImage } from "./world-cards";

const heroHeight = 268;

/** Cor que diz algo: hostil é vermelho, lendário é dourado. */
function meaning(key: string, entity: object, fallback: string) {
	if (key === "rarity") return rarityTint(entity);
	const tints = { disposition: attitudeTints, dangerLevel: dangerTints }[key];
	return tints?.[read(entity, key)] ?? fallback;
}

export function DetailScreen({
	route,
}: {
	route: RouteProp<StackParams, "Detail">;
}) {
	const { kind, id } = route.params;
	const spec = kinds[kind];
	const nav = useNav();
	const toast = useToast();
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
	const { isStaff, isWorldStaff } = useCampaign();
	const query = useEntity(kind, id);
	const { remove } = useSaveEntity();
	const height = insets.top + heroHeight;
	const y = useSharedValue(0);
	const onScroll = useAnimatedScrollHandler((event) => {
		y.value = event.contentOffset.y;
	});
	const parallax = useAnimatedStyle(() => ({
		transform: [
			{
				translateY: interpolate(
					y.value,
					[-200, 0, height],
					[-100, 0, height * 0.4],
					Extrapolation.CLAMP,
				),
			},
			{
				scale: interpolate(y.value, [-200, 0], [1.7, 1], Extrapolation.CLAMP),
			},
		],
	}));
	const shown = useAnimatedStyle(() => ({
		opacity: interpolate(
			y.value,
			[heroHeight - 110, heroHeight - 50],
			[0, 1],
			Extrapolation.CLAMP,
		),
	}));
	const entity = query.entity;
	const canEdit = useCanEdit(kind, entity);
	const canDelete = useCanDelete(kind, entity);
	const staff = kind === "session" ? isStaff : isWorldStaff;

	if (!entity)
		return (
			<View style={styles.screen}>
				<ScreenHeader onBack={() => nav.goBack()} title={spec.singular} />
				{query.isPending ? (
					<Loading />
				) : query.isError ? (
					<Failure error={query.error} onRetry={() => void query.refetch()} />
				) : (
					<Empty
						icon={spec.icon}
						title="Não está mais aqui"
						message="Este registro foi removido ou deixou de ser compartilhado."
					/>
				)}
			</View>
		);

	const raw = entity as unknown as Record<string, unknown>;
	const fields = spec.steps
		.flatMap((step) => step.fields)
		.filter(
			(field) => field.key !== spec.titleKey && (staff || !field.staffOnly),
		);
	const pills = fields.flatMap((field) => {
		if (field.type === "switch")
			return raw[field.key] === true
				? [{ label: field.label, tint: spec.tint }]
				: [];
		if (field.type !== "select") return [];
		const option = field.options?.find((o) => o.value === raw[field.key]);
		return option
			? [
					{
						label:
							(field.key === "dangerLevel"
								? dangerLabel(option.label)
								: option.label) ?? option.label,
						tint: meaning(field.key, entity, spec.tint),
					},
				]
			: [];
	});
	const facts = fields.filter(
		(field) =>
			(!field.type || field.type === "short" || field.type === "number") &&
			read(entity, field.key),
	);
	const texts = fields.filter((field) => field.type === "long");
	const image = read(entity, "imageUrl");
	const own = ownImage(entity);
	const title = entityTitle(kind, entity);
	// Sem retrato próprio, a inicial: a arte de outra pessoa enganaria.
	const object = kind === "item" || kind === "faction" || kind === "npc";
	const tint =
		kind === "item"
			? rarityTint(entity)
			: kind === "faction"
				? bannerTint(title)
				: kind === "npc"
					? meaning("disposition", entity, spec.tint)
					: spec.tint;
	const art =
		kind === "location"
			? locationArt(entity)
			: kind === "session"
				? kindArt.lore
				: kindArt[kind];
	const overline =
		kind === "session"
			? [`Sessão ${read(entity, "number")}`, read(entity, "date")]
					.filter(Boolean)
					.join(" · ")
			: spec.singular;
	const secret = read(entity, "visibility") === "master_secret";
	const bare =
		facts.length === 0 && texts.every((field) => !read(entity, field.key));

	const confirmRemove = () =>
		Alert.alert(
			`Excluir ${entityTitle(kind, entity)}?`,
			"Some para toda a mesa e não pode ser recuperado.",
			[
				{ text: "Cancelar", style: "cancel" },
				{
					text: "Excluir",
					style: "destructive",
					onPress: () =>
						void remove(kind, entity).then(() => nav.goBack(), toast.fail),
				},
			],
		);

	return (
		<View style={styles.screen}>
			<Animated.ScrollView
				contentContainerStyle={[
					styles.content,
					{ paddingBottom: insets.bottom + 24 },
				]}
				onScroll={onScroll}
				scrollEventThrottle={16}
			>
				<View style={[styles.hero, { height }]}>
					<Animated.View style={[StyleSheet.absoluteFill, parallax]}>
						{own || !object ? (
							<Image
								accessible={false}
								contentFit="cover"
								contentPosition={own ? "top" : "center"}
								source={own ?? art}
								style={StyleSheet.absoluteFill}
								transition={150}
							/>
						) : null}
						{object && !own ? (
							<LinearGradient
								colors={[fade(tint, 0.42), fade(tint, 0.06)]}
								style={StyleSheet.absoluteFill}
							/>
						) : null}
						{object && !own ? (
							<View style={[styles.object, { paddingTop: insets.top }]}>
								{kind === "faction" ? (
									<Banner name={title} width={118} />
								) : kind === "npc" ? (
									<View style={[styles.ring, { borderColor: tint }]}>
										<Avatar name={title} size={132} tint={tint} />
									</View>
								) : (
									<Image
										accessible={false}
										contentFit="contain"
										source={itemArt(entity)}
										style={styles.objectArt}
									/>
								)}
							</View>
						) : null}
					</Animated.View>
					<LinearGradient
						colors={[
							"hsla(253, 17%, 5%, 0.5)",
							"hsla(253, 17%, 5%, 0)",
							"hsla(253, 17%, 5%, 0.8)",
							color.background,
						]}
						locations={[0, 0.3, 0.76, 1]}
						pointerEvents="none"
						style={StyleSheet.absoluteFill}
					/>
					{own ? (
						<Touchable
							accessibilityLabel={`Ampliar a imagem de ${title}`}
							onPress={() => nav.navigate("Photo", { url: image, title })}
							style={StyleSheet.absoluteFill}
						>
							<View />
						</Touchable>
					) : null}
					<View pointerEvents="none" style={styles.heroText}>
						<Text style={[styles.overline, { color: tint }]}>{overline}</Text>
						<Text
							accessibilityRole="header"
							maxFontSizeMultiplier={1.2}
							numberOfLines={3}
							style={[styles.title, titleSize(title, 27, 3, width)]}
						>
							{title}
						</Text>
					</View>
				</View>
				{pills.length > 0 || secret ? (
					<View style={styles.pills}>
						{secret ? (
							<Pill
								icon="eye-off-outline"
								label="Só mestres"
								tint={color.warning}
							/>
						) : null}
						{pills.map((pill) => (
							<Pill key={pill.label} label={pill.label} tint={pill.tint} />
						))}
					</View>
				) : null}
				{facts.length > 0 ? (
					<View style={styles.facts}>
						{facts.map((field) => (
							<View
								key={field.key}
								style={[styles.fact, field.type ? null : styles.factWide]}
							>
								<Text style={text.label}>{field.label}</Text>
								<Text style={text.strong}>
									{field.key === "category"
										? categoryLabel(read(entity, field.key))
										: read(entity, field.key)}
								</Text>
							</View>
						))}
					</View>
				) : null}
				{texts.map((field) => (
					<LongText
						key={field.key}
						title={field.label}
						value={read(entity, field.key)}
					/>
				))}
				{bare ? (
					<Text style={text.small}>
						{canEdit
							? "Só o nome por enquanto. Toque no lápis para completar."
							: "O mestre ainda não escreveu mais nada aqui."}
					</Text>
				) : null}
			</Animated.ScrollView>
			<View style={[styles.bar, { paddingTop: insets.top + 4 }]}>
				<Animated.View
					pointerEvents="none"
					style={[StyleSheet.absoluteFill, styles.barFill, shown]}
				/>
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
					style={[styles.barTitle, shown]}
				>
					<Text
						maxFontSizeMultiplier={1.15}
						numberOfLines={1}
						style={text.heading}
					>
						{title}
					</Text>
				</Animated.View>
				{canDelete ? (
					<View style={styles.round}>
						<IconButton
							icon="trash-outline"
							label="Excluir"
							onPress={confirmRemove}
						/>
					</View>
				) : null}
				{canEdit ? (
					<View style={styles.round}>
						<IconButton
							icon="create-outline"
							label="Editar"
							onPress={() => nav.navigate("Form", { kind, id })}
						/>
					</View>
				) : null}
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: color.background },
	content: { gap: 14, paddingHorizontal: gutter },
	hero: {
		marginHorizontal: -gutter,
		overflow: "hidden",
		justifyContent: "flex-end",
	},
	heroText: { gap: 2, paddingHorizontal: gutter, paddingBottom: 6 },
	overline: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
	title: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 27,
		lineHeight: 35,
	},
	object: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingBottom: 56,
	},
	objectArt: { width: 176, height: 176 },
	ring: { padding: 4, borderWidth: 2, borderRadius: 42 },
	bar: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingHorizontal: 12,
		paddingBottom: 6,
	},
	barFill: { backgroundColor: color.background },
	barTitle: { flex: 1, minWidth: 0 },
	round: { borderRadius: 22, backgroundColor: "hsla(253, 25%, 6%, 0.55)" },
	pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	facts: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 14,
		padding: 14,
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	fact: { flexBasis: "45%", flexGrow: 1, gap: 2 },
	factWide: { flexBasis: "100%" },
});
