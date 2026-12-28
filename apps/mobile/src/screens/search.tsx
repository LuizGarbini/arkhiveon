import Ionicons from "@expo/vector-icons/Ionicons";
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
	read,
} from "../entities";
import { Mascot } from "../mascot";
import { useNav } from "../navigation";
import { CharacterAvatar } from "../portraits";
import { color, gutter, text } from "../theme";
import { Avatar, Empty, IconButton, SearchField, Touchable } from "../ui";

interface Hit {
	kind: Kind;
	entity: Entity;
	title: string;
	detail: string;
	/** Começa pelo que foi digitado: vem antes. */
	first: boolean;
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
	const all = useMemo<Record<Kind, Entity[]>>(
		() => ({ character, session, npc, item, location, lore, faction, news }),
		[character, session, npc, item, location, lore, faction, news],
	);
	const hits = useMemo(() => {
		if (!term) return [];
		const found = (Object.keys(all) as Kind[]).flatMap((kind) =>
			all[kind].flatMap((entity): Hit[] => {
				const title = entityTitle(kind, entity) || "Sem nome";
				const detail =
					kind === "character"
						? classLine(entity as Character)
						: entitySubtitle(kind, entity);
				if (!fold(`${title} ${detail}`).includes(term)) return [];
				const first = fold(title).startsWith(term);
				return [{ kind, entity, title, detail, first }];
			}),
		);
		return found
			.sort(
				(a, b) =>
					Number(b.first) - Number(a.first) ||
					a.title.localeCompare(b.title, "pt-BR"),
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
				keyExtractor={({ kind, entity }) => `${kind}-${entity.id}`}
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
								Fichas, sessões, NPCs, itens, lugares, facções e histórias desta
								campanha.
							</Text>
						</View>
					)
				}
				renderItem={({ item: { kind, entity, title, detail } }) => (
					<Touchable
						accessibilityLabel={`${title}, ${names[kind]}`}
						onPress={() =>
							kind === "character"
								? nav.navigate("Sheet", { id: entity.id })
								: nav.navigate("Detail", { kind, id: entity.id })
						}
						style={styles.row}
					>
						{kind === "character" ? (
							<CharacterAvatar character={entity as Character} size={44} />
						) : (
							<Avatar
								icon={kind === "npc" ? undefined : kinds[kind].icon}
								name={title}
								size={44}
								tint={kinds[kind].tint}
								uri={read(entity, "imageUrl")}
							/>
						)}
						<View style={styles.rowText}>
							<Text numberOfLines={1} style={text.strong}>
								{title}
							</Text>
							<Text numberOfLines={1} style={text.small}>
								{[names[kind], detail].filter(Boolean).join(" · ")}
							</Text>
						</View>
						<Ionicons
							color={color.mutedForeground}
							name="chevron-forward"
							size={17}
						/>
					</Touchable>
				)}
			/>
		</View>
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
	list: { flexGrow: 1, paddingHorizontal: gutter },
	start: { alignItems: "center", gap: 6, paddingTop: 20 },
	center: { maxWidth: 280, textAlign: "center" },
	row: {
		minHeight: 64,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	rowText: { flex: 1, minWidth: 0, gap: 2 },
});
