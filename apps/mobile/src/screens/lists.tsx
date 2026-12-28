import type { RouteProp } from "@react-navigation/native";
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
	type WorldKind,
	worldKinds,
} from "../entities";
import { Icon } from "../icon";
import { type StackParams, useNav } from "../navigation";
import { useUserId } from "../session";
import { color, font, gutter, radius, text } from "../theme";
import { ink, toneOf } from "../tones";
import {
	Appear,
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
import { kindArt } from "../world-art";
import { CharacterBackdrop } from "./character-art";
import { ArtTile, WorldCard } from "./world-cards";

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
	columns = 1,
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
	renderItem: (item: T, index: number) => React.ReactElement;
	/** Quantos cartões por linha. */
	columns?: number;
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
					icon: "RpgHero" as const,
					plural: "fichas",
					empty:
						"As fichas do grupo aparecem aqui assim que o mestre as criar.",
				}
			: kinds[kind];
	return (
		<FlatList
			contentContainerStyle={styles.list}
			columnWrapperStyle={columns > 1 ? styles.columns : undefined}
			data={found}
			numColumns={columns}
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
			renderItem={({ item, index }) => {
				const slot =
					columns > 1
						? { width: `${100 / columns}%` as const, flexShrink: 1 }
						: null;
				// Só o que já nasce na tela entra em sequência; o resto rola direto.
				return index < 8 ? (
					<Appear order={index} style={slot}>
						{renderItem(item, index)}
					</Appear>
				) : (
					<View style={slot}>{renderItem(item, index)}</View>
				);
			}}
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
	const tone = toneOf(character);
	return (
		<Touchable
			accessibilityLabel={`${name}, ${classLine(character)}, ${character.health} de ${max} pontos de vida`}
			onPress={() => nav.navigate("Sheet", { id: character.id })}
			style={styles.hero}
		>
			<CharacterBackdrop character={character} />
			<View style={styles.heroGap} />
			<View style={styles.rowText}>
				<Text numberOfLines={1} style={text.strong}>
					{name}
				</Text>
				<Text numberOfLines={1} style={[text.small, { color: ink(tone) }]}>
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
				renderItem={(item: Session, index) => (
					<SessionRow
						first={index === 0}
						last={index === found.length - 1}
						session={item}
					/>
				)}
				searching={search.trim() !== ""}
			/>
		</View>
	);
}

/** A campanha como linha do tempo: a mais recente vem acesa. */
function SessionRow({
	session,
	first,
	last,
}: {
	session: Session;
	first: boolean;
	last: boolean;
}) {
	const nav = useNav();
	const excerpt = session.summary || session.cliffhanger;
	return (
		<View style={styles.moment}>
			<View style={styles.rail}>
				<View style={[styles.line, first && styles.lineFirst]} />
				<View style={[styles.number, first && styles.numberOn]}>
					<Text
						allowFontScaling={false}
						style={[styles.numberText, first && styles.numberTextOn]}
					>
						{session.number}
					</Text>
				</View>
				<View style={[styles.lineRest, last && styles.lineNone]} />
			</View>
			<Touchable
				onPress={() =>
					nav.navigate("Detail", { kind: "session", id: session.id })
				}
				style={[styles.chapter, first && styles.chapterOn]}
			>
				{session.date ? <Text style={text.label}>{session.date}</Text> : null}
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={2}
					style={styles.chapterTitle}
				>
					{session.title || `Sessão ${session.number}`}
				</Text>
				<Text numberOfLines={first ? 4 : 2} style={text.small}>
					{excerpt || "Sem resumo"}
				</Text>
			</Touchable>
		</View>
	);
}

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
								<ArtTile
									art={kindArt[kind]}
									label={`${spec.plural}${count === null ? "" : `, ${count}`}`}
									onPress={() => nav.navigate("World", { kind })}
									tint={spec.tint}
								>
									<View style={styles.tileTop}>
										<View style={styles.tileIcon}>
											<Icon name={spec.icon} size={20} color={spec.tint} />
										</View>
										{count ? (
											<Text
												maxFontSizeMultiplier={1.2}
												style={styles.tileCount}
											>
												{count}
											</Text>
										) : null}
									</View>
									<View>
										<Text
											maxFontSizeMultiplier={1.2}
											numberOfLines={1}
											style={styles.tileTitle}
										>
											{spec.plural}
										</Text>
										<Text
											maxFontSizeMultiplier={1.2}
											numberOfLines={1}
											style={styles.tileLatest}
										>
											{latest[0] ?? (count === 0 ? "Nada ainda" : " ")}
										</Text>
									</View>
								</ArtTile>
							</Appear>
						);
					})}
				</View>
				<MenuRow
					detail="Quem é parente de quem"
					icon="RpgLineage"
					label="Árvore genealógica"
					onPress={() => nav.navigate("Family")}
				/>
				<MenuRow
					detail="O que o grupo busca e o que já achou"
					icon="RpgQuest"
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
				columns={kind === "item" ? 2 : 1}
				renderItem={(item) => (
					<WorldCard
						entity={item}
						kind={kind}
						onPress={() => nav.navigate("Detail", { kind, id: item.id })}
					/>
				)}
				searching={search.trim() !== ""}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	tools: { gap: 8, paddingHorizontal: gutter, paddingBottom: 6 },
	list: {
		flexGrow: 1,
		gap: 10,
		paddingHorizontal: gutter,
		paddingTop: 4,
		paddingBottom: 24,
	},
	columns: { gap: 10 },
	hero: {
		minHeight: 92,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingRight: 14,
		overflow: "hidden",
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	heroGap: { width: 104 },
	moment: { flexDirection: "row", gap: 12 },
	rail: { width: 40, alignItems: "center" },
	line: { width: 2, height: 14, backgroundColor: color.border },
	lineFirst: { backgroundColor: "transparent" },
	lineRest: {
		flex: 1,
		width: 2,
		marginBottom: -10,
		backgroundColor: color.border,
	},
	lineNone: { backgroundColor: "transparent" },
	chapter: {
		flex: 1,
		minWidth: 0,
		gap: 3,
		padding: 14,
		borderRadius: radius.lg,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	chapterOn: {
		borderColor: "hsla(256, 91%, 75%, 0.4)",
		backgroundColor: color.elevated,
	},
	chapterTitle: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 17,
		lineHeight: 23,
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
		width: 40,
		height: 40,
		borderRadius: 20,
		alignItems: "center",
		justifyContent: "center",
		borderWidth: 1.5,
		borderColor: color.border,
		backgroundColor: color.card,
	},
	numberOn: {
		borderColor: color.primary,
		backgroundColor: color.primaryStrong,
	},
	numberTextOn: { color: color.onPrimary },
	numberText: { color: color.primary, fontFamily: font.bold, fontSize: 15 },
	world: { paddingHorizontal: gutter, paddingBottom: 24 },
	grid: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 12,
		paddingTop: 4,
		paddingBottom: 10,
	},
	tileSlot: { flexBasis: "45%", flexGrow: 1 },
	tileTop: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	tileIcon: {
		width: 36,
		height: 36,
		borderRadius: 18,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "hsla(253, 25%, 6%, 0.72)",
	},
	tileTitle: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 18,
		lineHeight: 24,
	},
	tileLatest: {
		color: "hsl(250, 25%, 84%)",
		fontFamily: font.regular,
		fontSize: 13,
		lineHeight: 18,
	},
	tileCount: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 20,
		fontVariant: ["tabular-nums"],
	},
});
