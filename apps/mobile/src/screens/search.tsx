import Ionicons from "@expo/vector-icons/Ionicons";
import { Image, type ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Character } from "@/lib/store/types";
import { classLine } from "../character";
import { useEntities } from "../data";
import {
	type Entity,
	entitySubtitle,
	entityTitle,
	fold,
	type Kind,
	kinds,
	type WorldKind,
} from "../entities";
import { useGroupRecords } from "../group-records";
import { Mascot } from "../mascot";
import { useNav } from "../navigation";
import { color, font, gutter, radius, text } from "../theme";
import { Empty, IconButton, SearchField, Touchable } from "../ui";
import {
	bannerTint,
	fade,
	formArt,
	itemArt,
	kindArt,
	locationArt,
	rarityTint,
} from "../world-art";
import { CharacterBackdrop } from "./character-art";
import { ownImage } from "./world-cards";

interface Hit {
	key: string;
	title: string;
	/** "Item", "Missão": o que é, na cor de cada tipo. */
	label: string;
	tint: string;
	detail: string;
	look: { character: Character } | { art: ImageSource; object?: boolean };
	open: (nav: ReturnType<typeof useNav>) => void;
}

const names: Record<Kind, string> = {
	character: "Ficha",
	session: "Sessão",
	npc: kinds.npc.singular,
	item: kinds.item.singular,
	location: kinds.location.singular,
	lore: kinds.lore.singular,
	faction: kinds.faction.singular,
	news: kinds.news.singular,
};

const limit = 40;

function lookOf(kind: Kind, entity: Entity): Hit["look"] {
	if (kind === "character") return { character: entity as Character };
	const own = ownImage(entity);
	if (own) return { art: own };
	if (kind === "item") return { art: itemArt(entity), object: true };
	if (kind === "location") return { art: locationArt(entity) };
	if (kind === "session") return { art: formArt("session", entity) };
	return { art: kindArt[kind as WorldKind] };
}

function tintOf(kind: Kind, entity: Entity, title: string) {
	if (kind === "item") return rarityTint(entity);
	if (kind === "faction") return bannerTint(title);
	return kind === "character" ? color.primary : kinds[kind].tint;
}

function hitOf(kind: Kind, entity: Entity): Hit {
	const title = entityTitle(kind, entity) || "Sem nome";
	return {
		key: `${kind}-${entity.id}`,
		title,
		label: names[kind],
		tint: tintOf(kind, entity, title),
		detail:
			kind === "character"
				? classLine(entity as Character)
				: entitySubtitle(kind, entity),
		look: lookOf(kind, entity),
		open: (nav) =>
			kind === "character"
				? nav.navigate("Sheet", { id: entity.id })
				: nav.navigate("Detail", { kind, id: entity.id }),
	};
}

/** Uma busca só para tudo o que esta pessoa pode ver na campanha. */
export function SearchScreen() {
	const nav = useNav();
	const insets = useSafeAreaInsets();
	const [search, setSearch] = useState("");
	const term = useDeferredValue(fold(search.trim()));
	const character = useEntities("character").items;
	const session = useEntities("session").items;
	const npc = useEntities("npc").items;
	const item = useEntities("item").items;
	const location = useEntities("location").items;
	const lore = useEntities("lore").items;
	const faction = useEntities("faction").items;
	const news = useEntities("news").items;
	const quests = useGroupRecords("quests").items;
	const loot = useGroupRecords("loot").items;
	const all = useMemo<Hit[]>(
		() => [
			...Object.entries({
				character,
				session,
				npc,
				item,
				location,
				lore,
				faction,
				news,
			} satisfies Record<Kind, Entity[]>).flatMap(([kind, entities]) =>
				entities.map((entity) => hitOf(kind as Kind, entity)),
			),
			...quests.map(
				(quest): Hit => ({
					key: `quest-${quest.id}`,
					title: quest.title,
					label: "Missão",
					tint: quest.category === "main" ? color.warning : color.info,
					detail: [
						quest.status !== "active" && "Encerrada",
						quest.locationName,
						quest.giverNpcName,
					]
						.filter(Boolean)
						.join(" · "),
					look: {
						art: locationArt({
							name: quest.locationName || quest.title,
							type: quest.locationName,
						}),
					},
					open: (nav) => nav.navigate("QuestForm", { id: quest.id }),
				}),
			),
			...loot.map(
				(prize): Hit => ({
					key: `loot-${prize.id}`,
					title: prize.name,
					label: "Espólio",
					tint: color.warning,
					detail: prize.isClaimed
						? `Com ${prize.claimedByCharacterName}`
						: (prize.description ?? ""),
					look: { art: itemArt(prize), object: true },
					open: (nav) => nav.navigate("Loot", { id: prize.id }),
				}),
			),
		],
		[
			character,
			session,
			npc,
			item,
			location,
			lore,
			faction,
			news,
			quests,
			loot,
		],
	);
	const hits = useMemo(() => {
		if (!term) return [];
		// O nome que começa pelo que foi digitado vem antes.
		const first = (hit: Hit) => Number(fold(hit.title).startsWith(term));
		return all
			.filter((hit) =>
				fold(`${hit.title} ${hit.label} ${hit.detail}`).includes(term),
			)
			.sort(
				(a, b) =>
					first(b) - first(a) || a.title.localeCompare(b.title, "pt-BR"),
			)
			.slice(0, limit);
	}, [all, term]);

	return (
		<View style={styles.screen}>
			<View style={[styles.top, { paddingTop: insets.top + 6 }]}>
				<IconButton
					icon="chevron-back"
					label="Voltar"
					onPress={() => nav.goBack()}
				/>
				<View style={styles.flex}>
					<SearchField
						autoFocus
						onChange={setSearch}
						placeholder="Buscar na campanha"
						value={search}
					/>
				</View>
			</View>
			<FlatList
				contentContainerStyle={[
					styles.list,
					{ paddingBottom: insets.bottom + 24 },
				]}
				data={hits}
				automaticallyAdjustKeyboardInsets
				keyboardDismissMode="on-drag"
				keyboardShouldPersistTaps="handled"
				keyExtractor={(hit) => hit.key}
				ListEmptyComponent={
					term ? (
						<Empty
							icon="search"
							title="Nada encontrado"
							message="Tente outro nome ou uma palavra mais curta."
						/>
					) : (
						<View style={styles.start}>
							<Mascot pose="perguntar" size={170} />
							<Text style={text.heading}>O que você procura?</Text>
							<Text style={[text.small, styles.center]}>
								Fichas, sessões, missões, espólio, NPCs, itens, lugares e
								histórias desta campanha.
							</Text>
						</View>
					)
				}
				renderItem={({ item: hit }) => <HitCard hit={hit} />}
			/>
		</View>
	);
}

/** A arte se desfaz no cartão, como na ficha do Painel. */
function HitCard({ hit }: { hit: Hit }) {
	const nav = useNav();
	const { look, tint } = hit;
	return (
		<Touchable
			accessibilityLabel={`${hit.title}, ${hit.label}`}
			onPress={() => hit.open(nav)}
			style={styles.card}
		>
			{"character" in look ? (
				<CharacterBackdrop character={look.character} />
			) : (
				<>
					{look.object ? (
						<LinearGradient
							colors={[fade(tint, 0.34), fade(tint, 0)]}
							end={{ x: 1, y: 0 }}
							start={{ x: 0, y: 0 }}
							style={styles.side}
						/>
					) : null}
					<Image
						accessible={false}
						contentFit={look.object ? "contain" : "cover"}
						source={look.art}
						style={look.object ? styles.object : styles.side}
						transition={150}
					/>
					<LinearGradient
						colors={[
							fade(tint, look.object ? 0 : 0.12),
							look.object ? "hsla(252, 18%, 9%, 0)" : color.card,
						]}
						end={{ x: 0.35, y: 0 }}
						start={{ x: 0, y: 0 }}
						style={StyleSheet.absoluteFill}
					/>
				</>
			)}
			<View style={styles.cardText}>
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={1}
					style={[styles.label, { color: tint }]}
				>
					{hit.label}
				</Text>
				<Text numberOfLines={1} style={text.heading}>
					{hit.title}
				</Text>
				{hit.detail ? (
					<Text numberOfLines={1} style={text.small}>
						{hit.detail}
					</Text>
				) : null}
			</View>
			<Ionicons
				color={color.mutedForeground}
				name="chevron-forward"
				size={17}
			/>
		</Touchable>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	top: {
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
		paddingLeft: 6,
		paddingRight: gutter,
		paddingBottom: 8,
	},
	list: { flexGrow: 1, gap: 10, paddingTop: 4, paddingHorizontal: gutter },
	start: { alignItems: "center", gap: 6, paddingTop: 20 },
	center: { maxWidth: 280, textAlign: "center" },
	card: {
		minHeight: 84,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingLeft: 112,
		paddingRight: 14,
		paddingVertical: 10,
		overflow: "hidden",
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	side: { position: "absolute", left: 0, top: 0, bottom: 0, width: 122 },
	object: { position: "absolute", left: 16, top: 6, bottom: 6, width: 72 },
	cardText: { flex: 1, minWidth: 0, gap: 1 },
	label: { fontFamily: font.semibold, fontSize: 12, lineHeight: 17 },
});
