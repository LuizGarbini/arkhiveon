import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Character, Session } from "@/lib/store/types";
import { useCampaign } from "../campaign";
import { classLine, healthMax, systemName } from "../character";
import { useCanCreate, useEntities, useWorldOverview } from "../data";
import {
	type Entity,
	entitySubtitle,
	entityTitle,
	fold,
	type Kind,
	kinds,
	read,
	type WorldKind,
	worldKinds,
} from "../entities";
import { type StackParams, useNav } from "../navigation";
import { CharacterAvatar } from "../portraits";
import { useUserId } from "../session";
import { color, font, gutter, radius, text } from "../theme";
import {
	Appear,
	Avatar,
	Empty,
	Failure,
	HpBar,
	IconButton,
	MenuRow,
	ScreenHeader,
	SearchField,
	Segments,
	SkeletonRows,
	Touchable,
	usePull,
} from "../ui";

/** Busca pequena demais não merece um campo ocupando a tela. */
const searchFrom = 8;

function useSearch<K extends Kind>(kind: K) {
	const query = useEntities(kind);
	const [search, setSearch] = useState("");
	const term = useDeferredValue(fold(search.trim()));
	const found = useMemo(
		() =>
			term
				? query.items.filter((item) =>
						fold(
							`${entityTitle(kind, item)} ${entitySubtitle(kind, item)}`,
						).includes(term),
					)
				: query.items,
		[kind, query.items, term],
	);
	return { query, search, setSearch, found };
}

function ListBody<T extends Entity>({
	kind,
	query,
	found,
	renderItem,
	searching,
	emptyAction,
}: {
	kind: Kind;
	query: {
		isPending: boolean;
		isError: boolean;
		error: unknown;
		refetch: () => Promise<unknown>;
	};
	found: T[];
	renderItem: (item: T) => React.ReactElement;
	searching: boolean;
	emptyAction?: { label: string; onPress: () => void };
}) {
	const pull = usePull(query.refetch);
	if (query.isPending) return <SkeletonRows />;
	if (query.isError && found.length === 0)
		return <Failure error={query.error} onRetry={() => void query.refetch()} />;
	const spec =
		kind === "character"
			? {
					icon: "people-outline" as const,
					plural: "fichas",
					empty:
						"As fichas do grupo aparecem aqui assim que o mestre as criar.",
				}
			: kinds[kind];
	return (
		<FlatList
			contentContainerStyle={styles.list}
			data={found}
			automaticallyAdjustKeyboardInsets
			keyboardDismissMode="on-drag"
			keyboardShouldPersistTaps="handled"
			keyExtractor={(item) => item.id}
			ListEmptyComponent={
				searching ? (
					<Empty
						icon="search"
						title="Nada encontrado"
						message="Tente outro nome ou uma palavra mais curta."
					/>
				) : (
					<Empty
						icon={spec.icon}
						mascot
						title="Ainda está vazio"
						message={spec.empty}
						action={emptyAction?.label}
						onAction={emptyAction?.onPress}
					/>
				)
			}
			{...pull}
			renderItem={({ item }) => renderItem(item)}
		/>
	);
}

export function CharactersScreen() {
	const nav = useNav();
	const userId = useUserId();
	const { active } = useCampaign();
	const { query, search, setSearch, found } = useSearch("character");
	const [filter, setFilter] = useState<"all" | "mine">("all");
	const mineCount = query.items.filter((c) => c.createdBy === userId).length;
	const split = mineCount > 0 && mineCount < query.items.length;
	const shown =
		split && filter === "mine"
			? found.filter((c) => c.createdBy === userId)
			: found;
	const canCreate = useCanCreate("character");
	const create = () => nav.navigate("NewCharacter");
	return (
		<View style={styles.screen}>
			<ScreenHeader subtitle={active?.name} title="Fichas">
				{canCreate ? (
					<IconButton
						filled
						icon="add"
						label="Nova ficha"
						onPress={create}
						tint={color.primary}
					/>
				) : null}
			</ScreenHeader>
			<View style={styles.tools}>
				{query.items.length >= searchFrom ? (
					<SearchField
						onChange={setSearch}
						placeholder="Buscar personagem"
						value={search}
					/>
				) : null}
				{split ? (
					<Segments
						onChange={setFilter}
						options={[
							{ value: "all", label: `Todos · ${query.items.length}` },
							{ value: "mine", label: `Meus · ${mineCount}` },
						]}
						value={filter}
					/>
				) : null}
			</View>
			<ListBody
				emptyAction={
					canCreate ? { label: "Criar ficha", onPress: create } : undefined
				}
				found={shown}
				kind="character"
				query={query}
				renderItem={(item: Character) => <CharacterRow character={item} />}
				searching={search.trim() !== ""}
			/>
		</View>
	);
}

function CharacterRow({ character }: { character: Character }) {
	const nav = useNav();
	const max = healthMax(character);
	const name = character.characterName || "Sem nome";
	return (
		<Touchable
			accessibilityLabel={`${name}, ${classLine(character)}, ${character.health} de ${max} pontos de vida`}
			onPress={() => nav.navigate("Sheet", { id: character.id })}
			style={styles.row}
		>
			<CharacterAvatar character={character} />
			<View style={styles.rowText}>
				<Text numberOfLines={1} style={text.strong}>
					{name}
				</Text>
				<Text numberOfLines={1} style={text.small}>
					{classLine(character) || systemName(character.system)}
				</Text>
			</View>
			{max > 0 ? (
				<View style={styles.hp}>
					<Text
						maxFontSizeMultiplier={1.2}
						style={[styles.hpText, character.health <= 0 && styles.hpDown]}
					>
						{character.health}
						<Text style={styles.hpMax}>/{max}</Text>
					</Text>
					<HpBar current={character.health} height={4} max={max} />
				</View>
			) : null}
		</Touchable>
	);
}

export function SessionsScreen() {
	const nav = useNav();
	const { active } = useCampaign();
	const canCreate = useCanCreate("session");
	const { query, search, setSearch, found } = useSearch("session");
	const create = () => nav.navigate("Form", { kind: "session" });
	return (
		<View style={styles.screen}>
			<ScreenHeader subtitle={active?.name} title="Sessões">
				{canCreate ? (
					<IconButton
						filled
						icon="add"
						label="Nova sessão"
						onPress={create}
						tint={color.primary}
					/>
				) : null}
			</ScreenHeader>
			{query.items.length >= searchFrom ? (
				<View style={styles.tools}>
					<SearchField
						onChange={setSearch}
						placeholder="Buscar sessão"
						value={search}
					/>
				</View>
			) : null}
			<ListBody
				emptyAction={
					canCreate ? { label: "Registrar sessão", onPress: create } : undefined
				}
				found={found}
				kind="session"
				query={query}
				renderItem={(item: Session) => <SessionRow session={item} />}
				searching={search.trim() !== ""}
			/>
		</View>
	);
}

function SessionRow({ session }: { session: Session }) {
	const nav = useNav();
	const excerpt = session.summary || session.cliffhanger;
	return (
		<Touchable
			onPress={() =>
				nav.navigate("Detail", { kind: "session", id: session.id })
			}
			style={styles.row}
		>
			<View style={styles.number}>
				<Text allowFontScaling={false} style={styles.numberText}>
					{session.number}
				</Text>
			</View>
			<View style={styles.rowText}>
				<Text numberOfLines={1} style={text.strong}>
					{session.title || `Sessão ${session.number}`}
				</Text>
				<Text numberOfLines={1} style={text.small}>
					{[session.date, excerpt].filter(Boolean).join(" · ") || "Sem resumo"}
				</Text>
			</View>
			<Chevron />
		</Touchable>
	);
}

/** O tom do bloco, bem fraco, para o fundo. */
const faded = (tint: string) =>
	tint.replace(/^hsla?\(([^)]*)\)$/, (_, parts: string) => {
		const [h, s, l] = parts.split(",");
		return `hsla(${h},${s},${l}, 0.16)`;
	});

export function WorldScreen() {
	const nav = useNav();
	const { active } = useCampaign();
	const overview = useWorldOverview();
	return (
		<View style={styles.screen}>
			<ScreenHeader subtitle={active?.name} title="Mundo">
				<IconButton
					filled
					icon="search"
					label="Buscar na campanha"
					onPress={() => nav.navigate("Search")}
				/>
			</ScreenHeader>
			<ScrollView contentContainerStyle={styles.world}>
				<View style={styles.grid}>
					{worldKinds.map((kind, index) => {
						const spec = kinds[kind];
						const { count, latest } = overview[kind];
						return (
							<Appear key={kind} order={index} style={styles.tileSlot}>
								<Touchable
									accessibilityLabel={`${spec.plural}${count === null ? "" : `, ${count}`}`}
									onPress={() => nav.navigate("World", { kind })}
									style={styles.tile}
								>
									<LinearGradient
										colors={[faded(spec.tint), "transparent"]}
										end={{ x: 0.7, y: 1 }}
										start={{ x: 0, y: 0 }}
										style={StyleSheet.absoluteFill}
									/>
									<View style={styles.tileTop}>
										<Ionicons name={spec.icon} size={26} color={spec.tint} />
										<Text maxFontSizeMultiplier={1.2} style={styles.tileCount}>
											{count ?? "–"}
										</Text>
									</View>
									<View>
										<Text
											maxFontSizeMultiplier={1.2}
											numberOfLines={1}
											style={text.heading}
										>
											{spec.plural}
										</Text>
										<View style={styles.tileLatest}>
											{(count === 0 ? ["Nada ainda"] : latest).map((name) => (
												<Text
													key={name}
													maxFontSizeMultiplier={1.2}
													numberOfLines={1}
													style={text.small}
												>
													{name}
												</Text>
											))}
										</View>
									</View>
								</Touchable>
							</Appear>
						);
					})}
				</View>
				<MenuRow
					detail="Quem é parente de quem"
					icon="git-network"
					label="Árvore genealógica"
					onPress={() => nav.navigate("Family")}
				/>
				<MenuRow
					detail="O que o grupo busca e o que já achou"
					icon="compass"
					label="Missões e espólio"
					onPress={() => nav.navigate("Quests")}
				/>
				{active?.system === "ordem" ? (
					<MenuRow
						detail="Ameaças e tokens de Ordem Paranormal"
						icon="skull"
						label="Arquivos Secretos"
						onPress={() => nav.navigate("SecretFiles")}
					/>
				) : null}
			</ScrollView>
		</View>
	);
}

export function WorldListScreen({
	route,
}: {
	route: RouteProp<StackParams, "World">;
}) {
	const { kind } = route.params;
	const nav = useNav();
	const spec = kinds[kind];
	const canCreate = useCanCreate(kind);
	const { query, search, setSearch, found } = useSearch<WorldKind>(kind);
	const create = () => nav.navigate("Form", { kind });
	return (
		<View style={styles.screen}>
			<ScreenHeader onBack={() => nav.goBack()} title={spec.plural}>
				{canCreate ? (
					<IconButton
						icon="add"
						label={spec.create}
						onPress={create}
						tint={color.primary}
					/>
				) : null}
			</ScreenHeader>
			{query.items.length >= searchFrom ? (
				<View style={styles.tools}>
					<SearchField
						onChange={setSearch}
						placeholder={`Buscar em ${spec.plural.toLowerCase()}`}
						value={search}
					/>
				</View>
			) : null}
			<ListBody
				emptyAction={
					canCreate ? { label: spec.create, onPress: create } : undefined
				}
				found={found}
				kind={kind}
				query={query}
				renderItem={(item) => (
					<Touchable
						onPress={() => nav.navigate("Detail", { kind, id: item.id })}
						style={styles.row}
					>
						<Avatar
							// Pessoa se reconhece pelas iniciais; o resto, pelo ícone.
							icon={kind === "npc" ? undefined : spec.icon}
							name={entityTitle(kind, item)}
							tint={spec.tint}
							uri={read(item, "imageUrl")}
						/>
						<View style={styles.rowText}>
							<Text numberOfLines={1} style={text.strong}>
								{entityTitle(kind, item)}
							</Text>
							{entitySubtitle(kind, item) ? (
								<Text numberOfLines={1} style={text.small}>
									{entitySubtitle(kind, item)}
								</Text>
							) : null}
						</View>
						{read(item, "visibility") === "master_secret" ? (
							<Ionicons
								accessibilityLabel="Só mestres veem"
								name="eye-off-outline"
								size={17}
								color={color.warning}
							/>
						) : null}
						<Chevron />
					</Touchable>
				)}
				searching={search.trim() !== ""}
			/>
		</View>
	);
}

const Chevron = () => (
	<Ionicons
		accessible={false}
		name="chevron-forward"
		size={17}
		color={color.mutedForeground}
	/>
);

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	tools: { gap: 8, paddingHorizontal: gutter, paddingBottom: 6 },
	list: { flexGrow: 1, paddingHorizontal: gutter, paddingBottom: 24 },
	row: {
		minHeight: 68,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	rowText: { flex: 1, minWidth: 0, gap: 2 },
	hp: { width: 64, gap: 5, alignItems: "flex-end" },
	hpDown: { color: color.destructive },
	hpText: {
		color: color.foreground,
		fontFamily: font.semibold,
		fontSize: 14,
		fontVariant: ["tabular-nums"],
	},
	hpMax: { color: color.mutedForeground, fontFamily: font.regular },
	number: {
		width: 48,
		height: 48,
		borderRadius: radius.md,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: color.primaryMuted,
	},
	numberText: { color: color.primary, fontFamily: font.bold, fontSize: 18 },
	world: { paddingHorizontal: gutter, paddingBottom: 24 },
	grid: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 12,
		paddingTop: 4,
		paddingBottom: 10,
	},
	tileSlot: { flexBasis: "45%", flexGrow: 1 },
	tile: {
		minHeight: 132,
		gap: 10,
		overflow: "hidden",
		padding: 14,
		justifyContent: "space-between",
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	tileTop: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	tileLatest: { minHeight: 36, marginTop: 2 },
	tileCount: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 15,
		fontVariant: ["tabular-nums"],
	},
});
