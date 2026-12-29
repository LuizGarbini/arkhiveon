import Ionicons from "@expo/vector-icons/Ionicons";
import type { RouteProp } from "@react-navigation/native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import Animated, {
	FadeInDown,
	FadeOut,
	FadeOutDown,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	computeEffectiveStats,
	convertDistance,
	speedUnitOf,
} from "@/core/rules";
import type { Character, Npc } from "@/lib/store/types";
import { systemSpeedUnit } from "@/lib/system-attributes";
import { turnRingTokenId } from "@/lib/vtt/combat";
import type { DragMove } from "@/lib/vtt/drag-broadcast";
import { doorRevealed, isExplored } from "@/lib/vtt/explored";
import { feedLineView } from "@/lib/vtt/feed-line";
import type { Point } from "@/lib/vtt/grid-math";
import { visibleTokenIds } from "@/lib/vtt/token-motion";
import { moveBlocked } from "@/lib/vtt/token-step";
import type { VTTToken } from "@/lib/vtt/types";
import { isVisionToken, pointInPolygon } from "@/lib/vtt/vision";
import {
	doorWithinReach,
	isOpenable,
	movementBlockingWalls,
} from "@/lib/vtt/walls";
import { useCampaign } from "../campaign";
import { healthMax } from "../character";
import { conditionLook } from "../conditions";
import { useEntities, useItemsById, useMembers } from "../data";
import { Icon } from "../icon";
import { type StackParams, useNav } from "../navigation";
import { classArt } from "../portraits";
import {
	cellOf,
	fileUrl,
	type TableScene,
	underFog,
	useExplored,
	useFeed,
	useIsMine,
	useReach,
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
import { usesMagic } from "./sheet";
import { TableDock, TurnRail } from "./turn";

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
	const items = useItemsById();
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
	const player = characters.find((item) => item.id === called?.characterId);
	const speed = useMemo(() => {
		// Ficha própria da peça não chega ao app: sem deslocamento, sem alcance.
		if (!player || called?.hasIndependentSheet) return null;
		const { total } = computeEffectiveStats(player, items).speed;
		const inScene = convertDistance(
			total,
			speedUnitOf(player, systemSpeedUnit(player.system)),
			scene.gridScaleUnit,
		);
		return inScene && inScene > 0 ? inScene : null;
	}, [called?.hasIndependentSheet, items, player, scene.gridScaleUnit]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: explored.runs muda junto com a memória.
	const known = useCallback(
		(point: Point) =>
			on
				? (explored.grid !== null &&
						isExplored(
							explored.grid,
							Math.floor(point.y / explored.grid.cell) * explored.grid.cols +
								Math.floor(point.x / explored.grid.cell),
						)) ||
					sights.some((sight) =>
						sight.polygons.some((polygon) => pointInPolygon(point, polygon)),
					)
				: !underFog(point, scene, space.fog),
		[explored.grid, explored.runs, on, scene, sights, space.fog],
	);
	const reach = useReach(scene, called, speed, blockers, known);
	const reachCells = speed
		? Math.min(9, Math.round(speed / (scene.gridScaleDistance || 1)))
		: undefined;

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

	// Quem o jogador não vê não aparece na fila nem ganha nome na vez.
	const inSight = new Map(visible.map((token) => [token.id, token]));
	const line = table.fighters.flatMap((fighter) => {
		const token = inSight.get(fighter.tokenId);
		return token ? [{ fighter, token }] : [];
	});

	const onMove = (id: string, to: Point, rotation: number | null) => {
		const token = tokens.find((item) => item.id === id);
		if (!token || (token.x === to.x && token.y === to.y)) {
			return;
		}
		const path = token.id === called?.id ? reach?.pathTo(to) : undefined;
		void actions.move(token, to, rotation, path).catch(toast.fail);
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
					onStart={() => map.current?.focus(called, reachCells)}
				/>
			) : null}
			<TableMap
				ref={map}
				blocked={(from, to) =>
					moveBlocked(from, to, blockers, isGM) &&
					// Na própria vez vale dar a volta na parede.
					!(from === called && reach?.pathTo(to))
				}
				doors={doors}
				explored={explored.runs}
				fog={space.fog}
				insets={{
					top: insets.top + 56,
					bottom: insets.bottom + (called ? 186 : 72),
				}}
				isGM={isGM}
				looks={looks}
				reach={reach?.rings ?? null}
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
					<View pointerEvents="box-none" style={styles.middle}>
						{scene.turn.round === null || line.length === 0 ? (
							<View style={styles.name}>
								<Text
									accessibilityRole="header"
									maxFontSizeMultiplier={1.2}
									numberOfLines={1}
									style={text.strong}
								>
									{scene.name}
								</Text>
							</View>
						) : (
							<TurnRail
								line={line}
								looks={looks}
								onPick={(token) => {
									setSelectedId(token.id);
									map.current?.focus(token);
								}}
								turnId={scene.turn.turnId}
							/>
						)}
					</View>
					<View style={styles.round}>
						<IconButton
							icon={isGM ? "layers-outline" : "ellipsis-horizontal"}
							label={isGM ? "Cenas e ferramentas" : "Mais opções"}
							onPress={() => nav.navigate("TableMenu", { sceneId: scene.id })}
						/>
					</View>
				</View>
				{isGM && !scene.isActive ? (
					<View style={styles.last}>
						<Text maxFontSizeMultiplier={1.1} style={styles.warn}>
							Só você vê esta cena
						</Text>
					</View>
				) : null}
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

			<View pointerEvents="box-none" style={styles.bottom}>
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
				<TableDock
					called={called}
					character={player}
					fighters={table.fighters}
					hasMagic={player ? usesMagic(player) : false}
					hero={hero}
					line={line}
					onAdd={
						canManage || mine.length === 0
							? () => {
									const at = map.current?.center() ?? { x: 0, y: 0 };
									nav.navigate("TableAdd", { sceneId: scene.id, ...at });
								}
							: undefined
					}
					onLocate={() =>
						hero &&
						map.current?.focus(
							hero,
							hero.id === called?.id ? reachCells : undefined,
						)
					}
					onWhole={() => map.current?.fit()}
					reach={reach}
					scene={scene}
				/>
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
					round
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
 * ficha ou nos dados, avisa por escrito também. O mapa mostra o resto.
 */
function YourTurn({ name, onStart }: { name: string; onStart: () => void }) {
	const nav = useNav();
	const toast = useToast();
	// biome-ignore lint/correctness/useExhaustiveDependencies: uma vez por turno.
	useEffect(() => {
		callAttention();
		onStart();
		if (!nav.isFocused()) toast.show(`${name}, é a sua vez.`);
	}, []);
	return null;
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

/** Sobre o mapa, tudo é chapado: sem borda, vidro ou brilho. */
const solid = { backgroundColor: color.background } as const;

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
	middle: { flex: 1, minWidth: 0, alignItems: "center" },
	round: { ...solid, borderRadius: radius.pill },
	name: {
		...solid,
		maxWidth: "100%",
		minHeight: touch,
		paddingHorizontal: 18,
		justifyContent: "center",
		borderRadius: radius.pill,
	},
	warn: { ...text.label, color: color.warning },
	bottom: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
	},
	card: {
		...solid,
		gap: 12,
		margin: 12,
		padding: 14,
		borderRadius: radius.lg,
	},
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
		...solid,
		minHeight: touch,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingHorizontal: gutter - 2,
		borderRadius: radius.pill,
	},
	again: { color: color.primary, fontFamily: font.semibold, fontSize: 13 },
	last: {
		...solid,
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
