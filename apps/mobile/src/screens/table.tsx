import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
	FadeIn,
	FadeInDown,
	FadeOut,
	FadeOutDown,
	LinearTransition,
	ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Character, Npc } from "@/lib/store/types";
import { playerTurnView, turnRingTokenId } from "@/lib/vtt/combat";
import type { DragMove } from "@/lib/vtt/drag-broadcast";
import { doorRevealed } from "@/lib/vtt/explored";
import { feedLineView } from "@/lib/vtt/feed-line";
import type { Point } from "@/lib/vtt/grid-math";
import { visibleTokenIds } from "@/lib/vtt/token-motion";
import { moveBlocked } from "@/lib/vtt/token-step";
import type { VTTToken } from "@/lib/vtt/types";
import { isVisionToken } from "@/lib/vtt/vision";
import {
	doorWithinReach,
	isOpenable,
	movementBlockingWalls,
} from "@/lib/vtt/walls";
import { useCampaign } from "../campaign";
import { healthMax } from "../character";
import { conditionLook } from "../conditions";
import { useEntities, useMembers } from "../data";
import { Icon } from "../icon";
import { type StackParams, useNav } from "../navigation";
import { classArt } from "../portraits";
import {
	cellOf,
	fileUrl,
	type TableScene,
	underFog,
	useCombatActions,
	useExplored,
	useFeed,
	useIsMine,
	useRoom,
	useScenes,
	useSight,
	useTable,
	useTableRole,
	useTokenActions,
} from "../table";
import { type MapControls, TableMap, type TokenLook } from "../table-map";
import { color, font, gutter, radius, text, touch } from "../theme";
import {
	Avatar,
	Button,
	callAttention,
	Empty,
	Failure,
	HpBar,
	IconButton,
	Loading,
	ScreenHeader,
	Touchable,
	useToast,
} from "../ui";

/** A mesa: mapa, peças e dados, direto no app. */
export function TableScreen({
	route,
}: {
	route: RouteProp<StackParams, "Table">;
}) {
	const nav = useNav();
	const { active } = useCampaign();
	const { isGM } = useTableRole();
	const scenes = useScenes();
	const list = scenes.data ?? [];
	const scene =
		(isGM && list.find((item) => item.id === route.params?.sceneId)) ||
		list.find((item) => item.isActive) ||
		list[0];
	if (scene && active) return <Room key={scene.id} scene={scene} />;
	return (
		<View style={styles.screen}>
			<ScreenHeader onBack={() => nav.goBack()} title="Mesa" />
			{scenes.isPending ? (
				<Loading label="Abrindo a mesa" />
			) : scenes.isError ? (
				<Failure error={scenes.error} onRetry={() => void scenes.refetch()} />
			) : (
				<Empty
					action={isGM ? "Criar no site" : undefined}
					icon="map-outline"
					message={
						isGM
							? "A cena guarda o mapa e as peças. Crie a primeira no site e ela aparece aqui na hora."
							: "Quando o mestre puser uma cena em jogo, o mapa aparece aqui sozinho."
					}
					onAction={() =>
						active &&
						nav.navigate("Web", {
							path: `/campaigns/${active.id}/vtt`,
							title: "Mesa",
							fullScreen: true,
						})
					}
					title={isGM ? "Nenhuma cena ainda" : "O mapa ainda não foi aberto"}
				/>
			)}
		</View>
	);
}

function Room({ scene }: { scene: TableScene }) {
	const nav = useNav();
	const toast = useToast();
	const insets = useSafeAreaInsets();
	const isMine = useIsMine();
	const { isGM, canManage } = useTableRole();
	const { items: characters, isPending } = useEntities("character");
	const { items: npcs } = useEntities("npc");
	const table = useTable(scene);
	const { tokens, space, canControl } = table;
	const actions = useTokenActions(scene);
	const map = useRef<MapControls>(null);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [mapFailed, setMapFailed] = useState(false);
	const [mapTry, setMapTry] = useState(0);
	const onMapFail = useCallback(() => setMapFailed(true), []);

	const { on, walls, sources, sights } = useSight(
		scene,
		tokens,
		space,
		characters,
	);
	const saves = useCallback(
		(id: string) =>
			tokens.some((token) => token.id === id && canControl(token)),
		[canControl, tokens],
	);

	const visible = useMemo(() => {
		const ids = new Set(
			visibleTokenIds(tokens, isGM, scene, { sources, walls }).split("|"),
		);
		return tokens.filter(
			(token) =>
				ids.has(token.id) &&
				(isGM || canControl(token) || !underFog(token, scene, space.fog)),
		);
	}, [canControl, isGM, scene, sources, space.fog, tokens, walls]);

	const room = useRoom(
		scene,
		(moves) => {
			// O monstro só anda na tela do jogador depois de solto: no meio do
			// caminho ele pode estar passando por onde ninguém vê.
			const shown = moves.filter((move) =>
				visible.some(
					(token) =>
						token.id === move.tokenId && (isGM || !on || isVisionToken(token)),
				),
			);
			if (shown.length > 0) map.current?.live(shown);
		},
		(event, payload) => explored.receive(event, payload),
	);
	const explored = useExplored(scene, on, sights, saves, room.send);

	// biome-ignore lint/correctness/useExhaustiveDependencies: explored.runs muda junto com a memória.
	const doors = useMemo(
		() =>
			space.walls.filter(
				(wall) =>
					isOpenable(wall) &&
					(isGM ||
						(on
							? doorRevealed(wall, explored.grid)
							: !underFog(
									{ x: (wall.x1 + wall.x2) / 2, y: (wall.y1 + wall.y2) / 2 },
									scene,
									space.fog,
								))),
			),
		[explored.grid, explored.runs, isGM, on, scene, space],
	);

	const looks = useMemo(() => {
		const sheets = new Map(characters.map((item) => [item.id, item]));
		const people = new Map(npcs.map((item) => [item.id, item]));
		return new Map(
			visible.map((token) => [
				token.id,
				lookOf(
					token,
					sheets.get(token.characterId ?? ""),
					people.get(token.npcId ?? ""),
					canControl(token),
					canManage,
				),
			]),
		);
	}, [canControl, canManage, characters, npcs, visible]);

	const blockers = useMemo(
		() => movementBlockingWalls(space.walls),
		[space.walls],
	);
	const mine = tokens.filter(
		(token) => canControl(token) && (!canManage || isMine(token.characterId)),
	);
	const hero = isGM ? undefined : mine[0];
	const shownIds = new Set(visible.map((token) => token.id));
	const turnToken = turnRingTokenId(scene.turn, table.fighters, shownIds, isGM);
	const selected = visible.find((token) => token.id === selectedId);
	const called = mine.find((token) => token.id === turnToken);

	if (table.error && !table.ready)
		return (
			<View style={styles.screen}>
				<ScreenHeader onBack={() => nav.goBack()} title="Mesa" />
				<Failure error={table.error} onRetry={table.retry} />
			</View>
		);
	// Antes de ter tudo, nada do mapa aparece: a névoa poderia chegar depois dele.
	if (!table.ready || isPending)
		return (
			<View style={styles.screen}>
				<ScreenHeader onBack={() => nav.goBack()} title={scene.name} />
				<Loading label="Arrumando a mesa" />
			</View>
		);

	const onMove = (id: string, to: Point, rotation: number | null) => {
		const token = tokens.find((item) => item.id === id);
		if (!token || (token.x === to.x && token.y === to.y)) {
			return;
		}
		void actions.move(token, to, rotation).catch(toast.fail);
	};
	const onLive = (move: DragMove) => {
		const token = tokens.find((item) => item.id === move.tokenId);
		if (token)
			room.send("token_drag", move, token.isHidden || token.layer === "gm");
	};
	const onDoor = (id: string) => {
		const door = space.walls.find((wall) => wall.id === id);
		if (!door) return;
		if (!isGM && !doorWithinReach(door, mine, cellOf(scene))) {
			toast.show(
				door.kind === "window"
					? "Chegue mais perto da janela para mexer nela."
					: "Chegue mais perto da porta para abrir.",
			);
			return;
		}
		void actions.toggleDoor(door).catch(toast.fail);
	};

	return (
		<View style={styles.screen}>
			{called ? (
				<YourTurn
					key={`${scene.turn.round}-${scene.turn.turnId}`}
					name={called.name}
				/>
			) : null}
			<TableMap
				ref={map}
				blocked={(from, to) => moveBlocked(from, to, blockers, isGM)}
				doors={doors}
				explored={explored.runs}
				fog={space.fog}
				insets={{ top: insets.top + 56, bottom: insets.bottom + 72 }}
				isGM={isGM}
				looks={looks}
				mapTry={mapTry}
				mapUrl={fileUrl(scene.mapImageUrl)}
				onMapFail={onMapFail}
				onDoor={onDoor}
				onLive={onLive}
				onMove={onMove}
				onSelect={setSelectedId}
				scene={scene}
				selectedId={selected?.id ?? null}
				sights={sights}
				frame={visible}
				start={hero ?? null}
				tokens={visible}
				turnId={turnToken}
			/>

			<View
				pointerEvents="box-none"
				style={[styles.top, { paddingTop: insets.top + 6 }]}
			>
				<View pointerEvents="box-none" style={styles.bar}>
					<View style={styles.round}>
						<IconButton
							icon="chevron-back"
							label="Sair da mesa"
							onPress={() => nav.goBack()}
						/>
					</View>
					<View style={styles.name}>
						<Text
							accessibilityRole="header"
							maxFontSizeMultiplier={1.2}
							numberOfLines={1}
							style={text.strong}
						>
							{scene.name}
						</Text>
						{isGM && !scene.isActive ? (
							<Text
								maxFontSizeMultiplier={1.1}
								numberOfLines={1}
								style={styles.warn}
							>
								Só você vê esta cena
							</Text>
						) : null}
					</View>
					<View style={styles.round}>
						<IconButton
							icon={isGM ? "layers-outline" : "ellipsis-horizontal"}
							label={isGM ? "Cenas e ferramentas" : "Mais opções"}
							onPress={() => nav.navigate("TableMenu", { sceneId: scene.id })}
						/>
					</View>
				</View>
				{scene.turn.round === null ? null : (
					<Turns
						called={called}
						fighters={table.fighters}
						looks={looks}
						onPick={(token) => {
							setSelectedId(token.id);
							map.current?.focus(token);
						}}
						scene={scene}
						tokens={visible}
					/>
				)}
				{mapFailed ? (
					<Touchable
						onPress={() => {
							setMapFailed(false);
							setMapTry((count) => count + 1);
						}}
						style={styles.mapFail}
					>
						<Ionicons color={color.warning} name="map-outline" size={17} />
						<Text maxFontSizeMultiplier={1.2} style={styles.lastText}>
							O mapa não carregou
						</Text>
						<Text maxFontSizeMultiplier={1.2} style={styles.again}>
							Tentar de novo
						</Text>
					</Touchable>
				) : null}
				<LastRoll
					onPress={() =>
						nav.navigate("TableDice", {
							sceneId: scene.id,
							characterId: hero?.characterId ?? undefined,
						})
					}
				/>
			</View>

			<View
				pointerEvents="box-none"
				style={[styles.bottom, { paddingBottom: insets.bottom + 8 }]}
			>
				{selected ? (
					<TokenCard
						key={selected.id}
						canControl={canControl(selected)}
						canManage={canManage}
						character={characters.find(
							(item) => item.id === selected.characterId,
						)}
						look={looks.get(selected.id)}
						onClose={() => setSelectedId(null)}
						scene={scene}
						token={selected}
					/>
				) : null}
				<View pointerEvents="box-none" style={styles.dock}>
					<View style={styles.round}>
						<IconButton
							icon={hero ? "locate" : "scan-outline"}
							label={hero ? "Ir até o meu personagem" : "Ver o mapa inteiro"}
							onPress={() =>
								hero ? map.current?.focus(hero) : map.current?.fit()
							}
						/>
					</View>
					<Button
						icon="dice"
						label="Rolar dados"
						onPress={() =>
							nav.navigate("TableDice", {
								sceneId: scene.id,
								characterId: hero?.characterId ?? undefined,
							})
						}
						style={styles.roll}
					/>
					{canManage || mine.length === 0 ? (
						<View style={styles.round}>
							<IconButton
								icon="person-add-outline"
								label="Colocar uma peça no mapa"
								onPress={() => {
									const at = map.current?.center() ?? { x: 0, y: 0 };
									nav.navigate("TableAdd", { sceneId: scene.id, ...at });
								}}
							/>
						</View>
					) : (
						<View style={styles.round}>
							<IconButton
								icon="scan-outline"
								label="Ver o mapa inteiro"
								onPress={() => map.current?.fit()}
							/>
						</View>
					)}
				</View>
			</View>
		</View>
	);
}

function lookOf(
	token: VTTToken,
	character: Character | undefined,
	npc: Npc | undefined,
	mine: boolean,
	canManage: boolean,
): TokenLook {
	const url = fileUrl(
		(character?.imageUrl.startsWith("/presets/") ? "" : character?.imageUrl) ||
			npc?.imageUrl ||
			token.avatarUrl,
	);
	const person = Boolean(token.characterId) || token.controlledBy.length > 0;
	// Em Ordem Paranormal a vida da mesa fica na peça, como no site.
	const sheetHp = character && character.system !== "ordem";
	const hp = sheetHp
		? { current: character.health || 0, max: healthMax(character) }
		: token.hpMax
			? { current: token.hpCurrent ?? 0, max: token.hpMax }
			: null;
	return {
		photo: url
			? { uri: url }
			: character
				? classArt(character.class ?? "", character.imageUrl)
				: null,
		tint: person
			? mine && !canManage
				? color.primary
				: color.info
			: color.destructive,
		hp,
		movable: mine && !token.isLocked,
	};
}

// ── Peça escolhida ───────────────────────────────────────────────────

function TokenCard({
	scene,
	token,
	look,
	character,
	canControl,
	canManage,
	onClose,
}: {
	scene: TableScene;
	token: VTTToken;
	look: TokenLook | undefined;
	character: Character | undefined;
	canControl: boolean;
	canManage: boolean;
	onClose: () => void;
}) {
	const nav = useNav();
	const toast = useToast();
	const actions = useTokenActions(scene);
	const hp = look?.hp;
	const sheetHp = character && character.system !== "ordem";
	const photo = look?.photo;
	return (
		<Animated.View
			entering={FadeInDown.springify().damping(20).stiffness(260)}
			exiting={FadeOutDown.duration(140)}
			style={styles.card}
		>
			<View style={styles.cardTop}>
				<Avatar
					fallback={photo ?? undefined}
					name={token.name}
					size={46}
					tint={look?.tint}
				/>
				<View style={styles.flex}>
					<Text numberOfLines={1} style={text.heading}>
						{token.name}
					</Text>
					{hp && canControl ? (
						<View style={styles.hp}>
							<Text maxFontSizeMultiplier={1.2} style={styles.hpText}>
								{hp.current}
								<Text style={styles.hpMax}>{` / ${hp.max} PV`}</Text>
							</Text>
							<View style={styles.flex}>
								<HpBar current={hp.current} max={hp.max} />
							</View>
						</View>
					) : hp ? (
						<HpBar current={hp.current} max={hp.max} />
					) : null}
				</View>
				<IconButton icon="close" label="Fechar" onPress={onClose} />
			</View>
			{token.conditions.length > 0 || canControl ? (
				<Touchable
					accessibilityLabel={`Condições: ${
						token.conditions.map((id) => conditionLook(id).label).join(", ") ||
						"nenhuma"
					}`}
					disabled={!canControl}
					onPress={() =>
						nav.navigate("Conditions", {
							tokenId: token.id,
							sceneId: scene.id,
						})
					}
					style={styles.conditions}
				>
					{token.conditions.map((id) => {
						const { label, icon, tint, soft } = conditionLook(id);
						return (
							<View
								key={id}
								style={[styles.condition, { backgroundColor: soft }]}
							>
								<Icon color={tint} name={icon} size={14} />
								<Text
									maxFontSizeMultiplier={1.2}
									style={[styles.conditionText, { color: tint }]}
								>
									{label}
								</Text>
							</View>
						);
					})}
					{canControl ? (
						<View style={[styles.condition, styles.conditionAdd]}>
							<Icon
								color={color.mutedForeground}
								name={token.conditions.length > 0 ? "create-outline" : "add"}
								size={14}
							/>
							<Text maxFontSizeMultiplier={1.2} style={styles.conditionText}>
								{token.conditions.length > 0 ? "Mudar" : "Condição"}
							</Text>
						</View>
					) : null}
				</Touchable>
			) : null}
			{canControl || character ? (
				<View style={styles.actions}>
					{canControl && hp ? (
						<Button
							icon="heart"
							label="Vida"
							onPress={() =>
								nav.navigate(
									"Hp",
									sheetHp
										? { id: character.id }
										: { tokenId: token.id, sceneId: scene.id },
								)
							}
							style={styles.flex}
							variant="soft"
						/>
					) : null}
					{character ? (
						<Button
							icon="document-text-outline"
							label="Ficha"
							onPress={() => nav.navigate("Sheet", { id: character.id })}
							style={styles.flex}
							variant="ghost"
						/>
					) : null}
					{canManage ? (
						<>
							<IconButton
								filled
								icon={token.isHidden ? "eye-off" : "eye-outline"}
								label={
									token.isHidden
										? "Mostrar para os jogadores"
										: "Esconder dos jogadores"
								}
								onPress={() =>
									void actions
										.update(token, { isHidden: !token.isHidden })
										.then(
											() =>
												toast.show(
													token.isHidden
														? `${token.name} apareceu para todos.`
														: `Só o mestre vê ${token.name}.`,
												),
											toast.fail,
										)
								}
							/>
							<IconButton
								filled
								icon="trash-outline"
								label="Tirar do mapa"
								onPress={() =>
									Alert.alert(
										`Tirar ${token.name} do mapa?`,
										character
											? "A ficha continua na campanha."
											: "A vida e as condições desta peça se perdem.",
										[
											{ text: "Cancelar", style: "cancel" },
											{
												text: "Tirar",
												style: "destructive",
												onPress: () => {
													onClose();
													void actions
														.remove(token)
														.then(
															() => toast.show(`${token.name} saiu do mapa.`),
															toast.fail,
														);
												},
											},
										],
									)
								}
								tint={color.destructive}
							/>
						</>
					) : null}
				</View>
			) : null}
		</Animated.View>
	);
}

// ── Iniciativa ───────────────────────────────────────────────────────

/**
 * Existe só enquanto é a vez da pessoa: ao aparecer, vibra. Se ela estiver na
 * ficha ou nos dados, avisa por escrito também.
 */
function YourTurn({ name }: { name: string }) {
	const nav = useNav();
	const toast = useToast();
	// biome-ignore lint/correctness/useExhaustiveDependencies: uma vez por turno.
	useEffect(() => {
		callAttention();
		if (!nav.isFocused()) toast.show(`Sua vez! ${name} joga agora.`);
	}, []);
	return null;
}

function Turns({
	scene,
	called,
	fighters,
	tokens,
	looks,
	onPick,
}: {
	scene: TableScene;
	/** A peça da própria pessoa, quando é a vez dela. */
	called: VTTToken | undefined;
	fighters: ReturnType<typeof useTable>["fighters"];
	tokens: readonly VTTToken[];
	looks: ReadonlyMap<string, TokenLook>;
	onPick: (token: VTTToken) => void;
}) {
	const toast = useToast();
	const { isGM, canManage } = useTableRole();
	const combat = useCombatActions(scene, fighters);
	const byId = new Map(tokens.map((token) => [token.id, token]));
	const view = playerTurnView(scene.turn, fighters, new Set(byId.keys()));
	const turnToken = view.kind === "turn" ? byId.get(view.tokenId) : undefined;
	// Quem o jogador não vê não aparece na fila nem ganha nome na vez.
	const line = fighters.flatMap((fighter) => {
		const token = byId.get(fighter.tokenId);
		return token ? [{ fighter, token }] : [];
	});
	return (
		<Animated.View
			entering={FadeIn}
			exiting={FadeOut}
			layout={LinearTransition.duration(200)}
			style={[styles.turns, called && styles.turnsOn]}
		>
			<View style={styles.turnsTop}>
				{called ? (
					<>
						<Animated.View
							entering={ZoomIn.springify().damping(14).stiffness(220)}
							style={styles.flex}
						>
							<Text
								accessibilityLiveRegion="assertive"
								maxFontSizeMultiplier={1.2}
								style={styles.calledText}
							>
								Sua vez!
							</Text>
						</Animated.View>
						<Text maxFontSizeMultiplier={1.2} style={text.label}>
							{`Rodada ${scene.turn.round}`}
						</Text>
					</>
				) : (
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={[text.label, styles.flex]}
					>
						{`Rodada ${scene.turn.round} · `}
						<Text style={styles.turnName}>
							{turnToken
								? `Vez de ${turnToken.name}`
								: isGM
									? "Escolha a vez"
									: "Vez do mestre"}
						</Text>
					</Text>
				)}
				{canManage ? (
					<Touchable
						haptic
						hitSlop={{ top: 8, bottom: 8 }}
						onPress={() => void combat.next().catch(toast.fail)}
						style={styles.next}
					>
						<Text maxFontSizeMultiplier={1.1} style={styles.nextLabel}>
							Próximo
						</Text>
						<Ionicons
							color={color.primary}
							name="play-skip-forward"
							size={14}
						/>
					</Touchable>
				) : null}
			</View>
			<ScrollView
				contentContainerStyle={styles.queue}
				horizontal
				showsHorizontalScrollIndicator={false}
			>
				{line.map(({ fighter, token }) => {
					const on = fighter.id === scene.turn.turnId;
					return (
						<Animated.View key={fighter.id} layout={LinearTransition}>
							<Touchable
								accessibilityLabel={`${token.name}${on ? ", na vez" : ""}`}
								onPress={() => onPick(token)}
								style={[styles.fighter, on && styles.fighterOn]}
							>
								<Avatar
									fallback={looks.get(token.id)?.photo ?? undefined}
									name={token.name}
									size={34}
									tint={looks.get(token.id)?.tint}
								/>
							</Touchable>
						</Animated.View>
					);
				})}
			</ScrollView>
		</Animated.View>
	);
}

// ── Última rolagem ───────────────────────────────────────────────────

/** A rolagem mais nova da mesa, de quem quer que seja. Toque abre todas. */
function LastRoll({ onPress }: { onPress: () => void }) {
	const { isGM } = useTableRole();
	const feed = useFeed();
	const members = useMembers().data;
	const { items: characters } = useEntities("character");
	const item = feed.data?.[0];
	if (!item) return null;
	const { entry, result } = item;
	const view = feedLineView(entry, result, isGM);
	const who =
		characters.find((character) => character.id === entry.characterId)
			?.characterName ||
		members?.find((member) => member.user_id === entry.authorId)
			?.display_name ||
		"Alguém";
	return (
		<Animated.View
			key={entry.id}
			entering={FadeInDown.springify().damping(18).stiffness(240)}
			exiting={FadeOut.duration(120)}
		>
			<Touchable onPress={onPress} style={styles.last}>
				<Ionicons
					color={color.primary}
					name={
						view.kind === "chat" || view.kind === "whisper"
							? "chatbubble"
							: "dice"
					}
					size={15}
				/>
				<Text
					maxFontSizeMultiplier={1.2}
					numberOfLines={1}
					style={styles.lastText}
				>
					{view.kind === "secret"
						? view.text
						: view.kind === "chat"
							? `${who}: ${view.message}`
							: view.kind === "whisper"
								? `${who} sussurrou: ${view.message}`
								: `${who} · ${entry.label || view.formula || "Rolagem"}`}
				</Text>
				{view.kind === "roll" && view.total !== null ? (
					<Text maxFontSizeMultiplier={1.2} style={styles.lastTotal}>
						{view.total}
					</Text>
				) : null}
			</Touchable>
		</Animated.View>
	);
}

const glass = {
	backgroundColor: "hsla(252, 18%, 9%, 0.94)",
	borderColor: color.border,
	borderWidth: StyleSheet.hairlineWidth,
} as const;

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	screen: { flex: 1, backgroundColor: color.background },
	top: {
		position: "absolute",
		left: 0,
		right: 0,
		top: 0,
		gap: 8,
		paddingHorizontal: 12,
		alignItems: "center",
	},
	bar: { alignSelf: "stretch", flexDirection: "row", gap: 8 },
	round: { ...glass, borderRadius: radius.md },
	name: {
		...glass,
		flex: 1,
		minWidth: 0,
		minHeight: touch,
		paddingHorizontal: 14,
		justifyContent: "center",
		borderRadius: radius.md,
	},
	warn: { ...text.label, color: color.warning },
	bottom: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		gap: 8,
		paddingHorizontal: 12,
	},
	dock: { flexDirection: "row", alignItems: "center", gap: 8 },
	roll: { flex: 1 },
	card: { ...glass, gap: 12, padding: 12, borderRadius: radius.lg },
	cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
	hp: { flexDirection: "row", alignItems: "center", gap: 10 },
	hpText: {
		color: color.foreground,
		fontFamily: font.bold,
		fontSize: 15,
		fontVariant: ["tabular-nums"],
	},
	hpMax: {
		color: color.mutedForeground,
		fontFamily: font.medium,
		fontSize: 13,
	},
	actions: { flexDirection: "row", alignItems: "center", gap: 8 },
	turns: {
		...glass,
		alignSelf: "stretch",
		gap: 6,
		paddingVertical: 8,
		borderRadius: radius.md,
	},
	turnsOn: {
		borderWidth: 1.5,
		borderColor: color.warning,
		backgroundColor: "hsl(40, 38%, 13%)",
	},
	calledText: {
		color: color.warning,
		fontFamily: font.display,
		fontSize: 24,
		lineHeight: 32,
	},
	conditions: {
		minHeight: touch,
		flexDirection: "row",
		flexWrap: "wrap",
		alignItems: "center",
		gap: 6,
	},
	condition: {
		minHeight: 32,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		paddingHorizontal: 11,
		borderRadius: radius.pill,
	},
	conditionAdd: { borderWidth: 1, borderColor: color.border },
	conditionText: {
		color: color.mutedForeground,
		fontFamily: font.semibold,
		fontSize: 13,
	},
	mapFail: {
		...glass,
		minHeight: touch,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingHorizontal: gutter - 2,
		borderRadius: radius.pill,
	},
	again: { color: color.primary, fontFamily: font.semibold, fontSize: 13 },
	turnsTop: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingHorizontal: 12,
	},
	turnName: { color: color.warning, fontFamily: font.semibold },
	next: {
		minHeight: 30,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		paddingHorizontal: 10,
		borderRadius: radius.pill,
		backgroundColor: color.primaryMuted,
	},
	nextLabel: {
		color: color.primary,
		fontFamily: font.semibold,
		fontSize: 13,
	},
	queue: { gap: 4, paddingHorizontal: 8 },
	fighter: {
		padding: 4,
		borderRadius: radius.md,
		borderWidth: 2,
		borderColor: "transparent",
	},
	fighterOn: { borderColor: color.warning },
	last: {
		...glass,
		maxWidth: 320,
		minHeight: 34,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingHorizontal: gutter - 4,
		borderRadius: radius.pill,
	},
	lastText: {
		flexShrink: 1,
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 13,
	},
	lastTotal: {
		color: color.primary,
		fontFamily: font.bold,
		fontSize: 17,
		fontVariant: ["tabular-nums"],
	},
});
