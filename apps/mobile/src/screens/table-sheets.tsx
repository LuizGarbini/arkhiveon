import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { Image } from "expo-image";
import { useState } from "react";
import {
	FlatList,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { tryParseDiceFormula } from "@/lib/vtt/dice";
import {
	CHAT_MESSAGE_MAX,
	canSendChat,
	feedLineView,
	formatFeedTime,
	parseChatCommand,
	QUICK_DICE_FACES,
	rolledDice,
	rollHighlight,
} from "@/lib/vtt/feed-line";
import { findFreeCell } from "@/lib/vtt/grid-math";
import type { TableRollResult } from "@/lib/vtt/roll-store";
import { useCampaign } from "../campaign";
import { classLine, healthMax } from "../character";
import { useEntities, useMembers } from "../data";
import { Die } from "../dice";
import { DieShape } from "../die-shape";
import { type StackParams, useNav } from "../navigation";
import { CharacterAvatar } from "../portraits";
import {
	type FeedItem,
	fileUrl,
	sceneOrigin,
	sceneSize,
	useCombatActions,
	useFeed,
	useFeedActions,
	useFighters,
	useIsMine,
	usePublishScene,
	useScenes,
	useTableRole,
	useTokenActions,
	useTokens,
} from "../table";
import { color, font, gutter, radius, text, touch } from "../theme";
import {
	Avatar,
	Button,
	bump,
	Empty,
	IconButton,
	MenuRow,
	SearchField,
	SheetFrame,
	SkeletonRows,
	Touchable,
	tap,
	useToast,
} from "../ui";
import { locationArt } from "../world-art";

// ── Dados e conversa ─────────────────────────────────────────────────

/** "2d20 + 1d6 + 3" a partir dos dados tocados. */
function formulaOf(pool: ReadonlyMap<number, number>, modifier: number) {
	const dice = QUICK_DICE_FACES.flatMap((faces) => {
		const count = pool.get(faces) ?? 0;
		return count > 0 ? [`${count}d${faces}`] : [];
	}).join("+");
	if (!dice || modifier === 0) return dice;
	return `${dice}${modifier > 0 ? "+" : "-"}${Math.abs(modifier)}`;
}

export function TableDiceScreen({
	route,
}: {
	route: RouteProp<StackParams, "TableDice">;
}) {
	const { sceneId, characterId } = route.params;
	const toast = useToast();
	const { isGM } = useTableRole();
	const feed = useFeed();
	const actions = useFeedActions(sceneId);
	const [pool, setPool] = useState<ReadonlyMap<number, number>>(new Map());
	const [modifier, setModifier] = useState(0);
	const [secret, setSecret] = useState(false);
	const [busy, setBusy] = useState(false);
	const [last, setLast] = useState<TableRollResult | null>(null);
	const [message, setMessage] = useState("");
	const formula = formulaOf(pool, modifier);

	async function roll(wanted: string) {
		setBusy(true);
		try {
			const result = await actions.roll({
				formula: wanted,
				secret: secret && isGM,
				characterId,
			});
			setLast(result);
			if (rollHighlight(result.details)) bump();
			else tap();
		} catch (error) {
			toast.fail(error);
		} finally {
			setBusy(false);
		}
	}

	function send() {
		const command = parseChatCommand(message);
		if (command.kind === "invalid-roll") {
			toast.show("Use /r com uma fórmula, como /r 2d6+3.");
			return;
		}
		setMessage("");
		if (command.kind === "roll") void roll(command.formula);
		else
			void actions.say(command.text, characterId ?? null).catch((error) => {
				setMessage(message);
				toast.fail(error);
			});
	}

	return (
		<FlatList
			ListEmptyComponent={
				feed.isPending ? (
					<SkeletonRows count={3} />
				) : (
					<Text style={[text.small, styles.none]}>
						Nada rolado nesta sessão ainda.
					</Text>
				)
			}
			ListHeaderComponent={
				<View style={styles.roller}>
					<View style={styles.result}>
						{last ? (
							<Outcome key={last.rollId} result={last} />
						) : (
							<Text style={text.small}>
								Toque nos dados para montar a rolagem. Toda a mesa vê o
								resultado.
							</Text>
						)}
					</View>
					<View style={styles.dice}>
						{QUICK_DICE_FACES.map((faces) => {
							const count = pool.get(faces) ?? 0;
							return (
								<Touchable
									key={faces}
									accessibilityHint="Segure para tirar"
									accessibilityLabel={`d${faces}${count ? `, ${count} na rolagem` : ""}`}
									haptic
									onLongPress={() => {
										bump();
										setPool((old) => new Map(old).set(faces, 0));
									}}
									onPress={() =>
										setPool((old) =>
											new Map(old).set(
												faces,
												Math.min(20, (old.get(faces) ?? 0) + 1),
											),
										)
									}
									style={styles.die}
								>
									<View style={styles.dieShape}>
										<DieShape
											faces={faces}
											tint={count > 0 ? color.primary : color.mutedForeground}
										/>
										<Text
											allowFontScaling={false}
											style={[
												styles.dieLabel,
												faces === 4 && styles.dieLabelLow,
												count > 0 && styles.dieLabelOn,
											]}
										>
											{faces}
										</Text>
									</View>
									{count > 0 ? (
										<Animated.View
											key={count}
											entering={ZoomIn.springify().damping(14)}
											style={styles.dieCount}
										>
											<Text
												allowFontScaling={false}
												style={styles.dieCountText}
											>
												{count}
											</Text>
										</Animated.View>
									) : null}
								</Touchable>
							);
						})}
						<Touchable
							accessibilityLabel="Limpar a rolagem"
							disabled={!formula && modifier === 0}
							onPress={() => {
								setPool(new Map());
								setModifier(0);
							}}
							style={styles.die}
						>
							<Ionicons
								color={color.mutedForeground}
								name="refresh"
								size={18}
							/>
						</Touchable>
					</View>
					<View style={styles.row}>
						<View style={styles.modifier}>
							<IconButton
								icon="remove"
								label="Menos um no bônus"
								onPress={() => {
									tap();
									setModifier((value) => Math.max(-99, value - 1));
								}}
							/>
							<Text
								accessibilityLabel={`Bônus ${modifier}`}
								allowFontScaling={false}
								style={styles.modifierValue}
							>
								{modifier >= 0 ? `+${modifier}` : `−${-modifier}`}
							</Text>
							<IconButton
								icon="add"
								label="Mais um no bônus"
								onPress={() => {
									tap();
									setModifier((value) => Math.min(99, value + 1));
								}}
							/>
						</View>
						{isGM ? (
							<Pressable
								accessibilityLabel="Rolar em segredo"
								accessibilityRole="switch"
								accessibilityState={{ checked: secret }}
								onPress={() => {
									tap();
									setSecret(!secret);
								}}
								style={[styles.secret, secret && styles.secretOn]}
							>
								<Ionicons
									color={secret ? color.warning : color.mutedForeground}
									name={secret ? "eye-off" : "eye-outline"}
									size={20}
								/>
							</Pressable>
						) : null}
						<Button
							busy={busy}
							disabled={formula !== "" && !tryParseDiceFormula(formula)}
							label={formula ? `Rolar ${formula}` : "Rolar d20"}
							onPress={() =>
								void roll(formula || formulaOf(new Map([[20, 1]]), modifier))
							}
							style={styles.flex}
						/>
					</View>
					<View style={styles.chat}>
						<TextInput
							accessibilityLabel="Mensagem para a mesa"
							maxLength={CHAT_MESSAGE_MAX}
							onChangeText={setMessage}
							onSubmitEditing={() => canSendChat(message) && send()}
							placeholder="Escreva para a mesa"
							placeholderTextColor={color.mutedForeground}
							returnKeyType="send"
							style={styles.input}
							value={message}
						/>
						<IconButton
							disabled={!canSendChat(message)}
							icon="send"
							label="Enviar mensagem"
							onPress={send}
							tint={color.primary}
						/>
					</View>
				</View>
			}
			contentContainerStyle={styles.feed}
			data={feed.data ?? []}
			keyboardDismissMode="on-drag"
			keyboardShouldPersistTaps="handled"
			keyExtractor={(item) => item.entry.id}
			renderItem={({ item }) => <FeedRow item={item} />}
		/>
	);
}

/** O dado gira e mostra o total que veio do servidor. */
export function Outcome({ result }: { result: TableRollResult }) {
	const highlight = rollHighlight(result.details);
	const tint =
		highlight === "critical"
			? color.success
			: highlight === "fumble"
				? color.destructive
				: color.primary;
	return (
		<View
			accessibilityLabel={`Resultado ${result.total}`}
			accessibilityLiveRegion="polite"
			accessible
			style={styles.outcome}
		>
			<Die tint={tint} value={result.total} />
			<View style={styles.flex}>
				<Text numberOfLines={1} style={text.heading}>
					{highlight === "critical"
						? "20 natural!"
						: highlight === "fumble"
							? "1 natural"
							: result.details.formula}
				</Text>
				<Animated.View entering={FadeIn.delay(420)}>
					<DiceLine result={result} />
				</Animated.View>
			</View>
		</View>
	);
}

/** Cada dado rolado; o mais alto e o 1 ganham cor. */
function DiceLine({ result }: { result: TableRollResult }) {
	const { modifier } = result.details;
	return (
		<Text numberOfLines={2} style={styles.diceLine}>
			{rolledDice(result.details).map((die, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a ordem dos dados não muda.
				<Text key={index}>
					{index > 0 ? " + " : ""}
					<Text
						style={
							die.tone === "max"
								? styles.high
								: die.tone === "min"
									? styles.low
									: undefined
						}
					>
						{die.value}
					</Text>
				</Text>
			))}
			{modifier ? ` ${modifier > 0 ? "+" : "−"} ${Math.abs(modifier)}` : ""}
		</Text>
	);
}

function FeedRow({ item: { entry, result } }: { item: FeedItem }) {
	const { isGM } = useTableRole();
	const members = useMembers().data;
	const { items: characters } = useEntities("character");
	const character = characters.find((item) => item.id === entry.characterId);
	const author = members?.find((item) => item.user_id === entry.authorId);
	const name =
		character?.characterName || author?.display_name || "Alguém da mesa";
	const view = feedLineView(entry, result, isGM);
	const highlight = result ? rollHighlight(result.details) : null;
	return (
		<View style={styles.entry}>
			{character ? (
				<CharacterAvatar character={character} size={36} />
			) : (
				<Avatar name={name} round size={36} />
			)}
			<View style={styles.flex}>
				<Text numberOfLines={1} style={text.label}>
					{`${name} · ${formatFeedTime(entry.createdAt)}`}
				</Text>
				{view.kind === "chat" ? (
					<Text style={text.body}>{view.message}</Text>
				) : view.kind === "whisper" ? (
					<Text style={[text.body, styles.hush]}>
						{`Sussurro: ${view.message}`}
					</Text>
				) : view.kind === "secret" ? (
					<Text style={[text.body, styles.hush]}>{view.text}</Text>
				) : (
					<>
						<Text numberOfLines={1} style={text.body}>
							{entry.label || view.formula}
							{view.secret ? "  (segredo)" : ""}
						</Text>
						{result ? <DiceLine result={result} /> : null}
					</>
				)}
			</View>
			{view.kind === "roll" && view.total !== null ? (
				<Text
					allowFontScaling={false}
					style={[
						styles.total,
						highlight === "critical" && styles.totalHigh,
						highlight === "fumble" && styles.totalLow,
					]}
				>
					{view.total}
				</Text>
			) : null}
		</View>
	);
}

// ── Cenas e ferramentas ──────────────────────────────────────────────

export function TableMenuScreen({
	route,
}: {
	route: RouteProp<StackParams, "TableMenu">;
}) {
	const nav = useNav();
	const toast = useToast();
	const { active } = useCampaign();
	const { isGM, canManage } = useTableRole();
	const scenes = useScenes().data ?? [];
	const scene = scenes.find((item) => item.id === route.params.sceneId);
	const tokens = useTokens(route.params.sceneId).data ?? [];
	const fighters = useFighters(route.params.sceneId).data ?? [];
	const { items: characters } = useEntities("character");
	const publish = usePublishScene();
	const combat = useCombatActions(scene, fighters);
	const fighting = scene?.turn.round != null;

	const open = (sceneId: string) => {
		tap();
		nav.popTo("Table", { sceneId });
	};
	const run = (work: Promise<unknown>, done: string) => {
		nav.goBack();
		void work.then(() => toast.show(done), toast.fail);
	};

	return (
		<SheetFrame title={isGM ? "Cenas" : "Mesa"}>
			{isGM ? (
				<ScrollView style={styles.scenes}>
					{scenes.map((item) => (
						<View key={item.id} style={styles.scene}>
							<Touchable
								accessibilityLabel={`Abrir ${item.name}${item.isActive ? ", em jogo" : ""}`}
								accessibilityState={{ selected: item.id === scene?.id }}
								onPress={() => open(item.id)}
								style={styles.sceneName}
							>
								<Image
									accessible={false}
									contentFit="cover"
									source={
										item.mapImageUrl
											? { uri: fileUrl(item.mapImageUrl) ?? undefined }
											: locationArt(item)
									}
									style={[
										styles.thumb,
										item.id === scene?.id && styles.thumbOn,
									]}
								/>
								<Text numberOfLines={1} style={[text.strong, styles.flex]}>
									{item.name}
								</Text>
							</Touchable>
							{item.isActive ? (
								<Text style={styles.live}>Em jogo</Text>
							) : (
								<Touchable
									hitSlop={{ top: 4, bottom: 4 }}
									onPress={() =>
										void publish(item.id).then(() => {
											open(item.id);
											toast.show(`${item.name} está em jogo para todos.`);
										}, toast.fail)
									}
									style={styles.publish}
								>
									<Text style={styles.publishLabel}>Pôr em jogo</Text>
								</Touchable>
							)}
						</View>
					))}
				</ScrollView>
			) : null}
			<View>
				{canManage ? (
					<MenuRow
						detail={
							fighting
								? `Rodada ${scene?.turn.round}`
								: "Rola e ordena quem está no mapa"
						}
						icon={fighting ? "flag-outline" : "flash-outline"}
						label={fighting ? "Encerrar o combate" : "Começar o combate"}
						onPress={() =>
							fighting
								? run(combat.end(), "Combate encerrado.")
								: run(
										combat.start(
											tokens.filter((token) => token.layer === "token"),
											(token) => {
												const sheet = characters.find(
													(item) => item.id === token.characterId,
												);
												return sheet
													? {
															initiative: sheet.initiative,
															dexterity: sheet.dexterity,
														}
													: null;
											},
										),
										"Iniciativa rolada. Rodada 1!",
									)
						}
					/>
				) : null}
				<MenuRow
					detail={
						isGM
							? "Criar cenas, paredes, névoa e luz"
							: "Régua, desenhos e outras ferramentas"
					}
					external
					icon="desktop-outline"
					label="Abrir a mesa do site"
					onPress={() => {
						nav.goBack();
						if (active)
							nav.navigate("Web", {
								path: `/campaigns/${active.id}/vtt`,
								title: "Mesa",
								fullScreen: true,
							});
					}}
				/>
			</View>
		</SheetFrame>
	);
}

// ── Colocar peça ─────────────────────────────────────────────────────

export function TableAddScreen({
	route,
}: {
	route: RouteProp<StackParams, "TableAdd">;
}) {
	const { sceneId, x, y } = route.params;
	const nav = useNav();
	const toast = useToast();
	const isMine = useIsMine();
	const { canManage } = useTableRole();
	const scene = useScenes().data?.find((item) => item.id === sceneId);
	const tokens = useTokens(sceneId).data ?? [];
	const actions = useTokenActions(scene);
	const characters = useEntities("character");
	const npcs = useEntities("npc");
	const [search, setSearch] = useState("");
	if (!scene) return null;

	const inside = new Set(tokens.map((token) => token.characterId));
	const wanted = search.trim().toLocaleLowerCase("pt-BR");
	const rows = [
		...characters.items
			.filter((item) => !inside.has(item.id) && (canManage || isMine(item.id)))
			.map((item) => ({
				key: item.id,
				name: item.characterName,
				detail: classLine(item),
				picture: <CharacterAvatar character={item} size={44} />,
				source: { characterId: item.id },
				avatarUrl: item.imageUrl,
				hp:
					item.system === "ordem"
						? { current: item.health || 0, max: healthMax(item) }
						: null,
			})),
		// Monstros podem repetir: três goblins são três peças.
		...(canManage ? npcs.items : []).map((item) => ({
			key: item.id,
			name: item.name,
			detail: [item.role, item.race].filter(Boolean).join(" · ") || "NPC",
			picture: (
				<Avatar
					icon="skull"
					name={item.name}
					round
					size={44}
					uri={item.imageUrl}
				/>
			),
			source: { npcId: item.id },
			avatarUrl: item.imageUrl ?? "",
			hp: { current: 20, max: 20 },
		})),
	].filter((row) => row.name.toLocaleLowerCase("pt-BR").includes(wanted));

	const place = (row: (typeof rows)[number]) => {
		const at = findFreeCell({ x, y }, tokens, {
			gridType: scene.gridType,
			gridSize: scene.gridSize,
			bounds: sceneSize(scene),
			origin: sceneOrigin(scene),
		});
		nav.goBack();
		void actions
			.place(
				row.source,
				{
					name: row.name,
					avatarUrl: /^https?:\/\//.test(row.avatarUrl) ? row.avatarUrl : null,
					hp: row.hp,
				},
				at,
				canManage,
			)
			.then(() => toast.show(`${row.name} entrou no mapa.`), toast.fail);
	};

	return (
		<FlatList
			ListEmptyComponent={
				characters.isPending ? (
					<SkeletonRows count={4} />
				) : (
					<Empty
						icon="people-outline"
						message={
							wanted
								? "Tente outro nome."
								: "Seu personagem já está no mapa, ou você ainda não tem uma ficha nesta campanha."
						}
						title={wanted ? "Ninguém com esse nome" : "Nada para colocar"}
					/>
				)
			}
			ListHeaderComponent={
				<View style={styles.addTop}>
					<Text accessibilityRole="header" style={text.heading}>
						Colocar no mapa
					</Text>
					{canManage ? (
						<SearchField
							onChange={setSearch}
							placeholder="Procurar personagem ou NPC"
							value={search}
						/>
					) : null}
				</View>
			}
			contentContainerStyle={styles.feed}
			data={rows}
			keyboardShouldPersistTaps="handled"
			keyExtractor={(row) => row.key}
			renderItem={({ item }) => (
				<Touchable haptic onPress={() => place(item)} style={styles.add}>
					{item.picture}
					<View style={styles.flex}>
						<Text numberOfLines={1} style={text.strong}>
							{item.name}
						</Text>
						<Text numberOfLines={1} style={text.small}>
							{item.detail}
						</Text>
					</View>
					<Ionicons color={color.primary} name="add-circle" size={24} />
				</Touchable>
			)}
		/>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	feed: { paddingHorizontal: gutter, paddingTop: 24, paddingBottom: 40 },
	none: { paddingVertical: 20, textAlign: "center" },
	roller: { gap: 12, paddingBottom: 10 },
	result: { minHeight: 72, justifyContent: "center" },
	outcome: { flexDirection: "row", alignItems: "center", gap: 14 },
	dice: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	die: {
		flexBasis: "22%",
		flexGrow: 1,
		height: 64,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
	},
	dieShape: {
		width: 56,
		height: 56,
		alignItems: "center",
		justifyContent: "center",
	},
	dieLabel: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 16,
	},
	// No triângulo, o centro do desenho fica mais embaixo.
	dieLabelLow: { paddingTop: 12 },
	dieCount: {
		position: "absolute",
		top: 0,
		right: 6,
		minWidth: 22,
		height: 22,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 5,
		borderRadius: radius.pill,
		backgroundColor: color.primaryStrong,
	},
	dieCountText: {
		color: color.onPrimary,
		fontFamily: font.bold,
		fontSize: 12,
	},
	dieLabelOn: { color: color.primary },
	row: { flexDirection: "row", alignItems: "center", gap: 8 },
	modifier: {
		flexDirection: "row",
		alignItems: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	modifierValue: {
		...text.number,
		minWidth: 36,
		fontSize: 17,
		textAlign: "center",
	},
	secret: {
		width: 48,
		height: 48,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	secretOn: { backgroundColor: color.warningMuted },
	chat: {
		flexDirection: "row",
		alignItems: "center",
		borderRadius: radius.md,
		backgroundColor: color.elevated,
	},
	input: {
		flex: 1,
		height: touch + 2,
		paddingHorizontal: 14,
		color: color.foreground,
		fontFamily: font.regular,
		fontSize: 16,
	},
	entry: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: color.border,
	},
	diceLine: { ...text.small, fontVariant: ["tabular-nums"] },
	high: { color: color.success, fontFamily: font.bold },
	low: { color: color.destructive, fontFamily: font.bold },
	hush: { color: color.mutedForeground },
	total: {
		...text.number,
		minWidth: 46,
		overflow: "hidden",
		paddingVertical: 6,
		paddingHorizontal: 8,
		borderRadius: radius.sm,
		backgroundColor: color.primaryMuted,
		textAlign: "center",
		color: color.primary,
	},
	totalHigh: { color: color.success, backgroundColor: color.successMuted },
	totalLow: {
		color: color.destructive,
		backgroundColor: color.destructiveMuted,
	},
	scenes: { maxHeight: 300 },
	scene: {
		minHeight: 64,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	sceneName: {
		flex: 1,
		minHeight: 64,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
	thumb: {
		width: 76,
		height: 48,
		borderRadius: radius.sm,
		borderWidth: 1,
		borderColor: color.border,
		backgroundColor: color.elevated,
	},
	thumbOn: { borderColor: color.primary },
	live: { color: color.success, fontFamily: font.semibold, fontSize: 13 },
	publish: {
		minHeight: 36,
		justifyContent: "center",
		paddingHorizontal: 12,
		borderRadius: radius.pill,
		backgroundColor: color.primaryMuted,
	},
	publishLabel: {
		color: color.primary,
		fontFamily: font.semibold,
		fontSize: 13,
	},
	addTop: { gap: 12, paddingBottom: 8 },
	add: {
		minHeight: 64,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
	},
});
