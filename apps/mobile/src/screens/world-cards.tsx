import { Image, type ImageSource } from "expo-image";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { IconName } from "../entities";
import {
	type Entity,
	entitySubtitle,
	entityTitle,
	kinds,
	read,
	type WorldKind,
} from "../entities";
import { Icon } from "../icon";
import { color, font, radius, text } from "../theme";
import { Avatar, Touchable } from "../ui";
import {
	attitudeTints,
	dangerTints,
	fade,
	itemIcon,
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
	<Icon
		accessibilityLabel="Só mestres veem"
		color={color.mutedForeground}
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

/** A imagem de quem criou ou, sem ela, o ícone do que é. */
export function Thumb({
	entity,
	icon,
	size = 52,
}: {
	entity: object;
	icon: IconName;
	size?: number;
}) {
	const own = ownImage(entity);
	return own ? (
		<Image
			accessible={false}
			contentFit="cover"
			source={own}
			style={[styles.thumb, { width: size, height: size }]}
			transition={150}
		/>
	) : (
		<View style={[styles.thumb, { width: size, height: size }]}>
			<Icon
				color={color.mutedForeground}
				name={icon}
				size={Math.round(size * 0.46)}
			/>
		</View>
	);
}

/** O mesmo mapa em toda linha não diz nada: só a foto do lugar aparece. */
function PlaceCard({ kind, entity, onPress }: CardProps) {
	return (
		<ThumbRow
			entity={entity}
			kind={kind}
			onPress={onPress}
			tag={dangerLabel(optionLabel(kind, "dangerLevel", entity))}
			tint={dangerTints[read(entity, "dangerLevel")] ?? color.mutedForeground}
		/>
	);
}

function ItemCard({ kind, entity, onPress }: CardProps) {
	return (
		<ThumbRow
			entity={entity}
			icon={itemIcon(entity)}
			kind={kind}
			onPress={onPress}
			tag={optionLabel(kind, "rarity", entity) ?? "Comum"}
			tint={rarityTint(entity)}
		/>
	);
}

function ThumbRow({
	kind,
	entity,
	onPress,
	icon,
	tag,
	tint,
}: CardProps & { icon?: IconName; tag?: string; tint: string }) {
	const subtitle = entitySubtitle(kind, entity);
	return (
		<Touchable onPress={onPress} style={styles.person}>
			{icon ? <Thumb entity={entity} icon={icon} size={56} /> : null}
			<View style={styles.grow}>
				<Text numberOfLines={1} style={text.strong}>
					{entityTitle(kind, entity)}
				</Text>
				{subtitle ? (
					<Text numberOfLines={1} style={text.small}>
						{subtitle}
					</Text>
				) : null}
				{tag ? (
					<Text
						maxFontSizeMultiplier={1.2}
						style={[styles.tag, styles.tagLine, { color: tint }]}
					>
						{tag}
					</Text>
				) : null}
			</View>
			{isSecret(entity) ? <Secret /> : null}
			{!icon && ownImage(entity) ? (
				<Thumb entity={entity} icon="RpgMap" size={56} />
			) : null}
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
	const tint = color.mutedForeground;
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
				<Path d="M0 2 H54 V7 H0 Z" fill={tint} />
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

const styles = StyleSheet.create({
	grow: { flex: 1, minWidth: 0 },
	thumb: {
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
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
	tagLine: { marginTop: 3 },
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
});
