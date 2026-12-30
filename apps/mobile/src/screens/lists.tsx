import type { RouteProp } from "@react-navigation/native";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Character, Session } from "@/lib/store/types";
import { useCampaign } from "../campaign";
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
import { PersonRow } from "../person-row";
import { useUserId } from "../session";
import { color, font, gutter, text } from "../theme";
import {
	Appear,
	Empty,
	Failure,
	IconButton,
	MenuRow,
	ScreenHeader,
	SearchField,
	Segments,
	SkeletonRows,
	Touchable,
	usePull,
} from "../ui";
import { WorldCard } from "./world-cards";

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
	gap,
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
	/** Espaço entre as linhas; com divisória, nenhum. */
	gap: number;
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
			contentContainerStyle={[styles.list, { gap }]}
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
					<IconButton filled icon="add" label="Nova ficha" onPress={create} />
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
				gap={0}
				kind="character"
				query={query}
				renderItem={(item: Character) => <PersonRow character={item} />}
				searching={search.trim() !== ""}
			/>
		</View>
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
					<IconButton filled icon="add" label="Nova sessão" onPress={create} />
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
				gap={0}
				kind="session"
				query={query}
				renderItem={(item: Session, index) => (
					<SessionRow first={index === 0} session={item} />
				)}
				searching={search.trim() !== ""}
			/>
		</View>
	);
}

/** A campanha capítulo a capítulo, do mais novo para o mais velho. */
function SessionRow({ session, first }: { session: Session; first: boolean }) {
	const nav = useNav();
	const excerpt = session.summary || session.cliffhanger;
	return (
		<Touchable
			accessibilityLabel={`Sessão ${session.number}: ${session.title || "sem título"}`}
			onPress={() =>
				nav.navigate("Detail", { kind: "session", id: session.id })
			}
			style={styles.chapter}
		>
			<Text
				adjustsFontSizeToFit
				allowFontScaling={false}
				numberOfLines={1}
				style={[styles.number, first && styles.numberOn]}
			>
				{session.number}
			</Text>
			<View style={styles.chapterText}>
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={2}
					style={styles.chapterTitle}
				>
					{session.title || `Sessão ${session.number}`}
				</Text>
				{excerpt ? (
					<Text numberOfLines={first ? 4 : 2} style={text.small}>
						{excerpt}
					</Text>
				) : null}
				{session.date ? <Text style={text.label}>{session.date}</Text> : null}
			</View>
		</Touchable>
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
				{worldKinds.map((kind) => {
					const { count, latest } = overview[kind];
					return (
						<KindRow
							count={count}
							key={kind}
							kind={kind}
							latest={latest[0] ?? (count === 0 ? "Nada ainda" : undefined)}
							onPress={() => nav.navigate("World", { kind })}
						/>
					);
				})}
				<View style={styles.apart} />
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

/** Como no site: o que é, o mais recente e quantos há. */
function KindRow({
	kind,
	count,
	latest,
	onPress,
}: {
	kind: WorldKind;
	count: number | null;
	latest?: string;
	onPress: () => void;
}) {
	const { icon, plural } = kinds[kind];
	return (
		<Touchable
			accessibilityLabel={`${plural}${count === null ? "" : `, ${count}`}`}
			onPress={onPress}
			style={styles.kind}
		>
			<Icon color={color.foreground} name={icon} size={24} />
			<View style={styles.flex}>
				<Text numberOfLines={1} style={text.heading}>
					{plural}
				</Text>
				{latest ? (
					<Text numberOfLines={1} style={text.small}>
						{latest}
					</Text>
				) : null}
			</View>
			{count ? (
				<Text maxFontSizeMultiplier={1.2} style={styles.kindCount}>
					{count}
				</Text>
			) : null}
			<Icon color={color.mutedForeground} name="chevron-forward" size={16} />
		</Touchable>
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
					<IconButton icon="add" label={spec.create} onPress={create} />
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
				gap={0}
				kind={kind}
				query={query}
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
		paddingHorizontal: gutter,
		paddingTop: 4,
		paddingBottom: 24,
	},
	columns: { gap: 10 },
	chapter: {
		flexDirection: "row",
		gap: 14,
		paddingVertical: 16,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	chapterText: { flex: 1, minWidth: 0, gap: 4 },
	number: {
		width: 46,
		color: color.mutedForeground,
		fontFamily: font.bold,
		fontSize: 32,
		lineHeight: 36,
		letterSpacing: -1.4,
		fontVariant: ["tabular-nums"],
	},
	numberOn: { color: color.foreground },
	chapterTitle: {
		color: color.foreground,
		fontFamily: font.display,
		fontSize: 17,
		lineHeight: 23,
	},
	world: { paddingHorizontal: gutter, paddingBottom: 24 },
	apart: { height: 18 },
	kind: {
		minHeight: 68,
		flexDirection: "row",
		alignItems: "center",
		gap: 16,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	kindCount: { ...text.number, fontSize: 18 },
});
