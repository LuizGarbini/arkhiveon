import {
	lazy,
	type ReactNode,
	type RefObject,
	Suspense,
	useCallback,
	useEffect,
	useId,
	useImperativeHandle,
	useMemo,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { showToast } from "@/components/ui/toast";
import type { StudioArea } from "@/components/vtt-v2/studio-areas";
import type { StudioAttackFeedback } from "@/components/vtt-v2/studio-attack-aim";
import type { StudioCameraMode } from "@/components/vtt-v2/studio-camera-angle";
import { studioPaintedFogCoverage } from "@/components/vtt-v2/studio-fog-mask";
import type { StudioMovePreview } from "@/components/vtt-v2/studio-move-preview";
import type { StudioRuler } from "@/components/vtt-v2/studio-rulers";
import type { StudioCameraControls } from "@/components/vtt-v2/studio-table-3d";
import type { StudioTacticalGrid } from "@/components/vtt-v2/studio-tactical-grid";
import {
	computeEffectiveStats,
	convertDistance,
	speedUnitOf,
} from "@/core/rules";
import { useRPGStore } from "@/lib/store";
import { SYSTEM_CONFIG } from "@/lib/systems";
import { cn } from "@/lib/utils";
import { measureAttackDistance } from "@/lib/vtt/attack-range";
import { playPingAudio } from "@/lib/vtt/audio";
import {
	type Campaign3DMovePlan,
	campaign3DBoard,
	campaign3DLights,
	campaign3DMoveCell,
	campaign3DRulerStartsAt,
	campaign3DTokens,
	campaign3DWalkRange,
	planCampaign3DGroupMove,
	planCampaign3DMove,
	planCampaign3DRulerMove,
	planCampaign3DWalk,
} from "@/lib/vtt/campaign-3d";
import { planCampaignApproaches } from "@/lib/vtt/campaign-approach";
import { selectLinkedSheetHpStamp } from "@/lib/vtt/character-hp";
import { turnRingTokenId } from "@/lib/vtt/combat";
import {
	selectOrderedCombatants,
	useCombatStore,
} from "@/lib/vtt/combat-store";
import { summarizeConditions } from "@/lib/vtt/conditions";
import type { DragMove } from "@/lib/vtt/drag-broadcast";
import { snapToGrid } from "@/lib/vtt/grid-math";
import { setPlayerSceneLight } from "@/lib/vtt/light-zone-sync";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import { wallBlocksRay } from "@/lib/vtt/line-of-sight";
import { distanceThisTurn, measureTokenMove } from "@/lib/vtt/move-history";
import { useMoveStore } from "@/lib/vtt/move-store";
import { recordMove } from "@/lib/vtt/move-sync";
import { requestPassage } from "@/lib/vtt/passage-requests";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import { allowedPingKind } from "@/lib/vtt/ping-kinds";
import { highlightTarget } from "@/lib/vtt/ping-target";
import { explainRefusedToken } from "@/lib/vtt/refused-token";
import { formatDistance, measureRulerPath } from "@/lib/vtt/ruler-path";
import { useSpellFxStore } from "@/lib/vtt/spell-fx/store";
import { type SpellTerrain, spellTerrain } from "@/lib/vtt/spell-terrain";
import { StatusIcon } from "@/lib/vtt/status-icons";
import { isStudioEncounterEnemy } from "@/lib/vtt/studio-enemy-sheet";
import { hasStudioFurnitureObstacles } from "@/lib/vtt/studio-furniture-obstacles";
import {
	listedSpellTemplates,
	spellAreaPolygon,
	tokensInSpellTemplate,
	type VTTSpellTemplate,
} from "@/lib/vtt/template-math";
import { selectionFromMarquee } from "@/lib/vtt/token-selection";
import { tokenSheetCharacter } from "@/lib/vtt/token-sheet";
import type {
	VTTDiagonalRule,
	VTTPingEvent,
	VTTRulerMeasurement,
	VTTScene,
	VTTToken,
} from "@/lib/vtt/types";
import { pointInPolygon, toLightLevel } from "@/lib/vtt/vision";
import { isTokenDragged, useVTTStore } from "@/lib/vtt/vtt-store";
import { toggleDoor } from "@/lib/vtt/wall-sync";
import {
	blocksSight,
	doorIconCenter,
	doorIconRadius,
	doorWithinReach,
	hitTestDoorIcon,
	isOpenable,
	type WallPoint,
} from "@/lib/vtt/walls";
import { ownsPlayableToken, usePlayerTurn } from "./use-player-turn";
import { useFrozenCast, useSpellSight } from "./use-spell-sight";
import { useVTTScene3DFog } from "./use-vtt-scene-3d-fog";
import { useVTTScene3DRuler } from "./use-vtt-scene-3d-ruler";
import { useVTTSceneDiscoveries } from "./use-vtt-scene-discoveries";
import { useVTTScenePassages } from "./use-vtt-scene-passages";
import {
	type PasteTokens,
	useVTTTokenClipboard,
} from "./use-vtt-token-clipboard";
import { useBoardAim, VTTAimPicker } from "./vtt-aim-picker";
import { type ApproachDraft, sameApproach, VTTApproach } from "./vtt-approach";
import { VTTBoardAttacks } from "./vtt-board-attacks";
import { VTTBoardHp, type WriteBoardToken } from "./vtt-board-hp";
import { VTTCombatPanel } from "./vtt-combat-panel";
import { VTTInitiativeStrip } from "./vtt-initiative-strip";
import type { PassageActivate } from "./vtt-passage-arrival";
import { VTTPinnedRuler } from "./vtt-pinned-ruler";
import { VTTPlayerCard } from "./vtt-player-card";
import { VTTPreparedEncounterDialog } from "./vtt-prepared-encounter-dialog";
import { useVTTScene3DLightTool } from "./vtt-scene-3d-light-tool";
import {
	useCompactSceneCommands,
	VTTSceneCommands,
} from "./vtt-scene-commands";

const Board = lazy(() => import("@/components/vtt-v2/studio-table-3d"));

const NO_AIM_CANDIDATES = [] as const;
const MOVEMENT_WARNING = "Rota acima do deslocamento restante";

function measureMovementPreview(
	from: WallPoint,
	to: WallPoint,
	scene: VTTScene,
	diagonalRule: VTTDiagonalRule,
	path?: readonly WallPoint[],
	remaining?: number,
): Pick<StudioMovePreview, "overflow"> & { distance: string } {
	const measure = path
		? measureRulerPath(
				path,
				scene.gridSize,
				scene.gridScaleDistance,
				scene.gridType === "square" ? diagonalRule : "euclidean",
			)
		: undefined;
	const distance =
		measure?.distance ?? measureTokenMove(from, to, scene, diagonalRule);
	const formatted = formatDistance(distance, scene.gridScaleUnit);
	if (remaining === undefined || distance <= remaining + 0.001)
		return { distance: formatted };

	const costs = measure?.segments.map(
		({ cells }) => cells * scene.gridScaleDistance,
	) ?? [distance];
	for (const [segment, cost] of costs.entries()) {
		if (remaining < cost)
			return {
				distance: formatted,
				overflow: { segment, fraction: remaining / cost },
			};
		remaining -= cost;
	}
	// O arredondamento cruzou o limite. Só marque o destino.
	return {
		distance: formatted,
		overflow: { segment: costs.length, fraction: 0 },
	};
}

function toArea(
	template: VTTSpellTemplate,
	cell: number,
	preview: boolean,
	terrain?: SpellTerrain,
): StudioArea {
	return {
		id: preview ? `preview-${template.id}` : template.id,
		color: template.color,
		preview,
		points: spellAreaPolygon(template, cell, terrain),
	};
}

export function VTTScene3D({
	scene,
	userId,
	authorName,
	characterOwners,
	avatars,
	onUpdateToken,
	onPasteTokens,
	onRequestDeleteTokens,
	onBroadcastMove,
	onBroadcastTemplate,
	onBroadcastPing,
	onBroadcastRuler,
	tokenMenuId,
	cameraRef,
	onAttackViewAvailable,
	gmTools,
	renderRoster,
	renderToolbar,
	immersive = false,
	frameImmersion,
	discoveriesEnabled = false,
	previewPlayer = false,
	cameraMode = "orbit",
	lowWalls,
	onActivateScene,
	onReturnToPlan,
	arrivalFocus,
}: {
	scene: VTTScene;
	userId?: string;
	authorName: string | null;
	characterOwners: readonly VTTCharacterOwner[];
	avatars: ReadonlyMap<string, string | null>;
	onUpdateToken: WriteBoardToken;
	onPasteTokens?: PasteTokens;
	onRequestDeleteTokens?: () => void;
	onBroadcastMove: (moves: DragMove[]) => void;
	onBroadcastTemplate: (template: VTTSpellTemplate, placed: true) => void;
	onBroadcastPing?: (ping: VTTPingEvent) => void;
	onBroadcastRuler?: (measurement: VTTRulerMeasurement | null) => void;
	tokenMenuId?: string;
	cameraRef?: RefObject<StudioCameraControls | null>;
	onAttackViewAvailable?: (available: boolean) => void;
	gmTools?: ReactNode;
	immersive?: boolean;
	frameImmersion?: RefObject<(() => void) | null>;
	renderToolbar?: (commands: ReactNode) => ReactNode;
	renderRoster?: (canSee: (token: VTTToken) => boolean) => ReactNode;
	discoveriesEnabled?: boolean;
	previewPlayer?: boolean;
	cameraMode?: StudioCameraMode;
	lowWalls?: boolean;
	onActivateScene?: PassageActivate;
	onReturnToPlan?: () => void;
	arrivalFocus?: WallPoint;
}) {
	const mobile = useCompactSceneCommands();
	const measurePointer = useVTTScene3DRuler(scene, onBroadcastRuler);
	const localRuler = useVTTStore((state) => state.activeMeasurement);
	const remoteRulers = useVTTStore((state) => state.remoteMeasurements);
	const pings = useVTTStore((state) => state.activePings);
	const walls = useVTTStore((state) => state.walls);
	const lightZones = useVTTStore((state) => state.lightZones);
	const wallsStatus = useVTTStore((state) => state.wallsStatus);
	const wallsReady = wallsStatus === "ready";
	const sightWarning = wallsReady
		? undefined
		: wallsStatus === "missing" || wallsStatus === "error"
			? "Não foi possível conferir as paredes."
			: "Aguardando paredes para conferir a mira.";
	const diagonalRule = useVTTStore((state) => state.diagonalRule);
	const tokens = useVTTStore((state) => state.tokens);
	const linkedCharacterIds = useMemo(
		() =>
			[
				...new Set(
					tokens.flatMap(({ characterId }) =>
						characterId ? [characterId] : [],
					),
				),
			].join("|"),
		[tokens],
	);
	const linkedSheetHp = useRPGStore((state) =>
		selectLinkedSheetHpStamp(state.characters, linkedCharacterIds),
	);
	const isGM = useVTTStore((state) => state.isGM);
	const isCoGM = useVTTStore((state) => state.isCoGM);
	const previewing = isGM && previewPlayer;
	const viewerIsGM = isGM && !previewing;
	const menuTokenId = useVTTStore((state) => state.activeTokenIdForMenu);
	const selection = useVTTStore((state) => state.selectedTokenIds);
	const selected = selection[0] ?? "";
	const group = selection.length > 1;
	const tool = useVTTStore((state) => state.activeTool);
	const placed = useVTTStore((state) => state.placedTemplates);
	const remote = useVTTStore((state) => state.remoteTemplates);
	const selectedTemplateId = useVTTStore((state) => state.selectedTemplateId);
	const areaImpact = useVTTStore((state) => state.areaImpact);
	const remotePreviews = useVTTStore((state) => state.remoteTemplatePreviews);
	const kind = useVTTStore((state) => state.activeTemplateKind);
	const sizeCells = useVTTStore((state) => state.templateSizeCells);
	const name = useVTTStore((state) => state.templateSpellName);
	const color = useVTTStore((state) => state.userColor);
	const rulers = useMemo<StudioRuler[]>(() => {
		const entries = Object.entries(remoteRulers).map(([id, measurement]) => ({
			id,
			measurement,
			color: measurement.color,
			author: measurement.userName,
		}));
		if (!localRuler) return entries;
		return [
			...entries,
			{ id: "local", measurement: localRuler, color, author: undefined },
		];
	}, [localRuler, remoteRulers, color]);
	const round = useCombatStore((state) =>
		state.sceneId === scene.id ? state.round : null,
	);
	const turnId = useCombatStore((state) =>
		state.sceneId === scene.id ? state.turnId : null,
	);
	const combatId = useCombatStore((state) =>
		state.sceneId === scene.id ? state.combatId : null,
	);
	const combatants = useCombatStore(selectOrderedCombatants);
	const initiativeReady = useCombatStore(
		(state) =>
			state.sceneId === scene.id && state.status === "ready" && !state.busy,
	);
	const encounterAction = useRef(false);
	const pendingMoves = useRef(
		new Map<
			string,
			{
				revision: number;
				confirmed: Pick<VTTToken, "x" | "y" | "rotation">;
			}
		>(),
	);
	const tokenSheets = useVTTStore((state) => state.tokenSheets);
	const [encounterOpen, setEncounterOpen] = useState(false);
	const preparedEnemies = useMemo(
		() =>
			viewerIsGM
				? tokens.filter(
						(token) =>
							token.sceneId === scene.id &&
							token.layer !== "map" &&
							token.hasIndependentSheet &&
							isStudioEncounterEnemy(tokenSheets[token.id]),
					)
				: [],
		[viewerIsGM, tokens, scene.id, tokenSheets],
	);
	const [preparingEncounter, setPreparingEncounter] = useState(false);
	const [addingToGroup, setAddingToGroup] = useState(false);
	const [message, setMessage] = useState("");
	const lightRequest = useRef(false);
	const [lightPending, setLightPending] = useState(false);
	const followTurns = useCombatStore((state) => state.followTurns);
	const [attack, setAttack] = useState<{
		attackerId: string;
		targetId: string | null;
		phase: "panel" | "map" | "approach";
		approach?: ApproachDraft;
		weaponId?: string;
	} | null>(null);
	const [aimPreview, setAimPreview] = useState<{
		picker: NonNullable<typeof attack>;
		id: string;
	} | null>(null);
	const attackFeedback = useVTTStore((state) => state.attackFeedback);
	const tokenOutcomes = useVTTStore((state) => state.tokenOutcomes);
	const respectWallsId = useId();
	const [respectWalls, setRespectWalls] = useState(true);
	const [origin, setOrigin] = useState<WallPoint | null>(null);
	const [aim, setAim] = useState<WallPoint | null>(null);
	const [target, setTarget] = useState<WallPoint | null>(null);
	const [walkingRouteChoice, setWalkingRouteChoice] = useState<boolean>();
	const [moveDraft, setMoveDraft] = useState<{
		tokenId: string;
		point: WallPoint;
		confirm: boolean;
		selection?: readonly string[];
	} | null>(null);
	const {
		gridType,
		gridSize,
		gridOffsetX,
		gridOffsetY,
		gridOpacity,
		gridColor,
	} = scene;
	const tacticalGrid = useMemo<StudioTacticalGrid>(
		() => ({
			type: gridType,
			size: gridSize,
			origin: { x: gridOffsetX, y: gridOffsetY },
			opacity: gridOpacity,
			color: gridColor,
		}),
		[gridType, gridSize, gridOffsetX, gridOffsetY, gridOpacity, gridColor],
	);
	const layout = useMemo(
		() => campaign3DBoard(scene, walls, isGM),
		[scene, walls, isGM],
	);
	const lights = useMemo(
		() => campaign3DLights(scene, lightZones),
		[scene, lightZones],
	);
	const lightTool = useVTTScene3DLightTool(
		scene,
		layout?.walls ?? walls,
		lights,
	);
	const { fog, vision, polygons } = useVTTScene3DFog({
		scene,
		tokens,
		walls: layout?.walls ?? walls,
		lightZones,
		linkedCharacterIds,
		characterOwners,
		userId,
		isGM,
		isCoGM,
		previewing,
	});
	const paintedPaths = fog && !fog.exploration ? fog.paths : null;
	const covered = useMemo(
		() => (paintedPaths ? studioPaintedFogCoverage(paintedPaths) : undefined),
		[paintedPaths],
	);
	const fogCoversLight = useMemo(
		() => (fog ? studioPaintedFogCoverage(fog.paths) : undefined),
		[fog],
	);
	// O jogador ainda pode traçar uma rota até um cômodo que conhece.
	// O destaque automático não denuncia alterações fora da visão atual.
	const canHighlight = useMemo(() => {
		if (!fog || !fogCoversLight) return () => true;
		return (point: WallPoint) =>
			!fogCoversLight(point) ||
			(fog.exploration &&
				fog.visible.some((polygon) => pointInPolygon(point, polygon)));
	}, [fog, fogCoversLight]);
	const canSeeRoutePoint = useMemo(() => {
		if (!fog?.exploration) return canHighlight;
		return (point: WallPoint) =>
			canHighlight(point) ||
			fog.remembered.some(
				({ x, y, w, h }) =>
					point.x >= x && point.x < x + w && point.y >= y && point.y < y + h,
			);
	}, [fog, canHighlight]);

	const displayTokens = useMemo(
		() =>
			campaign3DTokens(
				previewing ? { ...scene, isActive: true } : scene,
				tokens,
				viewerIsGM,
				avatars,
				linkedSheetHp,
				vision,
				covered,
			),
		[
			scene,
			tokens,
			previewing,
			viewerIsGM,
			avatars,
			linkedSheetHp,
			vision,
			covered,
		],
	);
	const system = useRPGStore(
		(state) =>
			state.campaigns?.find((campaign) => campaign.id === scene.campaignId)
				?.system ?? "dnd5e",
	);
	const active = previewing
		? undefined
		: displayTokens.find((token) => token.id === selected);
	const showPlayerEntry =
		Boolean(userId) &&
		scene.isActive &&
		!isGM &&
		!isCoGM &&
		tool === "select" &&
		!active &&
		!group;
	const selectableIds = showPlayerEntry
		? new Set(
				displayTokens
					.filter(({ viewerHidden }) => !viewerHidden)
					.map(({ id }) => id),
			)
		: null;
	const playerActors = selectableIds
		? tokens.filter(
				(token) =>
					token.sceneId === scene.id &&
					token.layer === "token" &&
					selectableIds.has(token.id) &&
					ownsPlayableToken(token, scene.id, userId, characterOwners),
			)
		: [];
	const playerActor =
		playerActors.length === 1
			? displayTokens.find(({ id }) => id === playerActors[0].id)
			: undefined;
	const conditions = summarizeConditions(active?.conditions, 2);
	const activeToken = active && tokens.find((token) => token.id === active.id);
	const discoveryToken =
		activeToken ?? (playerActors.length === 1 ? playerActors[0] : undefined);
	const passages = useVTTScenePassages(
		scene,
		viewerIsGM ? onActivateScene : undefined,
		tool === "select",
		cameraRef ? (point) => cameraRef.current?.focus(point) : undefined,
	);
	const discoveries = useVTTSceneDiscoveries({
		enabled: discoveriesEnabled && !previewing && Boolean(userId),
		scene,
		staff: isGM || isCoGM,
		token: discoveryToken,
		walls,
		fogPaths: fog?.paths,
		visionSource: vision.sources.find(({ id }) => id === discoveryToken?.id),
		showChests: Boolean(
			scene.studioFurniture?.some(({ kind }) => kind === "chest"),
		),
		selectTool: tool === "select" && !passages.isPlacing,
		onRequestPassage:
			!isGM && !isCoGM && discoveryToken
				? (point, passageId) => {
						void sendPassageRequest(point, discoveryToken.id, passageId);
					}
				: undefined,
	});
	const markers = useMemo(() => {
		if (discoveries.isPlacing || passages.isPlacing) return [];
		if (!discoveries.markers.length) return passages.markers;
		if (!passages.markers.length) return discoveries.markers;
		return [...discoveries.markers, ...passages.markers];
	}, [
		discoveries.isPlacing,
		discoveries.markers,
		passages.isPlacing,
		passages.markers,
	]);
	const openChests = useMemo(
		() =>
			discoveries.openChestPoints?.map(({ x, y }) => ({
				x: x * (scene.width * scene.mapScale),
				y: y * (scene.height * scene.mapScale),
			})),
		[discoveries.openChestPoints, scene.width, scene.height, scene.mapScale],
	);
	const canAct =
		activeToken &&
		canControlVTTToken(activeToken, userId, isGM || isCoGM, characterOwners);
	const takesTurn = Boolean(
		canAct &&
			!group &&
			activeToken &&
			combatId &&
			round !== null &&
			combatants.some(
				({ id, tokenId }) => id === turnId && tokenId === activeToken.id,
			),
	);
	const linkedCharacter = useRPGStore((state) =>
		takesTurn && !activeToken?.hasIndependentSheet
			? state.characters.find(({ id }) => id === activeToken?.characterId)
			: undefined,
	);
	const independentSheet = useVTTStore((state) =>
		takesTurn && activeToken?.hasIndependentSheet
			? state.tokenSheets?.[activeToken.id]
			: undefined,
	);
	const items = useRPGStore((state) => (takesTurn ? state.items : undefined));
	const totalMovement = useMemo(() => {
		const sheet = independentSheet
			? tokenSheetCharacter(independentSheet)
			: linkedCharacter;
		if (
			!sheet ||
			typeof sheet.speed !== "number" ||
			!Number.isFinite(sheet.speed)
		)
			return null;
		const unit = speedUnitOf(
			sheet,
			SYSTEM_CONFIG[sheet.system]?.speedUnit ?? "",
		);
		const effective = computeEffectiveStats(
			sheet,
			new Map(items?.map((item) => [item.id, item])),
		);
		return convertDistance(effective.speed.total, unit, scene.gridScaleUnit);
	}, [independentSheet, items, linkedCharacter, scene.gridScaleUnit]);
	const moveLog = useMoveStore((state) =>
		takesTurn ? state.moves : undefined,
	);
	const moveLogReady = useMoveStore((state) => state.status === "ready");
	const movement = useMemo(() => {
		if (
			!combatId ||
			round === null ||
			!activeToken ||
			!moveLog ||
			totalMovement === null ||
			!moveLogReady
		)
			return null;
		const spent = distanceThisTurn(
			moveLog,
			combatId,
			round,
			activeToken.id,
			scene.gridScaleUnit,
		);
		return { spent, remaining: Math.max(0, totalMovement - spent) };
	}, [
		activeToken,
		combatId,
		moveLog,
		moveLogReady,
		round,
		scene.gridScaleUnit,
		totalMovement,
	]);
	const activeAttack =
		!previewing &&
		tool === "select" &&
		canAct &&
		!group &&
		!addingToGroup &&
		attack?.attackerId === activeToken?.id
			? attack
			: null;
	const pickingTarget = activeAttack?.phase === "map";
	const reviewing = activeAttack?.phase === "approach";
	const onAttackMap = pickingTarget || reviewing;
	const clipboard = useVTTTokenClipboard({
		scene,
		userId,
		onPaste: onPasteTokens,
		onRequestDelete: onRequestDeleteTokens,
		listen: true,
		enabled:
			!previewing &&
			!onAttackMap &&
			!addingToGroup &&
			!discoveries.isPlacing &&
			!passages.isPlacing,
	});
	const selectedActors = viewerIsGM
		? tokens.filter(
				(token) =>
					token.sceneId === scene.id &&
					token.layer !== "map" &&
					selection.includes(token.id),
			)
		: [];
	const hiddenActors = selectedActors.filter(
		(token) => token.isHidden || token.layer === "gm",
	);
	const canRollInitiative = selectedActors.some(
		(token) => !combatants.some((combatant) => combatant.tokenId === token.id),
	);
	const revealAndRoll = canRollInitiative && initiativeReady;
	const tokenActions = clipboard.canManage &&
		(onPasteTokens ||
			onRequestDeleteTokens ||
			canRollInitiative ||
			hiddenActors.length > 0 ||
			preparedEnemies.length > 0) && (
			<DropdownMenu>
				<DropdownMenuTrigger
					render={<Button size="touch" variant="ghost" className="shrink-0" />}
				>
					Mais
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" side="top" className="min-w-44">
					{preparedEnemies.length > 0 && (
						<DropdownMenuItem onClick={() => setEncounterOpen(true)}>
							Encontro preparado
						</DropdownMenuItem>
					)}
					{canRollInitiative && (
						<DropdownMenuItem
							disabled={!initiativeReady || preparingEncounter}
							onClick={() => prepareSelection(false, true)}
						>
							Rolar iniciativa e adicionar
						</DropdownMenuItem>
					)}
					{hiddenActors.length > 0 && (
						<DropdownMenuItem
							disabled={preparingEncounter}
							onClick={() => prepareSelection(true, revealAndRoll)}
						>
							{revealAndRoll ? "Revelar e rolar iniciativa" : "Revelar seleção"}
						</DropdownMenuItem>
					)}
					<DropdownMenuItem onClick={clipboard.copy}>Copiar</DropdownMenuItem>
					{clipboard.canPaste && (
						<DropdownMenuItem onClick={clipboard.paste}>
							Colar tokens
						</DropdownMenuItem>
					)}
					{onRequestDeleteTokens && (
						<DropdownMenuItem
							variant="destructive"
							onClick={onRequestDeleteTokens}
						>
							Excluir seleção…
						</DropdownMenuItem>
					)}
				</DropdownMenuContent>
			</DropdownMenu>
		);
	const attackingId = activeAttack?.attackerId;
	const attackTargets = useMemo(() => {
		if (!attackingId) return [];
		const scenery = new Set(
			tokens.filter(({ layer }) => layer === "map").map(({ id }) => id),
		);
		return displayTokens.filter(
			({ id, point }) =>
				id !== attackingId &&
				!scenery.has(id) &&
				(viewerIsGM || canHighlight(point)),
		);
	}, [attackingId, displayTokens, tokens, viewerIsGM, canHighlight]);
	const aimPicker = useBoardAim({
		attacker: pickingTarget || activeAttack?.targetId ? active : undefined,
		candidates: pickingTarget ? attackTargets : NO_AIM_CANDIDATES,
		scene,
		diagonalRule,
		walls: wallsReady ? layout?.walls : undefined,
		wallsStatus,
		weaponId: activeAttack?.weaponId,
	});
	const aimTargetId = pickingTarget
		? aimPreview?.picker === activeAttack
			? aimPreview.id
			: null
		: activeAttack?.targetId;
	const markedTarget = attackTargets.find(({ id }) => id === aimTargetId);
	const attackAim =
		wallsReady && markedTarget && active
			? {
					attackerId: active.id,
					targetId: markedTarget.id,
					obstructed: (layout?.walls ?? []).some(
						(wall) =>
							blocksSight(wall) &&
							wallBlocksRay(active.point, markedTarget.point, wall),
					),
				}
			: undefined;
	const feedbackAttacker =
		attackFeedback &&
		displayTokens.find(({ id }) => id === attackFeedback.attackerId);
	const feedbackTarget =
		attackFeedback &&
		displayTokens.find(({ id }) => id === attackFeedback.targetId);
	const visibleAttackFeedback =
		!previewing &&
		attackFeedback &&
		feedbackAttacker &&
		feedbackTarget &&
		(!attackFeedback.projectile ||
			(wallsReady &&
				!layout?.walls?.some(
					(wall) =>
						blocksSight(wall) &&
						wallBlocksRay(feedbackAttacker.point, feedbackTarget.point, wall),
				)))
			? attackFeedback
			: null;
	const targetDistance =
		markedTarget && active
			? measureAttackDistance(active, markedTarget, scene, diagonalRule)
			: undefined;
	// Reutiliza a mesma busca para todos os alcances da ficha.
	const weapons = aimPicker?.weapons;
	const approaches = useMemo(() => {
		if (
			!activeAttack ||
			pickingTarget ||
			!initiativeReady ||
			!movement ||
			!activeToken ||
			!markedTarget ||
			!wallsReady ||
			activeToken.isLocked ||
			!weapons?.length ||
			scene.gridType !== "square" ||
			discoveries.isPlacing ||
			passages.isPlacing ||
			activeAttack.approach?.saving
		)
			return null;
		return planCampaignApproaches(
			{
				scene,
				token: activeToken,
				walls,
				wallsReady,
				userId,
				isGM,
				isCoGM,
				characterOwners,
				remaining: movement.remaining,
				rule: diagonalRule,
				canHighlight,
				canSee: canHighlight,
				target: markedTarget,
				visibleTokens: attackTargets,
			},
			reviewing
				? weapons.filter((item) => item.id === activeAttack.approach?.itemId)
				: weapons,
		);
	}, [
		activeAttack,
		pickingTarget,
		reviewing,
		initiativeReady,
		movement,
		activeToken,
		markedTarget,
		weapons,
		scene,
		discoveries.isPlacing,
		passages.isPlacing,
		walls,
		wallsReady,
		userId,
		isGM,
		isCoGM,
		characterOwners,
		diagonalRule,
		canHighlight,
		attackTargets,
	]);
	const proposal = reviewing ? activeAttack?.approach : undefined;
	const approachPlan = proposal ? approaches?.get(proposal.itemId) : undefined;
	const approachPreview = useMemo<StudioMovePreview | null>(
		() =>
			approachPlan
				? {
						from: approachPlan.path[0],
						to: approachPlan.position,
						path: approachPlan.path,
						blocked: false,
					}
				: null,
		[approachPlan],
	);
	const movableToken =
		tool === "select" &&
		activeToken &&
		canAct &&
		!onAttackMap &&
		!addingToGroup &&
		!activeToken.isLocked
			? activeToken
			: null;
	const walkingRoute =
		walkingRouteChoice ??
		(Boolean(movement) ||
			(!scene.fogEnabled &&
				hasStudioFurnitureObstacles(scene.studioFurniture)));
	const walkedLabel = movement
		? `${formatDistance(movement.spent, scene.gridScaleUnit)} percorridos · `
		: "";
	const planRoute = walkingRoute && !group && gridType === "square";
	const moveRange = useMemo(() => {
		if (
			!planRoute ||
			!movement ||
			!movableToken ||
			activeAttack ||
			discoveries.isPlacing ||
			passages.isPlacing
		)
			return null;
		return campaign3DWalkRange({
			scene,
			token: movableToken,
			walls,
			wallsReady,
			userId,
			isGM,
			isCoGM,
			characterOwners,
			remaining: movement.remaining,
			rule: diagonalRule,
			canHighlight,
			canSee: canSeeRoutePoint,
		});
	}, [
		planRoute,
		movement,
		movableToken,
		activeAttack,
		discoveries.isPlacing,
		passages.isPlacing,
		scene,
		walls,
		wallsReady,
		userId,
		isGM,
		isCoGM,
		characterOwners,
		diagonalRule,
		canHighlight,
		canSeeRoutePoint,
	]);
	const moveCell =
		movableToken && moveDraft?.tokenId === movableToken.id
			? moveDraft.point
			: null;
	const touchMove =
		moveCell && moveDraft?.confirm && moveDraft.selection === selection
			? moveDraft
			: null;
	const groupTokens = useMemo(
		() =>
			group
				? selection.flatMap(
						(id) => tokens.find((token) => token.id === id) ?? [],
					)
				: [],
		[group, selection, tokens],
	);
	const movePreview = useMemo(() => {
		if (
			!moveCell ||
			!activeToken ||
			(activeToken.x === moveCell.x && activeToken.y === moveCell.y)
		)
			return null;
		const from = { x: activeToken.x, y: activeToken.y };
		const context = {
			scene,
			walls,
			wallsReady,
			userId,
			isGM,
			isCoGM,
			characterOwners,
		};
		const preview = group
			? groupTokens.length === selection.length
				? planCampaign3DGroupMove({
						...context,
						tokens: groupTokens,
						point: moveCell,
					})
				: "A seleção mudou. Selecione o grupo novamente."
			: planRoute
				? planCampaign3DWalk({
						...context,
						token: activeToken,
						point: moveCell,
						canSee: canSeeRoutePoint,
						range: moveRange,
					})
				: planCampaign3DMove({
						...context,
						token: activeToken,
						point: moveCell,
					});
		const issue = typeof preview === "string" ? preview : null;
		const plan =
			typeof preview === "string"
				? null
				: Array.isArray(preview)
					? preview[0]
					: preview;
		const to = plan?.position ?? moveCell;
		const path = plan?.path;
		return {
			from,
			to,
			path,
			issue,
			blocked: issue !== null,
			...measureMovementPreview(
				from,
				to,
				scene,
				diagonalRule,
				path,
				issue ? undefined : movement?.remaining,
			),
		};
	}, [
		moveCell,
		moveRange,
		movement,
		activeToken,
		canSeeRoutePoint,
		planRoute,
		scene,
		walls,
		wallsReady,
		userId,
		isGM,
		isCoGM,
		characterOwners,
		diagonalRule,
		groupTokens,
		selection.length,
		group,
	]);
	const routePlan =
		!group &&
		movableToken &&
		localRuler &&
		campaign3DRulerStartsAt(scene, movableToken, localRuler)
			? planCampaign3DRulerMove({
					scene,
					token: movableToken,
					ruler: localRuler,
					walls,
					wallsReady,
					userId,
					isGM,
					isCoGM,
					characterOwners,
				})
			: null;
	const pinnedRoute =
		routePlan && typeof routePlan !== "string" && movableToken
			? {
					from: movableToken,
					to: routePlan.position,
					path: routePlan.path,
					blocked: false,
					...measureMovementPreview(
						movableToken,
						routePlan.position,
						scene,
						diagonalRule,
						routePlan.path,
						movement?.remaining,
					),
				}
			: null;
	const showPinnedOverflow = Boolean(pinnedRoute?.overflow && !movePreview);
	const selectedHistoryMove = useMoveStore((state) =>
		!previewing && (isGM || isCoGM) && state.panelOpen && state.focusedMoveId
			? state.moves.find(
					({ sceneId, id }) =>
						sceneId === scene.id && id === state.focusedMoveId,
				)
			: undefined,
	);
	const historyMove =
		selectedHistoryMove &&
		canSeeRoutePoint(selectedHistoryMove.from) &&
		canSeeRoutePoint(selectedHistoryMove.to)
			? selectedHistoryMove
			: undefined;
	const boardRulers = useMemo(() => {
		const visible = showPinnedOverflow
			? rulers.filter(({ id }) => id !== "local")
			: rulers;
		if (!historyMove) return visible;
		return [
			...visible,
			{
				id: `history-${historyMove.id}`,
				history: true,
				measurement: {
					startX: historyMove.from.x,
					startY: historyMove.from.y,
					currentX: historyMove.to.x,
					currentY: historyMove.to.y,
					distance: historyMove.distance,
					unit: historyMove.unit,
				},
			},
		];
	}, [historyMove, rulers, showPinnedOverflow]);
	// O tabuleiro mantém fichas vinculadas sob a névoa. A iniciativa e
	// a câmera só podem destacar quem está à vista ou sob seu controle.
	const turnTokens = useMemo(() => {
		if (viewerIsGM || !fog) return displayTokens;
		const controlled = new Set(
			previewing
				? []
				: tokens
						.filter((token) =>
							ownsPlayableToken(token, scene.id, userId, characterOwners),
						)
						.map((token) => token.id),
		);
		return displayTokens.filter(
			(token) =>
				!token.viewerHidden &&
				(controlled.has(token.id) || canHighlight(token.point)),
		);
	}, [
		viewerIsGM,
		fog,
		displayTokens,
		previewing,
		tokens,
		scene.id,
		userId,
		characterOwners,
		canHighlight,
	]);
	const turnTokenIds = useMemo(
		() => new Set(turnTokens.map(({ id }) => id)),
		[turnTokens],
	);
	useSpellSight(tokens, (token) => turnTokenIds.has(token.id));
	const cast = useSpellFxStore((state) => state.cast);
	// Decidido quando a magia sai. Quem entrar na vista depois não herda a trilha.
	const spellCast = useFrozenCast(
		previewing || cast?.sceneId !== scene.id ? null : cast,
		(id) => turnTokenIds.has(id),
	);
	const turnTokenId = turnRingTokenId(
		{ round, turnId },
		combatants,
		turnTokenIds,
		viewerIsGM,
	);
	// Enquadra uma única vez ao entrar. Atualizações remotas não devem
	// interromper a câmera manual nem ativar o acompanhamento de turnos.
	useImperativeHandle(frameImmersion, () => () => {
		if (previewing || group || onAttackMap || touchMove) return;
		const subject =
			active ?? playerActor ?? turnTokens.find(({ id }) => id === turnTokenId);
		if (
			!subject ||
			(!viewerIsGM && (subject.viewerHidden || !canHighlight(subject.point)))
		)
			return;
		cameraRef?.current?.focus(subject.point, subject.id, "immersive");
	});
	const playerTurn = usePlayerTurn({
		enabled: !isGM && !isCoGM && !previewing && scene.isActive,
		sceneId: scene.id,
		combatId,
		round,
		turnId,
		currentTurnToken: tokens.find(({ id }) => id === turnTokenId),
		userId,
		characterOwners,
	});
	const terrain = useMemo(
		() => spellTerrain(scene, walls, wallsReady),
		[scene, walls, wallsReady],
	);
	const placedAreas = useMemo(
		() => [
			...listedSpellTemplates(placed, remote).map((template) =>
				toArea(template, scene.gridSize, false, terrain),
			),
			...Object.values(remotePreviews).map((template) =>
				toArea(template, scene.gridSize, true, terrain),
			),
		],
		[placed, remote, remotePreviews, scene.gridSize, terrain],
	);
	const end = target ?? aim ?? origin;
	const draft = useMemo<VTTSpellTemplate | null>(
		() =>
			!previewing && tool === "template" && origin && end
				? {
						id: "local",
						kind,
						respectWalls,
						originX: origin.x,
						originY: origin.y,
						targetX: end.x,
						targetY: end.y,
						color,
						...(sizeCells ? { sizeCells } : {}),
						...(name.trim() ? { spellName: name.trim() } : {}),
						...(userId ? { userId } : {}),
						...(authorName ? { userName: authorName } : {}),
					}
				: null,
		[
			previewing,
			tool,
			origin,
			end,
			kind,
			respectWalls,
			color,
			sizeCells,
			name,
			userId,
			authorName,
		],
	);
	const draftArea = useMemo(
		() => (draft ? toArea(draft, scene.gridSize, true, terrain) : undefined),
		[draft, scene.gridSize, terrain],
	);
	const areaWarning = draft?.respectWalls
		? (sightWarning ??
			(draftArea?.points.length === 0
				? "Marque a origem fora da parede."
				: undefined))
		: undefined;
	const areaReview = useMemo(() => {
		if (!viewerIsGM) return;
		const template =
			draft ??
			(selectedTemplateId
				? (placed.find(({ id }) => id === selectedTemplateId) ??
					remote[selectedTemplateId])
				: undefined);
		if (!template) return;
		const affected = tokensInSpellTemplate(
			template,
			scene.gridSize,
			tokens.filter(({ sceneId }) => sceneId === scene.id),
			terrain,
			draftArea?.points ??
				placedAreas.find((area) => area.id === template.id)?.points,
		);
		return { affected, ids: new Set(affected.map(({ id }) => id)) };
	}, [
		viewerIsGM,
		terrain,
		draftArea,
		placedAreas,
		draft,
		selectedTemplateId,
		placed,
		remote,
		tokens,
		scene.gridSize,
		scene.id,
	]);

	const clearDraft = useCallback(() => {
		setRespectWalls(true);
		setOrigin(null);
		setAim(null);
		setTarget(null);
	}, []);

	useEffect(() => {
		const unsubscribe = useVTTStore.subscribe((state, previous) => {
			if (previous.activeTool === "template" && state.activeTool !== "template")
				clearDraft();
			if (previous.selectedTokenIds[0] !== state.selectedTokenIds[0])
				setAttack(null);
			if (previous.activeTool === "select" && state.activeTool !== "select") {
				setAttack(null);
				setMoveDraft(null);
				if (state.activeTokenIdForMenu) state.setActiveTokenIdForMenu(null);
			}
		});
		const unsubscribeTurn = useCombatStore.subscribe((state, previous) => {
			if (
				state.turnId !== previous.turnId ||
				state.round !== previous.round ||
				state.combatId !== previous.combatId
			)
				setAttack((current) =>
					current?.phase === "approach" ? null : current,
				);
		});
		function cancel(event: KeyboardEvent) {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			const currentTool = useVTTStore.getState().activeTool;
			if (currentTool === "template") clearDraft();
			if (currentTool === "select") {
				setMoveDraft(null);
				setAttack((current) =>
					current && current.phase !== "panel" && !current.approach?.saving
						? { ...current, phase: "panel", approach: undefined }
						: current,
				);
			}
		}
		window.addEventListener("keydown", cancel);
		return () => {
			unsubscribe();
			unsubscribeTurn();
			window.removeEventListener("keydown", cancel);
		};
	}, [clearDraft]);
	if (!layout) return null;

	function templatePoint(point: WallPoint) {
		if (
			!layout ||
			point.x < 0 ||
			point.y < 0 ||
			point.x >= layout.width ||
			point.y >= layout.height
		)
			return null;
		const snapped = snapToGrid(point, scene.gridType, scene.gridSize, 1, {
			x: scene.gridOffsetX,
			y: scene.gridOffsetY,
		});
		return snapped.x >= 0 &&
			snapped.y >= 0 &&
			snapped.x <= layout.width &&
			snapped.y <= layout.height
			? snapped
			: null;
	}

	function confirmArea() {
		const state = useVTTStore.getState();
		if (
			!draft ||
			areaWarning ||
			(draft.respectWalls &&
				(state.walls !== walls || state.wallsStatus !== "ready")) ||
			!target ||
			state.activeTool !== "template" ||
			state.activeSceneId !== scene.id
		)
			return;
		const template = { ...draft, id: crypto.randomUUID() };
		state.addPlacedTemplate(template);
		onBroadcastTemplate(template, true);
		clearDraft();
	}

	function previewPoint(point: WallPoint | null) {
		if (tool === "template") {
			const snapped = point ? templatePoint(point) : null;
			setAim((current) =>
				current?.x === snapped?.x && current?.y === snapped?.y
					? current
					: snapped,
			);
			return;
		}
		if (!movableToken) return;
		const door =
			point &&
			hitTestDoorIcon(
				layout?.walls ?? [],
				point,
				doorIconRadius(scene.gridSize) * 1.35,
			);
		const snapped =
			point && !door ? campaign3DMoveCell(scene, movableToken, point) : null;
		setMoveDraft((current) => {
			if (current?.confirm) return current;
			if (!snapped) return null;
			if (
				current?.tokenId === movableToken.id &&
				current.point.x === snapped.x &&
				current.point.y === snapped.y
			)
				return current;
			return { tokenId: movableToken.id, point: snapped, confirm: false };
		});
	}

	function selectToken(id: string, additive = false) {
		const state = useVTTStore.getState();
		if (
			previewing ||
			state.activeSceneId !== scene.id ||
			state.activeTool !== "select" ||
			!displayTokens.some((token) => token.id === id)
		)
			return;
		if (state.activeTokenIdForMenu !== id) state.setActiveTokenIdForMenu(null);
		if (additive) {
			const token = state.tokens.find((entry) => entry.id === id);
			if (
				!token ||
				token.isLocked ||
				token.layer === "map" ||
				!canControlVTTToken(
					token,
					userId,
					state.isGM || state.isCoGM,
					characterOwners,
				)
			) {
				setMessage("Selecione uma miniatura que você possa mover.");
				return;
			}
		} else {
			setAddingToGroup(false);
		}
		const picked = state.tokens.find((entry) => entry.id === id);
		if (
			picked &&
			userId &&
			!canControlVTTToken(
				picked,
				userId,
				state.isGM || state.isCoGM,
				characterOwners,
			)
		)
			explainRefusedToken(picked, userId);
		state.toggleSelectTokenId(id, additive);
		setAttack(null);
		setMoveDraft(null);
		setMessage("");
	}

	function selectByMarquee(ids: string[]) {
		const state = useVTTStore.getState();
		if (
			!userId ||
			previewing ||
			state.activeSceneId !== scene.id ||
			state.activeTool !== "select"
		)
			return;
		const visible = new Set(ids);
		const controllable = state.tokens.filter(
			(token) =>
				token.sceneId === scene.id &&
				token.layer !== "map" &&
				!token.isLocked &&
				(state.isGM || (!token.isHidden && token.layer !== "gm")) &&
				canControlVTTToken(
					token,
					userId,
					state.isGM || state.isCoGM,
					characterOwners,
				),
		);
		const hits = controllable.filter(({ id }) => visible.has(id));
		if (!hits.length) return;
		const eligible = new Set(controllable.map(({ id }) => id));
		state.setActiveTokenIdForMenu(null);
		state.setSelectedTokenIds(
			selectionFromMarquee(
				state.selectedTokenIds.filter((id) => eligible.has(id)),
				hits.map(({ id }) => id),
				true,
			),
		);
		setMoveDraft(null);
		setAttack(null);
		setMessage("");
	}

	function frameOffscreenTarget(id: string) {
		const target = attackTargets.find((token) => token.id === id);
		const camera = cameraRef?.current;
		if (active && target && camera && !camera.pointOnScreen(target.point))
			camera.focusTokens(active.id, id);
	}

	function pickAttackTarget(id: string) {
		const state = useVTTStore.getState();
		if (
			!activeAttack ||
			!pickingTarget ||
			state.activeSceneId !== scene.id ||
			state.activeTool !== "select" ||
			state.selectedTokenIds[0] !== activeAttack.attackerId
		)
			return;
		if (!attackTargets.some((token) => token.id === id)) return;
		// O clique que segue o pointerup do mapa ainda é externo ao popover.
		requestAnimationFrame(() => {
			setAttack((current) =>
				current === activeAttack
					? { ...current, targetId: id, phase: "panel" }
					: current,
			);
		});
	}

	function previewApproach(itemId: string) {
		const plan = approaches?.get(itemId);
		if (!plan || !activeAttack || !markedTarget) return;
		setMoveDraft(null);
		setMessage("");
		setAttack({
			...activeAttack,
			phase: "approach",
			approach: { itemId, plan },
		});
		cameraRef?.current?.focusTokens(activeAttack.attackerId, markedTarget.id);
	}

	function advanceToTarget() {
		if (
			!proposal ||
			proposal.saving ||
			!approachPlan ||
			!activeAttack ||
			!activeToken ||
			!markedTarget ||
			!sameApproach(proposal.plan, approachPlan)
		)
			return;
		const view = useVTTStore.getState();
		const combat = useCombatStore.getState();
		const log = useMoveStore.getState();
		// Se um evento chegou entre a pintura e o clique, espere a prévia atualizada.
		if (
			view.activeSceneId !== scene.id ||
			view.activeTool !== "select" ||
			view.selectedTokenIds.length !== 1 ||
			view.selectedTokenIds[0] !== activeToken.id ||
			view.tokens !== tokens ||
			view.walls !== walls ||
			view.wallsStatus !== "ready" ||
			view.diagonalRule !== diagonalRule ||
			view.isGM !== isGM ||
			view.isCoGM !== isCoGM ||
			view.lightZones !== lightZones ||
			(fog && view.fogPaths !== fog.paths) ||
			(activeToken.hasIndependentSheet &&
				view.tokenSheets?.[activeToken.id] !== independentSheet) ||
			isTokenDragged(view, markedTarget.id) ||
			isTokenDragged(view, activeToken.id) ||
			pendingMoves.current.has(activeToken.id) ||
			combat.sceneId !== scene.id ||
			combat.status !== "ready" ||
			combat.busy ||
			combat.combatId !== combatId ||
			combat.round !== round ||
			combat.turnId !== turnId ||
			log.status !== "ready" ||
			log.moves !== moveLog
		) {
			setAttack({
				...activeAttack,
				approach: {
					...proposal,
					message: "A mesa mudou. Confira a rota antes de avançar.",
				},
			});
			return;
		}
		const saving = { ...activeAttack, approach: { ...proposal, saving: true } };
		setAttack(saving);
		commitMoves([{ token: activeToken, ...approachPlan }], undefined, (ok) => {
			setAttack((current) => {
				if (current !== saving) return current;
				return ok
					? { ...current, phase: "panel", approach: undefined }
					: {
							...current,
							approach: { ...proposal, message: "O movimento não foi salvo." },
						};
			});
		});
	}

	function showAttackFeedback(
		targetId: string,
		outcome: StudioAttackFeedback["outcome"],
		projectile?: StudioAttackFeedback["projectile"],
	) {
		const board = useVTTStore.getState();
		const attacker = board.tokens.find(({ id }) => id === activeToken?.id);
		const defender = board.tokens.find(({ id }) => id === targetId);
		if (
			board.activeSceneId !== scene.id ||
			board.activeTool !== "select" ||
			!attacker ||
			!defender ||
			board.selectedTokenIds[0] !== attacker.id ||
			defender.sceneId !== scene.id ||
			board.walls.some(
				(wall) =>
					wall.sceneId === scene.id &&
					blocksSight(wall) &&
					wallBlocksRay(attacker, defender, wall),
			)
		)
			return;
		board.showAttackFeedback(scene.id, {
			attackerId: attacker.id,
			targetId,
			outcome,
			...(projectile && { projectile }),
		});
	}

	function locateBoardToken(id: string) {
		const token = displayTokens.find((item) => item.id === id);
		if (!token || previewing) return;
		if (immersive)
			cameraRef?.current?.focus(token.point, token.id, "immersive");
		else cameraRef?.current?.focus(token.point, token.id);
	}

	function focusBoardToken(id: string) {
		if (previewing) return;
		locateBoardToken(id);
		if (reviewing) return;
		if (pickingTarget) pickAttackTarget(id);
		else selectToken(id);
	}

	async function sendPassageRequest(
		point: WallPoint,
		tokenId: string,
		passageId: string,
	) {
		const outcome = await requestPassage(scene.id, tokenId, passageId).catch(
			() => "rejected" as const,
		);
		if (useVTTStore.getState().activeSceneId !== scene.id) return;
		if (outcome === "unavailable" && onBroadcastPing) {
			pingPoint(point, undefined, passageId);
		} else if (outcome === "sent") {
			showToast("info", { title: "Pedido de passagem enviado" });
		} else {
			showToast("error", {
				title: "Não foi possível pedir a passagem",
				description:
					"Confira a conexão e se a miniatura ainda está perto da entrada.",
			});
		}
	}

	function pingPoint(
		point: WallPoint,
		hitTokenId?: string,
		passageId?: string,
	) {
		const view = useVTTStore.getState();
		if (!layout || view.activeSceneId !== scene.id) return;
		if (
			point.x < 0 ||
			point.x > layout.width ||
			point.y < layout.top ||
			point.y > layout.bottom
		)
			return;
		const kind = allowedPingKind(
			passageId ? "passage" : view.pingKind,
			view.isGM || view.isCoGM,
		);
		const eligible =
			kind === "highlight"
				? displayTokens.filter((token) => !token.viewerHidden)
				: [];
		const targetId =
			kind === "highlight"
				? (hitTokenId ??
					highlightTarget(
						point,
						eligible.map(({ id, point, sizeCells }) => ({
							id,
							...point,
							sizeCells: sizeCells ?? 1,
						})),
						scene.gridSize,
						view.selectedTokenIds,
					))
				: null;
		const target = eligible.find(({ id }) => id === targetId);
		if (kind === "highlight" && !target) {
			showToast("info", {
				title: "Escolha uma miniatura visível",
				description:
					"Aponte para a miniatura ou selecione-a antes de destacar.",
			});
			return;
		}
		const now = Date.now();
		const ping = view.addPing(
			{
				...(target?.point ?? point),
				kind,
				tokenId: target?.id,
				passageId,
				userId: userId ?? "self",
				userName: authorName || (view.isGM ? "Mestre" : "Jogador"),
				color: view.userColor,
				timestamp: now,
			},
			now,
		);
		if (!ping) return;
		playPingAudio(now, kind);
		onBroadcastPing?.(ping);
		if (passageId) showToast("info", { title: "Pedido de passagem enviado" });
	}

	function choosePoint(
		point: WallPoint,
		pointerType?: string,
		obscured = false,
		openingId?: string,
	) {
		const view = useVTTStore.getState();
		if (view.activeSceneId !== scene.id) return;
		if (view.activeTool === "ping") {
			pingPoint(point);
			return;
		}
		if (view.activeTool === "light") {
			lightTool.choosePoint(point);
			return;
		}
		if (view.activeTool === "template") {
			const snapped = templatePoint(point);
			if (!snapped) return;
			// A lista de salvaguardas da área anterior não corresponde à nova mira.
			if (view.selectedTemplateId) view.setSelectedTemplateId(null);
			if (view.activeTemplateKind === "sphere" && view.templateSizeCells) {
				setOrigin(snapped);
				setTarget(snapped);
			} else if (!origin) setOrigin(snapped);
			else setTarget(snapped);
			return;
		}
		if (
			view.activeTool !== "select" ||
			discoveries.place(point) ||
			passages.place(point)
		)
			return;
		if (addingToGroup) return;
		if (view.activeTokenIdForMenu) view.setActiveTokenIdForMenu(null);
		const localWalls = view.walls.filter((wall) => wall.sceneId === scene.id);
		const door = openingId
			? localWalls.find((wall) => wall.id === openingId && isOpenable(wall))
			: hitTestDoorIcon(
					localWalls,
					point,
					doorIconRadius(scene.gridSize) * 1.35,
				);
		if (openingId && (!door || !canSeeRoutePoint(doorIconCenter(door)))) return;
		const staff = view.isGM || view.isCoGM;
		const canControl = (token: VTTToken) =>
			token.sceneId === scene.id &&
			(view.isGM || (!token.isHidden && token.layer !== "gm")) &&
			canControlVTTToken(token, userId, staff, characterOwners);
		if (door && !obscured) {
			setMoveDraft(null);
			const mine = view.tokens.filter(
				(token) => token.layer === "token" && canControl(token),
			);
			if (!staff && !doorWithinReach(door, mine, scene.gridSize)) {
				setMessage("Chegue mais perto com o seu personagem para abrir.");
				return;
			}
			setMessage("");
			void toggleDoor(door.id, door.isOpen !== true);
			return;
		}
		if (pointerType === "touch" || pointerType === "pen") {
			const token = view.tokens.find(
				({ id }) => id === view.selectedTokenIds[0],
			);
			if (!token || !canControl(token) || token.isLocked) {
				setMessage("Selecione um token que você possa mover.");
				return;
			}
			const destination = campaign3DMoveCell(scene, token, point);
			setMessage(destination ? "" : "Escolha um ponto dentro do mapa.");
			setMoveDraft(
				destination
					? {
							tokenId: token.id,
							point: destination,
							confirm: true,
							selection: view.selectedTokenIds,
						}
					: null,
			);
			return;
		}
		moveSelected(point);
	}

	function moveSelected(
		point: WallPoint,
		expectedSelection?: readonly string[],
	) {
		const view = useVTTStore.getState();
		if (view.activeSceneId !== scene.id || view.activeTool !== "select") return;
		const token = view.tokens.find(({ id }) => id === view.selectedTokenIds[0]);
		setMoveDraft(null);
		if (
			!token ||
			(expectedSelection && view.selectedTokenIds !== expectedSelection)
		) {
			setMessage("Selecione um token para movê-lo.");
			return;
		}
		const context = {
			scene,
			point,
			walls: view.walls,
			wallsReady: view.wallsStatus === "ready",
			userId,
			isGM: view.isGM,
			isCoGM: view.isCoGM,
			characterOwners,
		};
		if (view.selectedTokenIds.length > 1) {
			const members = view.selectedTokenIds.flatMap(
				(id) => view.tokens.find((entry) => entry.id === id) ?? [],
			);
			if (members.length !== view.selectedTokenIds.length) {
				setMessage("A seleção mudou. Selecione o grupo novamente.");
				return;
			}
			const plan = planCampaign3DGroupMove({ ...context, tokens: members });
			if (typeof plan === "string") {
				setMessage(plan);
				return;
			}
			commitMoves(plan);
			return;
		}
		const plan = planRoute
			? planCampaign3DWalk({
					...context,
					token,
					canSee: canSeeRoutePoint,
					range: moveRange,
				})
			: planCampaign3DMove({ ...context, token });
		if (typeof plan === "string") {
			setMessage(plan);
			return;
		}
		commitMoves([{ token, ...plan }]);
	}

	function followRuler() {
		const view = useVTTStore.getState();
		if (view.activeSceneId !== scene.id || view.activeTool !== "select") return;
		const ruler = view.activeMeasurement;
		const token = view.tokens.find(({ id }) => id === view.selectedTokenIds[0]);
		if (!ruler?.pinned || !token) return;
		const plan = planCampaign3DRulerMove({
			scene,
			token,
			ruler,
			walls: view.walls,
			wallsReady: view.wallsStatus === "ready",
			userId,
			isGM: view.isGM,
			isCoGM: view.isCoGM,
			characterOwners,
		});
		if (typeof plan === "string") {
			setMessage(plan);
			return;
		}
		setMoveDraft(null);
		commitMoves([{ token, ...plan }], ruler);
	}

	function commitMoves(
		plan: readonly (Campaign3DMovePlan & { token: VTTToken })[],
		ruler?: VTTRulerMeasurement,
		onSaved?: (ok: boolean) => void,
	) {
		const moves = plan.filter(
			({ token, position }) => token.x !== position.x || token.y !== position.y,
		);
		if (!moves.length) return;
		const writeAttempts = moves.map(({ token, position, rotation, path }) => {
			const pending = pendingMoves.current.get(token.id) ?? {
				revision: 0,
				confirmed: { x: token.x, y: token.y, rotation: token.rotation },
			};
			pending.revision++;
			pendingMoves.current.set(token.id, pending);
			return {
				token,
				position,
				rotation,
				path,
				travelPath: path ?? [{ x: token.x, y: token.y }, position],
				pending,
				revision: pending.revision,
			};
		});

		setMessage("");
		useVTTStore.getState().updateTokens(
			writeAttempts.map(({ token, position, rotation, travelPath }) => ({
				tokenId: token.id,
				updates: {
					...position,
					rotation,
					targetX: undefined,
					targetY: undefined,
					travelPath,
				},
			})),
		);
		onBroadcastMove(
			writeAttempts.map(({ token, position, travelPath }) => ({
				tokenId: token.id,
				...position,
				path: travelPath,
			})),
		);

		for (const {
			token,
			position,
			rotation,
			path,
			travelPath,
			pending,
			revision,
		} of writeAttempts) {
			void persistMove(token, position, rotation, path).then((ok) => {
				const view = useVTTStore.getState();
				onSaved?.(ok);
				if (pendingMoves.current.get(token.id) !== pending) return;
				const latest = pending.revision === revision;
				if (ok) pending.confirmed = { ...position, rotation };
				if (!latest) return;
				pendingMoves.current.delete(token.id);
				if (view.activeSceneId !== scene.id) return;
				if (ok) {
					if (ruler && view.activeMeasurement === ruler)
						view.setActiveMeasurement(null);
					return;
				}

				const current = view.tokens.find(({ id }) => id === token.id);
				if (
					!current ||
					isTokenDragged(view, token.id) ||
					current.targetX !== undefined ||
					current.targetY !== undefined
				)
					return;

				// A leitura do servidor pode já ter corrigido o token. Só escrevemos
				// quando ainda vemos a pose otimista desta tentativa.
				const { x, y } = pending.confirmed;
				if (
					current.x === position.x &&
					current.y === position.y &&
					current.rotation === rotation &&
					current.travelPath === travelPath
				) {
					view.updateToken(token.id, {
						...pending.confirmed,
						travelPath: undefined,
					});
				}
				const restored = useVTTStore
					.getState()
					.tokens.find(({ id }) => id === token.id);
				if (restored?.x === x && restored.y === y) {
					onBroadcastMove([{ tokenId: token.id, x, y }]);
					setMessage(
						moves.length === 1
							? "Não foi possível salvar o movimento."
							: "Alguns tokens voltaram à posição anterior porque o movimento não foi salvo.",
					);
				}
			});
		}
	}

	async function prepareEncounter(
		reveal: boolean,
		roll: boolean,
		targetIds = selectedActors.map(({ id }) => id),
	) {
		if (encounterAction.current || (roll && !initiativeReady))
			return "A iniciativa ainda está carregando.";
		const board = useVTTStore.getState();
		if (!board.isGM || board.activeSceneId !== scene.id)
			return "A cena da mesa mudou.";
		encounterAction.current = true;
		setPreparingEncounter(true);
		setMessage("");
		try {
			const selected = new Set(targetIds);
			const participants = (token: VTTToken) =>
				token.sceneId === scene.id &&
				selected.has(token.id) &&
				token.layer !== "map";
			const hidden = (token: VTTToken) =>
				token.isHidden || token.layer === "gm";
			if (reveal) {
				await Promise.allSettled(
					board.tokens
						.filter((token) => participants(token) && hidden(token))
						.map(({ id, layer }) =>
							onUpdateToken(
								id,
								{ isHidden: false, ...(layer === "gm" && { layer: "token" }) },
								{ quiet: true },
							),
						),
				);
			}
			const current = useVTTStore.getState();
			if (current.activeSceneId !== scene.id || !current.isGM)
				return "A cena da mesa mudou.";
			const eligible = current.tokens.filter(
				(token) => participants(token) && (!reveal || !hidden(token)),
			);
			const skipped = reveal && eligible.length < selected.size;
			const warning = skipped
				? "Algumas miniaturas ainda não foram reveladas."
				: null;
			if (!roll) return warning;
			const combat = useCombatStore.getState();
			const ids = eligible
				.filter(
					({ id }) => !combat.combatants.some(({ tokenId }) => tokenId === id),
				)
				.map(({ id }) => id);
			if (ids.length === 0) return warning;
			if (!(await combat.addTokens(ids, "roll")))
				return "Não foi possível adicionar à iniciativa. Tente novamente.";
			if (useVTTStore.getState().activeSceneId === scene.id)
				useCombatStore.getState().setPanelOpen(true);
			return warning;
		} finally {
			encounterAction.current = false;
			setPreparingEncounter(false);
		}
	}

	function prepareSelection(reveal: boolean, roll: boolean) {
		void prepareEncounter(reveal, roll).then(
			(message) => setMessage(message ?? ""),
			() =>
				setMessage("Não foi possível preparar o encontro. Tente novamente."),
		);
	}

	function persistMove(
		token: VTTToken,
		position: WallPoint,
		rotation: number,
		path?: WallPoint[],
	) {
		const saved = onUpdateToken(token.id, { ...position, rotation }).catch(
			() => false,
		);
		if (userId) {
			recordMove(
				{
					sceneId: scene.id,
					tokenId: token.id,
					tokenName: token.name,
					from: { x: token.x, y: token.y },
					to: position,
					path,
					authorId: userId,
					authorName,
				},
				saved,
			);
		}
		return saved;
	}

	const nearbyOpenings =
		discoveryToken &&
		!viewerIsGM &&
		!isCoGM &&
		!previewing &&
		!group &&
		!onAttackMap &&
		!discoveries.isPlacing &&
		tool === "select" &&
		scene.isActive &&
		wallsReady &&
		discoveryToken.layer === "token" &&
		canControlVTTToken(discoveryToken, userId, false, characterOwners)
			? walls.filter(
					(wall) =>
						wall.sceneId === scene.id &&
						isOpenable(wall) &&
						doorWithinReach(wall, [discoveryToken], scene.gridSize) &&
						canSeeRoutePoint(doorIconCenter(wall)),
				)
			: [];
	const nearbyOpening = nearbyOpenings.length === 1 ? nearbyOpenings[0] : null;
	const nearbyOpeningAction = nearbyOpening ? (
		<Button
			type="button"
			variant="outline"
			size="touch"
			onClick={() =>
				choosePoint(
					doorIconCenter(nearbyOpening),
					undefined,
					false,
					nearbyOpening.id,
				)
			}
		>
			{nearbyOpening.isOpen ? "Fechar" : "Abrir"}{" "}
			{nearbyOpening.kind === "window" ? "janela" : "porta"}
		</Button>
	) : null;

	const lightActor =
		discoveryToken &&
		!discoveryToken.isHidden &&
		!discoveryToken.isLocked &&
		(discoveryToken.hpCurrent == null || discoveryToken.hpCurrent > 0) &&
		discoveryToken.layer === "token" &&
		canControlVTTToken(discoveryToken, userId, false, characterOwners)
			? discoveryToken
			: undefined;
	const actorLightVision = fog?.exploration
		? polygons.find(({ id }) => id === lightActor?.id)?.parts
		: undefined;
	const nearbyLights =
		lightActor &&
		!viewerIsGM &&
		!isCoGM &&
		!group &&
		!onAttackMap &&
		!discoveries.isPlacing &&
		!passages.isPlacing &&
		tool === "select" &&
		scene.isActive &&
		wallsReady
			? lights.filter((light) => {
					if (!light.playerToggle || light.source === "steady") return false;
					if (
						Math.hypot(light.x - lightActor.x, light.y - lightActor.y) >
						scene.gridSize * 1.5
					)
						return false;
					return (
						(!fog ||
							!fogCoversLight?.(light) ||
							actorLightVision?.some((polygon) =>
								pointInPolygon(light, polygon),
							)) &&
						!walls.some(
							(wall) =>
								wall.sceneId === scene.id &&
								blocksSight(wall) &&
								wallBlocksRay(lightActor, light, wall),
						)
					);
				})
			: [];

	async function changePlayerLight(light: VTTLightSource) {
		if (!lightActor || lightRequest.current) return;
		lightRequest.current = true;
		setLightPending(true);
		try {
			if (
				await setPlayerSceneLight(
					scene.id,
					light.id,
					lightActor.id,
					light.level === "dark",
				)
			)
				return;
		} catch {
			// A mesma ação de recuperação serve para uma fonte indisponível ou uma falha de conexão.
		} finally {
			lightRequest.current = false;
			setLightPending(false);
		}
		showToast("error", { title: "Não foi possível alterar a luz" });
	}

	function lightActionLabel(light: VTTLightSource) {
		return `${light.level === "dark" ? "Acender" : "Apagar"} ${light.source === "sconce" ? "arandela" : "tocha"}`;
	}

	const firstLight = nearbyLights[0];
	const nearbyLightAction = !firstLight ? null : nearbyLights.length === 1 ? (
		<Button
			type="button"
			variant="outline"
			size="touch"
			disabled={lightPending}
			onClick={() => void changePlayerLight(firstLight)}
		>
			{lightActionLabel(firstLight)}
		</Button>
	) : (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						type="button"
						variant="outline"
						size="touch"
						disabled={lightPending}
					/>
				}
			>
				Luzes próximas
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" side="top">
				{nearbyLights.map((light) => (
					<DropdownMenuItem
						key={light.id}
						onClick={() => void changePlayerLight(light)}
					>
						{lightActionLabel(light)} ·{" "}
						{Math.floor((light.x - scene.gridOffsetX) / scene.gridSize) + 1},{" "}
						{Math.floor((light.y - scene.gridOffsetY) / scene.gridSize) + 1}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);

	const compactTools =
		(mobile || immersive) &&
		!!renderToolbar &&
		!previewing &&
		(isGM || isCoGM) &&
		tool === "select" &&
		!discoveries.isPlacing &&
		!passages.isPlacing;
	const shortcuts = tool === "select" &&
		!active &&
		!group &&
		!previewing &&
		!addingToGroup &&
		!discoveries.isPlacing &&
		!passages.isPlacing && (
			<div className="absolute bottom-[var(--vtt-zoom-clearance,4.25rem)] left-[4.75rem] z-20 flex max-w-[calc(100%-5.5rem)] flex-wrap gap-2">
				{preparedEnemies.length > 0 && (
					<Button
						size="touch"
						variant="secondary"
						onClick={() => setEncounterOpen(true)}
					>
						Encontro preparado
					</Button>
				)}
				{userId && (isGM || isCoGM) && displayTokens.length > 0 && (
					<Button
						size="touch"
						variant="secondary"
						onClick={() => setAddingToGroup(true)}
					>
						Selecionar grupo
					</Button>
				)}
				{clipboard.canPaste && (
					<Button size="touch" variant="secondary" onClick={clipboard.paste}>
						Colar tokens
					</Button>
				)}
			</div>
		);
	const sceneCommands = compactTools ? (
		<VTTSceneCommands requests={passages.requestCount}>
			{gmTools}
			{passages.controls}
			{discoveries.controls}
			{shortcuts}
		</VTTSceneCommands>
	) : null;
	return (
		<>
			{!previewing && (
				<VTTCombatPanel
					in3D
					canSeeToken={(token) => turnTokenIds.has(token.id)}
				/>
			)}
			{!previewing && renderRoster?.((token) => turnTokenIds.has(token.id))}
			{!previewing && renderToolbar?.(sceneCommands)}
			{!compactTools && gmTools}
			{!compactTools && shortcuts}
			{viewerIsGM && encounterOpen && (
				<VTTPreparedEncounterDialog
					enemies={preparedEnemies}
					visibleTokens={tokens.filter(
						({ id, sceneId, layer, isHidden }) =>
							sceneId === scene.id &&
							layer === "token" &&
							!isHidden &&
							!preparedEnemies.some((enemy) => enemy.id === id),
					)}
					selectedIds={selection}
					combatants={combatants}
					published={scene.isActive}
					initiativeReady={initiativeReady}
					onPrepare={async (reveal, roll, ids) => {
						const liveScene = useVTTStore
							.getState()
							.scenes.find(({ id }) => id === scene.id);
						if (reveal && !(liveScene?.isActive ?? scene.isActive))
							return "Publique a cena para revelar os inimigos à mesa.";
						return prepareEncounter(reveal, roll, ids);
					}}
					onClose={() => setEncounterOpen(false)}
				/>
			)}
			{compactTools ? discoveries.dialogs : discoveries.ui}
			{!compactTools && !discoveries.isPlacing && passages.controls}
			{passages.dialog}
			{!previewing && (
				<VTTPinnedRuler
					in3D
					follow={
						routePlan
							? {
									distance: pinnedRoute?.distance,
									warning: pinnedRoute?.overflow ? MOVEMENT_WARNING : undefined,
									issue: typeof routePlan === "string" ? routePlan : undefined,
									onClick: followRuler,
								}
							: undefined
					}
				/>
			)}
			{round !== null && (
				<VTTInitiativeStrip
					round={round}
					tokenId={turnTokenId}
					combatants={combatants}
					tokens={turnTokens}
					selection={selection}
					isGM={viewerIsGM}
					disableSelection={previewing}
					onSelect={focusBoardToken}
					onLocate={locateBoardToken}
					playerTurn={playerTurn}
				/>
			)}
			<Suspense
				fallback={
					<output className="absolute inset-0 grid place-items-center text-muted-foreground">
						Carregando vista 3D…
					</output>
				}
			>
				<Board
					initialFocus={arrivalFocus}
					arriveClose={!viewerIsGM && scene.fogEnabled && scene.fogExploration}
					immersive={immersive}
					onReturnToPlan={onReturnToPlan}
					cameraRef={cameraRef}
					onAttackViewAvailable={onAttackViewAvailable}
					cameraMode={cameraMode}
					lowWalls={lowWalls}
					tacticalGrid={tacticalGrid}
					fog={fog}
					discoveries={markers}
					openChests={openChests}
					pings={pings}
					rulers={boardRulers}
					focusHistory={historyMove}
					onMeasurePointer={
						!previewing && tool === "ruler" ? measurePointer : undefined
					}
					panMode={!previewing && tool === "pan"}
					scene={{ ...layout, tokens: displayTokens }}
					selected={previewing ? "" : selection}
					turnTokenId={turnTokenId}
					aimMarkers={pickingTarget ? aimPicker?.markers : undefined}
					attackAim={
						reviewing
							? approachPlan && attackAim
								? {
										...attackAim,
										obstructed: false,
										previewFrom: approachPlan.position,
									}
								: undefined
							: attackAim
					}
					attackFeedback={visibleAttackFeedback}
					outcomes={previewing ? undefined : tokenOutcomes}
					areaTargetIds={areaReview?.ids}
					spellCast={spellCast}
					areaImpact={areaImpact?.sceneId === scene.id ? areaImpact : null}
					focusTurn={
						followTurns && !previewing && turnTokenId
							? { key: `${round}:${turnId}`, tokenId: turnTokenId }
							: undefined
					}
					areas={
						draftArea
							? [...placedAreas, draftArea]
							: !previewing && lightTool.preview
								? [...placedAreas, lightTool.preview]
								: placedAreas
					}
					cue={null}
					moveRange={routePlan ? null : moveRange}
					movePreview={
						reviewing
							? approachPreview
							: (movePreview ?? (showPinnedOverflow ? pinnedRoute : null))
					}
					lights={lights}
					ambientLight={toLightLevel(scene.lightLevel)}
					onPoint={previewing || onAttackMap ? undefined : choosePoint}
					pickOpenings={
						!previewing &&
						tool === "select" &&
						!onAttackMap &&
						!addingToGroup &&
						!discoveries.isPlacing &&
						!passages.isPlacing
					}
					onLight={previewing ? undefined : lightTool.onLight}
					onHover={
						!previewing &&
						((tool === "template" && origin && !target) || movableToken)
							? previewPoint
							: undefined
					}
					marqueeMode={addingToGroup}
					onMarquee={
						userId &&
						tool === "select" &&
						!previewing &&
						!onAttackMap &&
						!discoveries.isPlacing &&
						!passages.isPlacing
							? selectByMarquee
							: undefined
					}
					onToken={
						previewing || reviewing
							? undefined
							: (id, additive) => {
									if (pickingTarget) {
										pickAttackTarget(id);
										return;
									}
									const point = displayTokens.find(
										(item) => item.id === id,
									)?.point;
									if (
										point &&
										(discoveries.place(point) || passages.place(point))
									)
										return;
									const live = useVTTStore.getState().activeTool;
									if (
										live === "template" ||
										live === "light" ||
										live === "ping"
									) {
										if (point) {
											if (live === "ping") pingPoint(point, id);
											else choosePoint(point);
										}
										return;
									}
									selectToken(id, additive || addingToGroup);
								}
					}
					className="absolute inset-0 h-full w-full rounded-none border-0"
				/>
			</Suspense>
			{previewing ? (
				<output className="hidden sm:block pointer-events-none absolute inset-x-12 bottom-[var(--vtt-zoom-clearance,4.25rem)] z-10 mx-auto w-fit max-w-[calc(100%-6rem)] rounded-lg bg-background/90 px-3 py-2 text-center text-xs text-muted-foreground">
					{cameraMode === "tactical"
						? "Prévia local do mapa. Arraste para deslocar a câmera."
						: "Prévia local do mapa. Arraste para girar a câmera."}
				</output>
			) : tool === "light" ? (
				lightTool.panel
			) : tool === "template" ? (
				<div className="absolute inset-x-12 bottom-[var(--vtt-zoom-clearance,4.25rem)] z-20 mx-auto flex w-fit max-w-[calc(100%-6rem)] flex-wrap items-center justify-center gap-2 rounded-xl border border-border/70 bg-card/95 p-2">
					<output className="px-1 text-center text-xs text-muted-foreground">
						{areaWarning ??
							(!origin
								? "Marque a origem da magia."
								: !target
									? "Marque o segundo ponto para definir a área."
									: "Confira a área antes de colocar na mesa.")}
					</output>
					{origin && (
						<label
							htmlFor={respectWallsId}
							className="inline-flex min-h-[44px] cursor-pointer select-none items-center gap-2 rounded-lg px-2 text-sm"
						>
							<Checkbox
								id={respectWallsId}
								aria-labelledby={`${respectWallsId}-label`}
								checked={respectWalls}
								onCheckedChange={setRespectWalls}
							/>
							<span id={`${respectWallsId}-label`}>Respeitar paredes</span>
						</label>
					)}
					{target &&
						draft &&
						!areaWarning &&
						areaReview &&
						(areaReview.affected.length > 0 ? (
							<details className="w-full min-w-0 rounded-lg border border-border/70 px-2">
								<summary className="min-h-[44px] cursor-pointer select-none content-center rounded-md text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
									{areaReview.affected.length}{" "}
									{areaReview.affected.length === 1
										? "token na área"
										: "tokens na área"}
								</summary>
								<ul className="max-h-28 space-y-1 overflow-y-auto overscroll-contain pb-2 text-sm text-muted-foreground">
									{areaReview.affected.map(({ id, name }) => (
										<li className="break-words" key={id}>
											{name}
										</li>
									))}
								</ul>
							</details>
						) : (
							<p className="w-full px-1 text-center text-xs text-muted-foreground">
								Nenhum token na área.
							</p>
						))}
					{origin && (
						<Button
							type="button"
							size="touch"
							variant="ghost"
							onClick={clearDraft}
						>
							Limpar mira
						</Button>
					)}
					{target && (
						<Button
							type="button"
							size="touch"
							disabled={Boolean(areaWarning)}
							onClick={confirmArea}
						>
							Colocar área
						</Button>
					)}
				</div>
			) : tool === "select" && (addingToGroup || group) ? (
				<div className="absolute right-3 left-[4.75rem] bottom-[var(--vtt-zoom-clearance,4.25rem)] z-20 mx-auto flex w-fit max-w-[calc(100%-5.5rem)] lg:left-3 lg:max-w-[calc(100%-9.5rem)] flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card/95 p-2 shadow-md backdrop-blur-md">
					<div className="min-w-0 flex-1 px-1">
						<p className="text-sm font-semibold tabular-nums">
							{selection.length}{" "}
							{selection.length === 1
								? "token selecionado"
								: "tokens selecionados"}
						</p>
						<output
							aria-live="polite"
							className="block max-w-52 text-xs text-muted-foreground"
						>
							{message ||
								(addingToGroup
									? "Toque nas miniaturas ou arraste para selecionar várias."
									: movePreview?.issue ||
										(movePreview
											? `${touchMove ? "Destino marcado" : "Clique para mover"} · ${movePreview.distance}`
											: "Marque o destino da formação."))}
						</output>
					</div>
					<Button
						size="touch"
						variant="ghost"
						onClick={() => {
							setAddingToGroup(false);
							setMoveDraft(null);
							setMessage("");
							useVTTStore.getState().setSelectedTokenIds([]);
						}}
					>
						Limpar
					</Button>
					{addingToGroup ? (
						<Button
							size="touch"
							onClick={() => {
								setAddingToGroup(false);
								setMessage("");
							}}
						>
							Concluir seleção
						</Button>
					) : touchMove && movePreview && !movePreview.blocked ? (
						<Button
							size="touch"
							onClick={() => moveSelected(movePreview.to, touchMove.selection)}
						>
							Mover grupo
						</Button>
					) : (
						<Button
							size="touch"
							variant="secondary"
							onClick={() => {
								setMoveDraft(null);
								setAddingToGroup(true);
							}}
						>
							Editar grupo
						</Button>
					)}
					{!touchMove && tokenActions}
				</div>
			) : tool === "select" && active ? (
				<div
					data-vtt-action-bar=""
					data-vtt-play-actions={
						(immersive &&
							canAct &&
							!isGM &&
							!isCoGM &&
							!touchMove &&
							!onAttackMap) ||
						undefined
					}
					data-vtt-cancel-first={onAttackMap || !!touchMove || undefined}
					className="absolute right-3 left-[4.75rem] bottom-[var(--vtt-zoom-clearance,4.25rem)] z-20 mx-auto flex w-fit max-w-[calc(100%-5.5rem)] lg:left-3 lg:max-w-[calc(100%-9.5rem)] min-w-0 flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card/95 p-1.5 shadow-md backdrop-blur-md sm:gap-3"
				>
					<div
						className={cn(
							"min-w-0 flex-1 basis-24 px-1.5",
							onAttackMap && "hidden",
						)}
					>
						<p className="truncate text-sm font-semibold">{active.name}</p>
						{movement && !onAttackMap && (
							<p className="text-xs tabular-nums text-muted-foreground">
								{immersive ? (
									<span className="max-sm:sr-only">{walkedLabel}</span>
								) : (
									walkedLabel
								)}
								{formatDistance(movement.remaining, scene.gridScaleUnit)}{" "}
								restantes
							</p>
						)}
						{(conditions.visible.length > 0 || (active.elevation ?? 0) > 0) && (
							<div className="my-1 flex flex-wrap items-center gap-1">
								{(active.elevation ?? 0) > 0 && (
									<span className="rounded-md border border-border/70 px-1.5 py-0.5 text-xs font-medium tabular-nums text-foreground">
										{formatDistance(active.elevation ?? 0, "m")} de altura
									</span>
								)}
								{conditions.visible.map((condition) => (
									<span
										key={condition.id}
										className={cn(
											"inline-flex min-w-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs",
											condition.color,
										)}
									>
										<StatusIcon
											name={condition.icon}
											size={12}
											className="shrink-0"
										/>
										<span className="truncate">{condition.label}</span>
									</span>
								))}
								{conditions.overflow > 0 && (
									<>
										<span
											className="text-xs text-muted-foreground"
											aria-hidden="true"
										>
											+{conditions.overflow}
										</span>
										<span className="sr-only">
											{conditions.overflow} efeitos adicionais
										</span>
									</>
								)}
							</div>
						)}
						<output
							aria-live={
								pickingTarget || touchMove || message ? "polite" : "off"
							}
							className="block max-w-56 text-xs text-muted-foreground"
						>
							{movePreview ? (
								<>
									<span
										className={cn(
											"font-semibold tabular-nums",
											movePreview.blocked
												? "text-destructive"
												: "text-foreground",
										)}
									>
										{movePreview.distance}
									</span>
									<span className="block">
										{movePreview.issue ||
											(movePreview.overflow
												? MOVEMENT_WARNING
												: touchMove
													? "Destino marcado"
													: planRoute
														? "Clique para seguir a rota"
														: "Clique para mover")}
									</span>
								</>
							) : (
								message || (movableToken ? "Toque no destino para mover" : "")
							)}
						</output>
					</div>
					{proposal && activeAttack ? (
						<VTTApproach
							draft={proposal}
							plan={approachPlan}
							name={markedTarget?.name}
							unit={scene.gridScaleUnit}
							remaining={movement?.remaining ?? 0}
							onBack={() =>
								setAttack({
									...activeAttack,
									phase: "panel",
									approach: undefined,
								})
							}
							onAdvance={advanceToTarget}
							onReview={() => previewApproach(proposal.itemId)}
						/>
					) : pickingTarget && aimPicker && activeAttack ? (
						<VTTAimPicker
							aim={aimPicker}
							onPreview={(id) =>
								setAimPreview(id ? { picker: activeAttack, id } : null)
							}
							onWeapon={(weaponId) => setAttack({ ...activeAttack, weaponId })}
							onPick={(id) => {
								frameOffscreenTarget(id);
								pickAttackTarget(id);
							}}
							onBack={() => setAttack({ ...activeAttack, phase: "panel" })}
						/>
					) : touchMove && movePreview ? (
						<>
							<Button
								type="button"
								size="touch"
								variant="ghost"
								className="shrink-0"
								onClick={() => setMoveDraft(null)}
							>
								Cancelar
							</Button>
							{!movePreview.blocked && (
								<Button
									type="button"
									size="touch"
									className="shrink-0"
									aria-label="Confirmar movimento"
									onClick={() =>
										moveSelected(movePreview.to, touchMove.selection)
									}
								>
									Mover
								</Button>
							)}
						</>
					) : canAct && activeToken ? (
						<>
							{nearbyOpeningAction}
							{nearbyLightAction}
							{movableToken && !group && gridType === "square" && (
								<Button
									type="button"
									size="touch"
									variant={planRoute ? "secondary" : "ghost"}
									data-vtt-route=""
									aria-pressed={planRoute}
									onClick={() => {
										setWalkingRouteChoice(!walkingRoute);
										setMoveDraft(null);
										setMessage("");
									}}
								>
									Contornar obstáculos
								</Button>
							)}
							{(isGM || isCoGM) &&
								!activeToken.isLocked &&
								activeToken.layer !== "map" && (
									<Button
										size="touch"
										variant="ghost"
										onClick={() => {
											setAttack(null);
											setMoveDraft(null);
											setAddingToGroup(true);
										}}
									>
										Selecionar grupo
									</Button>
								)}
							{tokenActions}
							<VTTBoardHp
								campaignId={scene.campaignId}
								key={activeToken.id}
								token={activeToken}
								canManage={isGM || isCoGM}
								userId={userId}
								characterOwners={characterOwners}
								onUpdateToken={onUpdateToken}
							/>
							<Button
								type="button"
								size="touch"
								variant="ghost"
								className="shrink-0"
								aria-label={`Abrir ficha de ${active.name}`}
								onClick={() =>
									useVTTStore.getState().setShowCharacterSheetId(active.id)
								}
							>
								Ficha
							</Button>
							<Button
								id={tokenMenuId ? `${tokenMenuId}-trigger` : undefined}
								type="button"
								size="touch"
								variant="secondary"
								className="shrink-0"
								aria-label={`Ações de ${active.name}`}
								aria-expanded={menuTokenId === active.id}
								aria-controls={
									menuTokenId === active.id ? tokenMenuId : undefined
								}
								onClick={() => {
									const state = useVTTStore.getState();
									state.setActiveTokenIdForMenu(
										state.activeTokenIdForMenu === active.id ? null : active.id,
									);
								}}
							>
								Ações
							</Button>
						</>
					) : null}
					{canAct && activeToken && (!touchMove || onAttackMap) && (
						<div
							data-vtt-attack-slot=""
							className={onAttackMap ? "hidden" : "contents"}
						>
							<VTTBoardAttacks
								manualSystem={
									system === "dnd2024" || system === "dnd5e"
										? system
										: undefined
								}
								key={activeToken.id}
								scene={scene}
								token={activeToken}
								userId={userId}
								characterOwners={characterOwners}
								targeting={{
									open: activeAttack?.phase === "panel",
									targetId: activeAttack?.targetId ?? null,
									candidates: attackTargets,
									targetDistance,
									obstructed: attackAim?.obstructed,
									sightWarning: markedTarget ? sightWarning : undefined,
									approaches,
									onApproach: previewApproach,
									onResolved: showAttackFeedback,
									onFrameTarget: cameraRef
										? (id) => cameraRef.current?.focusTokens(activeToken.id, id)
										: undefined,
									onReviewTarget: frameOffscreenTarget,
									onOpenChange: (open) =>
										setAttack((current) =>
											open
												? {
														attackerId: activeToken.id,
														weaponId:
															current?.attackerId === activeToken.id
																? current.weaponId
																: undefined,
														targetId:
															current?.attackerId === activeToken.id
																? current.targetId
																: null,
														phase: "panel",
													}
												: current?.phase === "map" ||
														current?.phase === "approach"
													? current
													: null,
										),
									onPickOnBoard: () => {
										setMoveDraft(null);
										setMessage("");
										if (activeAttack)
											setAttack({ ...activeAttack, phase: "map" });
									},
									onTargetChange: (targetId) => {
										if (activeAttack) setAttack({ ...activeAttack, targetId });
									},
								}}
							/>
						</div>
					)}
				</div>
			) : showPlayerEntry ? (
				<div
					data-vtt-player-entry=""
					className="absolute right-3 left-[4.75rem] bottom-[var(--vtt-zoom-clearance,4.25rem)] z-20 mx-auto flex w-fit max-w-[calc(100%-5.5rem)] lg:left-3 lg:max-w-[calc(100%-9.5rem)] flex-wrap items-center justify-center gap-2 rounded-xl border border-border/70 bg-card/95 p-1.5 shadow-md backdrop-blur-md"
				>
					{nearbyOpeningAction}
					{nearbyLightAction}
					{message && (
						<output className="px-1.5 text-center text-xs text-muted-foreground">
							{message}
						</output>
					)}
					{playerActors.length === 0 ? (
						<>
							{!message && (
								<p className="px-1.5 text-xs text-muted-foreground">
									Sua miniatura ainda não está disponível nesta cena.
								</p>
							)}
							<Button
								type="button"
								variant="secondary"
								size="touch"
								onClick={() => useVTTStore.getState().setShowRosterDrawer(true)}
							>
								Abrir biblioteca
							</Button>
						</>
					) : playerActor ? (
						<VTTPlayerCard
							token={playerActor}
							onLocate={() => focusBoardToken(playerActor.id)}
							onSheet={() =>
								useVTTStore.getState().setShowCharacterSheetId(playerActor.id)
							}
						/>
					) : (
						<DropdownMenu>
							<DropdownMenuTrigger
								render={<Button variant="secondary" size="touch" />}
							>
								Escolher miniatura
							</DropdownMenuTrigger>
							<DropdownMenuContent
								side="top"
								className="min-w-44 max-w-[calc(100vw-1.5rem)]"
							>
								{playerActors.map(({ id, name }) => (
									<DropdownMenuItem
										key={id}
										className="min-h-11"
										onClick={() => focusBoardToken(id)}
									>
										{name}
									</DropdownMenuItem>
								))}
							</DropdownMenuContent>
						</DropdownMenu>
					)}
				</div>
			) : (
				(!immersive || message) &&
				tool !== "ping" &&
				tool !== "ruler" && (
					<output
						className={cn(
							"pointer-events-none absolute inset-x-12 bottom-[var(--vtt-zoom-clearance,4.25rem)] z-10 mx-auto w-fit max-w-[calc(100%-6rem)] rounded-lg bg-background/90 px-3 py-2 text-center text-xs text-muted-foreground max-sm:right-3 max-sm:left-20",
							!message && "[@media(max-height:500px)]:hidden",
						)}
					>
						{message ||
							(tool === "pan" || cameraMode === "tactical"
								? "Arraste para mover a câmera."
								: "Arraste para girar a câmera. Toque num token para selecionar.")}
					</output>
				)
			)}
		</>
	);
}
