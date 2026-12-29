import Ionicons from "@expo/vector-icons/Ionicons";
import { Image, type ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import {
	type Entity,
	entitySubtitle,
	entityTitle,
	kinds,
	read,
	type WorldKind,
} from "../entities";
import { color, font, radius, text } from "../theme";
import { Avatar, Touchable } from "../ui";
import {
	attitudeTints,
	bannerTint,
	dangerTints,
	fade,
	itemArt,
	locationArt,
	rarityTint,
} from "../world-art";

export const ownImage = (entity: object): ImageSource | null => {
	const uri = read(entity, "imageUrl");
	return /^https?:\/\//.test(uri) ? { uri } : null;
};

/** O texto da opção escolhida ("Hostil", "Muito raro"). */
export function optionLabel(kind: WorldKind, key: string, entity: object) {
	const field = kinds[kind].steps
		.flatMap((step) => step.fields)
		.find((f) => f.key === key);
	return field?.options?.find((o) => o.value === read(entity, key))?.label;
}

/** "Alto" sozinho não diz do que se fala. */
export const dangerLabel = (level: string | undefined) =>
	level && /^(baixo|moderado|alto)$/i.test(level)
		? `Perigo ${level.toLowerCase()}`
		: level;

const isSecret = (entity: object) =>
	read(entity, "visibility") === "master_secret";

const Secret = () => (
	<Ionicons
		accessibilityLabel="Só mestres veem"
		color={color.warning}
		name="eye-off-outline"
		size={17}
	/>
);

interface CardProps {
	kind: WorldKind;
	entity: Entity;
	onPress: () => void;
}

export function WorldCard(props: CardProps) {
	switch (props.kind) {
		case "location":
			return <PlaceCard {...props} />;
		case "item":
			return <ItemCard {...props} />;
		case "npc":
			return <PersonCard {...props} />;
		case "faction":
			return <FactionCard {...props} />;
		default:
			return <PageCard {...props} />;
	}
}

/** Local: a paisagem é o cartão. */
function PlaceCard({ kind, entity, onPress }: CardProps) {
	const danger = dangerLabel(optionLabel(kind, "dangerLevel", entity));
	const subtitle = entitySubtitle(kind, entity);
	return (
		<Touchable onPress={onPress} style={[styles.card, styles.place]}>
			<Image
				accessible={false}
				contentFit="cover"
				source={ownImage(entity) ?? locationArt(entity)}
				style={StyleSheet.absoluteFill}
				transition={150}
			/>
			<LinearGradient
				colors={["hsla(253, 30%, 3%, 0.1)", "hsla(253, 30%, 3%, 0.88)"]}
				locations={[0.15, 0.9]}
				style={StyleSheet.absoluteFill}
			/>
			<View style={styles.placeTop}>
				{danger ? (
					<View style={styles.chip}>
						<View
							style={[
								styles.dot,
								{
									backgroundColor:
										dangerTints[read(entity, "dangerLevel")] ?? color.info,
								},
							]}
						/>
						<Text maxFontSizeMultiplier={1.2} style={styles.chipText}>
							{danger}
						</Text>
					</View>
				) : (
					<View />
				)}
				{isSecret(entity) ? <Secret /> : null}
			</View>
			<View>
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={2}
					style={styles.display}
				>
					{entityTitle(kind, entity)}
				</Text>
				{subtitle ? (
					<Text numberOfLines={1} style={styles.onArt}>
						{subtitle}
					</Text>
				) : null}
			</View>
		</Touchable>
	);
}

/** Item: o objeto iluminado pela cor da raridade. */
function ItemCard({ kind, entity, onPress }: CardProps) {
	const tint = rarityTint(entity);
	const own = ownImage(entity);
	const subtitle = entitySubtitle(kind, entity);
	return (
		<Touchable onPress={onPress} style={[styles.card, styles.item]}>
			<View style={styles.itemArt}>
				<Image
					accessible={false}
					contentFit={own ? "cover" : "contain"}
					source={own ?? itemArt(entity)}
					style={own ? StyleSheet.absoluteFill : styles.itemObject}
					transition={150}
				/>
				{isSecret(entity) ? (
					<View style={styles.corner}>
						<Secret />
					</View>
				) : null}
			</View>
			<View style={styles.itemText}>
				<Text
					maxFontSizeMultiplier={1.2}
					style={[styles.overline, { color: tint }]}
				>
					{optionLabel(kind, "rarity", entity) ?? "Comum"}
				</Text>
				<Text numberOfLines={2} style={text.strong}>
					{entityTitle(kind, entity)}
				</Text>
				{subtitle ? (
					<Text numberOfLines={1} style={text.small}>
						{subtitle}
					</Text>
				) : null}
			</View>
		</Touchable>
	);
}

/** NPC: retrato com a cor de como a pessoa trata o grupo. */
function PersonCard({ kind, entity, onPress }: CardProps) {
	const attitude = read(entity, "disposition");
	const tint = attitudeTints[attitude] ?? color.mutedForeground;
	const label = optionLabel(kind, "disposition", entity);
	const dead = (entity as { isAlive?: boolean }).isAlive === false;
	const boss = read(entity, "importance") === "boss";
	const subtitle = entitySubtitle(kind, entity);
	return (
		<Touchable onPress={onPress} style={styles.person}>
			<View style={dead && styles.dead}>
				<Avatar
					name={entityTitle(kind, entity)}
					round
					size={60}
					tint={tint}
					uri={read(entity, "imageUrl")}
				/>
			</View>
			<View style={styles.grow}>
				<Text numberOfLines={1} style={text.strong}>
					{entityTitle(kind, entity)}
				</Text>
				{subtitle ? (
					<Text numberOfLines={1} style={text.small}>
						{subtitle}
					</Text>
				) : null}
				<View style={styles.tags}>
					{label ? (
						<Text
							maxFontSizeMultiplier={1.2}
							style={[styles.tag, { color: tint }]}
						>
							{label}
						</Text>
					) : null}
					{boss ? (
						<Text
							maxFontSizeMultiplier={1.2}
							style={[styles.tag, { color: color.destructive }]}
						>
							Vilão
						</Text>
					) : null}
					{dead ? (
						<Text
							maxFontSizeMultiplier={1.2}
							style={[styles.tag, { color: color.mutedForeground }]}
						>
							Sem vida
						</Text>
					) : null}
				</View>
			</View>
			{isSecret(entity) ? <Secret /> : null}
		</Touchable>
	);
}

/** Estandarte com a inicial. A cor sai do nome e não muda. */
export function Banner({ name, width = 54 }: { name: string; width?: number }) {
	const tint = bannerTint(name);
	const height = width * 1.35;
	return (
		<View
			accessible={false}
			style={{ width, height, alignItems: "center", paddingTop: height * 0.2 }}
		>
			<Svg
				height={height}
				style={StyleSheet.absoluteFill}
				viewBox="0 0 54 73"
				width={width}
			>
				<Path d="M4 6 H50 V70 L27 57 L4 70 Z" fill={fade(tint, 0.3)} />
				<Path
					d="M4 6 H50 V70 L27 57 L4 70 Z M9 11 V61 L27 51 L45 61 V11 Z"
					fill={tint}
					fillRule="evenodd"
				/>
				<Path d="M0 2 H54 V7 H0 Z" fill="hsl(38, 45%, 58%)" />
			</Svg>
			<Text
				allowFontScaling={false}
				style={[styles.crest, { fontSize: width * 0.42 }]}
			>
				{name.replace(/^(a|o|as|os)\s+/i, "")[0]?.toUpperCase() ?? "?"}
			</Text>
		</View>
	);
}

function FactionCard({ kind, entity, onPress }: CardProps) {
	const name = entityTitle(kind, entity);
	const own = ownImage(entity);
	const subtitle = entitySubtitle(kind, entity);
	const goal = read(entity, "goals") || read(entity, "description");
	return (
		<Touchable onPress={onPress} style={styles.person}>
			{own ? (
				<Avatar name={name} size={64} uri={read(entity, "imageUrl")} />
			) : (
				<Banner name={name} />
			)}
			<View style={styles.grow}>
				<Text numberOfLines={1} style={text.strong}>
					{name}
				</Text>
				{subtitle ? (
					<Text numberOfLines={1} style={text.small}>
						{subtitle}
					</Text>
				) : null}
				{goal ? (
					<Text numberOfLines={2} style={text.small}>
						{goal}
					</Text>
				) : null}
			</View>
			{isSecret(entity) ? <Secret /> : null}
		</Touchable>
	);
}

const categories: Record<string, string> = { rumor: "Boato" };
/** O site grava alguns tipos em inglês. */
export const categoryLabel = (value: string) => categories[value] ?? value;

/** Lore e mural: o texto já começa no cartão. */
function PageCard({ kind, entity, onPress }: CardProps) {
	const excerpt = read(entity, kind === "news" ? "body" : "content");
	const line = [read(entity, "category"), read(entity, "era")]
		.filter(Boolean)
		.map(categoryLabel)
		.join(" · ");
	const own = ownImage(entity);
	return (
		<Touchable onPress={onPress} style={styles.pageCard}>
			{own ? (
				<Image
					accessible={false}
					contentFit="cover"
					source={own}
					style={styles.cover}
					transition={150}
				/>
			) : null}
			<View style={styles.page}>
				<View style={styles.pageTop}>
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={[text.label, styles.grow]}
					>
						{line || kinds[kind].singular}
					</Text>
					{isSecret(entity) ? <Secret /> : null}
				</View>
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={2}
					style={styles.pageTitle}
				>
					{entityTitle(kind, entity)}
				</Text>
				{excerpt ? (
					<Text numberOfLines={3} style={text.small}>
						{excerpt}
					</Text>
				) : null}
			</View>
		</Touchable>
	);
}

/** A arte inteira, sem véu; o texto fica embaixo. */
export function ArtTile({
	art,
	label,
	detail,
	count,
	onPress,
}: {
	art: ImageSource;
	label: string;
	detail: string;
	count: number | null;
	onPress: () => void;
}) {
	return (
		<Touchable
			accessibilityLabel={`${label}${count === null ? "" : `, ${count}`}`}
			onPress={onPress}
		>
			<Image
				accessible={false}
				contentFit="cover"
				contentPosition="top"
				source={art}
				style={styles.tileArt}
			/>
			<View style={styles.tileTop}>
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={1}
					style={styles.tileTitle}
				>
					{label}
				</Text>
				{count ? (
					<Text maxFontSizeMultiplier={1.2} style={styles.tileCount}>
						{count}
					</Text>
				) : null}
			</View>
			<Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={text.small}>
				{detail}
			</Text>
		</Touchable>
	);
}

const styles = StyleSheet.create({
	card: {
		overflow: "hidden",
		borderRadius: radius.lg,
		backgroundColor: color.card,
	},
	grow: { flex: 1, minWidth: 0 },
	place: { minHeight: 158, justifyContent: "space-between", padding: 14 },
	placeTop: { flexDirection: "row", justifyContent: "space-between" },
	chip: {
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		paddingHorizontal: 10,
		paddingVertical: 5,
		borderRadius: radius.pill,
		backgroundColor: "hsla(253, 25%, 6%, 0.72)",
	},
	chipText: {
		color: color.foreground,
		fontFamily: font.semibold,
		fontSize: 12,
	},
	dot: { width: 8, height: 8, borderRadius: 4 },
	display: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 20,
		lineHeight: 26,
	},
	onArt: {
		color: "hsl(250, 25%, 84%)",
		fontFamily: font.medium,
		fontSize: 13,
		lineHeight: 18,
	},
	item: { flex: 1 },
	itemArt: { height: 122, alignItems: "center", justifyContent: "center" },
	itemObject: { width: 104, height: 104 },
	corner: { position: "absolute", right: 10, top: 10 },
	itemText: { flex: 1, gap: 2, padding: 12, paddingTop: 8 },
	overline: { fontFamily: font.semibold, fontSize: 12, lineHeight: 17 },
	person: {
		minHeight: 88,
		flexDirection: "row",
		alignItems: "center",
		gap: 14,
		paddingVertical: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	dead: { opacity: 0.45 },
	tags: { flexDirection: "row", gap: 10, marginTop: 3 },
	tag: { fontFamily: font.semibold, fontSize: 12, lineHeight: 17 },
	crest: { color: color.foreground, fontFamily: font.display },
	pageCard: {
		flexDirection: "row",
		gap: 14,
		paddingVertical: 16,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	cover: { width: 84, height: 84, borderRadius: radius.md },
	page: { flex: 1, minWidth: 0, gap: 4 },
	pageTop: { flexDirection: "row", alignItems: "center", gap: 8 },
	pageTitle: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 17,
		lineHeight: 23,
	},
	tileArt: { width: "100%", aspectRatio: 1.35, borderRadius: radius.md },
	tileTop: { flexDirection: "row", gap: 8, marginTop: 10 },
	tileTitle: { ...text.heading, flex: 1 },
	tileCount: { ...text.heading, color: color.mutedForeground },
});
