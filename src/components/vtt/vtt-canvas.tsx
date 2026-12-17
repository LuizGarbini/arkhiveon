import {
	type Application,
	Assets,
	Circle,
	Container,
	Graphics,
	RenderTexture,
	Sprite,
	Text,
	TextStyle,
	Texture,
} from "pixi.js";
import {
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { attachDragLoupe } from "@/components/vtt/drag-loupe";
import { objectArt } from "@/components/vtt-v2/studio-assets";
import { studioPaintedFogCoverage } from "@/components/vtt-v2/studio-fog-mask";
import { personName } from "@/lib/account/person-name";
import { useAuth } from "@/lib/auth";
import { useRPGStore } from "@/lib/store";
import { areaWave } from "@/lib/vtt/area-impact";
import { playPingAudio } from "@/lib/vtt/audio";
import {
	getTokenVitals,
	selectLinkedSheetHpStamp,
} from "@/lib/vtt/character-hp";
import { currentTurnRingTokenId, useCombatStore } from "@/lib/vtt/combat-store";
import {
	scaledStatusDiscMetrics,
	summarizeConditions,
	tokenRingStyle,
} from "@/lib/vtt/conditions";
import {
	devCount,
	devExposeFacing,
	devExposeTokenInk,
	devExposeTokenPos,
	type TokenInkText,
} from "@/lib/vtt/dev-probe";
import {
	cursorBroadcastDue,
	type DragMove,
	dragBroadcastDue,
} from "@/lib/vtt/drag-broadcast";
import { doorRevealed, exploredMeta, exploredRuns } from "@/lib/vtt/explored";
import { uncoverExploredUnder } from "@/lib/vtt/explored-fog";
import { useExploredStore } from "@/lib/vtt/explored-store";
import { exploredSync } from "@/lib/vtt/explored-sync";
import { fallenKind } from "@/lib/vtt/fallen";
import {
	buildFogComposite,
	drawFogGeometry,
	GM_FOG_ALPHA,
	GM_FOG_COLOR,
	PLAYER_FOG_COLOR,
} from "@/lib/vtt/fog-math";
import {
	flatHexCenters,
	getFlatHexCorners,
	getPointyHexCorners,
	pointyHexCenters,
	snapToGrid,
	squareGridLines,
	ZERO_ORIGIN,
} from "@/lib/vtt/grid-math";
import { attachLightSources } from "@/lib/vtt/light-source-layer";
import { createLightZone, finishLightDraft } from "@/lib/vtt/light-zone-sync";
import {
	findSconceMount,
	geometryFromDrag,
	isLightSourceMode,
	LIGHT_LEVEL_SHADE,
	type LightToolMode,
	lightAt,
	type SconceMount,
	sourceFromDrag,
	zoneAt,
} from "@/lib/vtt/light-zones";
import { useMoveStore } from "@/lib/vtt/move-store";
import { recordMove } from "@/lib/vtt/move-sync";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import { drawPing, type PingPaintContext } from "@/lib/vtt/ping-draw";
import {
	isAdditiveMarquee,
	startsPingWheel,
	WHEEL_REVEAL_MS,
	wheelRevealed,
} from "@/lib/vtt/ping-gesture";
import {
	allowedPingKind,
	type PingKind,
	pingKindsFor,
} from "@/lib/vtt/ping-kinds";
import { syncPingLabels } from "@/lib/vtt/ping-labels";
import { notePingPaint, noteVisionPass } from "@/lib/vtt/ping-latency";
import type { PingLabelSpec } from "@/lib/vtt/ping-motion";
import {
	type ActivePing,
	createPingAnimationLoop,
	publishPingLoopStats,
} from "@/lib/vtt/ping-queue";
import { highlightTarget } from "@/lib/vtt/ping-target";
import { kindAtOffset, WHEEL_DEAD_ZONE_PX } from "@/lib/vtt/ping-wheel";
import {
	hideWheelDom,
	revealWheelDom,
	showPingWheelFrame,
} from "@/lib/vtt/ping-wheel-dom";
import {
	FOLLOW_CELLS,
	glidePlanCamera,
	planInsets,
	viewportKeeping,
} from "@/lib/vtt/plan-camera";
import {
	AREA_HOLD_MS,
	createFrameWriter,
	createPlanFingers,
	edgePush,
	edgeRest,
	TOUCH_REACH_PX,
	touchedPiece,
} from "@/lib/vtt/plan-gesture";
import { startPlanRenderer } from "@/lib/vtt/plan-renderer";
import { explainRefusedToken } from "@/lib/vtt/refused-token";
import { attachRemoteCursors } from "@/lib/vtt/remote-cursor-layer";
import { subscribeRulerBroadcast } from "@/lib/vtt/ruler-broadcast";
import {
	rulerOnKey,
	rulerPointerDown,
	rulerPointerMove,
	rulerPointerUp,
} from "@/lib/vtt/ruler-gesture";
import {
	formatDistance,
	type RulerContext,
	rulerUndo,
} from "@/lib/vtt/ruler-path";
import {
	isEditableElement,
	isVttShortcutBlocked,
} from "@/lib/vtt/shortcut-guard";
import { useSpellFxStore } from "@/lib/vtt/spell-fx/store";
import { spellTerrain } from "@/lib/vtt/spell-terrain";
import {
	clearStatusIconTextures,
	cssVarColor,
	STATUS_RING_SPRITE_FACTOR,
	statusRingTexture,
} from "@/lib/vtt/status-icon-texture";
import { createStatusLongPress } from "@/lib/vtt/status-long-press";
import {
	prefersReducedMotion,
	type StepTween,
	sampleStepTween,
	startStepTween,
	stepTweenDuration,
	tweenTargets,
} from "@/lib/vtt/step-tween";
import { isStudioStructure } from "@/lib/vtt/studio-furniture";
import { attachStudioSurfaceLayer } from "@/lib/vtt/studio-surface-layer";
import {
	spellTemplateIdAtPoint,
	templateToolPress,
	tokensInSpellTemplate,
	type VTTSpellTemplate,
} from "@/lib/vtt/template-math";
import {
	canRemoveSpellTemplate,
	shouldDeleteSelectedTemplate,
} from "@/lib/vtt/template-permissions";
import {
	shownTokenAvatarUrl,
	tokenAvatarCoverScale,
	tokenAvatarMapKey,
} from "@/lib/vtt/token-avatar";
import {
	dragGhostShowsInitials,
	tokenInitials,
	tokenInitialsFontSize,
} from "@/lib/vtt/token-initials";
import {
	facingRadians,
	tokenPose,
	tokensAppearanceKey,
	visibleTokenIds,
} from "@/lib/vtt/token-motion";
import {
	beginTokenPress,
	canvasPressAction,
	isDoublePress,
	isTokenTap,
	TOKEN_TAP_SLOP_PX,
	type TokenPress,
	tokenPressEndAction,
	trackTokenPressMove,
} from "@/lib/vtt/token-press";
import {
	planRotation,
	pointerHitsRotateHandleScreen,
	ROTATE_HANDLE_GAP_PX,
	ROTATE_HANDLE_KNOB_PX,
	ROTATE_HANDLE_OUTLINE_PX,
	ROTATE_HANDLE_STEM_PX,
	rotateHandleAnchor,
	rotateHandleOuterRadius,
	rotateHandleScreen,
	rotationDelta,
	rotationFromLocalPointer,
	steeredRotation,
} from "@/lib/vtt/token-rotate";
import {
	beginRightPress,
	canSelectTokenLayer,
	dragMembers,
	isAdditiveSelect,
	type RightPress,
	selectionFromMarquee,
	tokensInsideRect,
	trackRightPress,
	translateMembers,
} from "@/lib/vtt/token-selection";
import {
	keyboardMovers,
	moveBlocked,
	planStep,
	stepDirectionOf,
} from "@/lib/vtt/token-step";
import type {
	VTTFogPath,
	VTTPingEvent,
	VTTRulerMeasurement,
	VTTScene,
	VTTToken,
} from "@/lib/vtt/types";
import { useSettledScale } from "@/lib/vtt/use-settled-scale";
import { useSettledValue } from "@/lib/vtt/use-settled-value";
import {
	planZoomFloor,
	viewportCenteredOn,
	zoomAround,
} from "@/lib/vtt/viewport";
import {
	facingFromMove,
	flattenPolygon,
	freezeDragged,
	isSeenByAny,
	isVisionToken,
	resolveTokenVisionCells,
	sourcePolygons,
	toLightLevel,
	visionKey,
	visionSources,
} from "@/lib/vtt/vision";
import {
	parseVisionStamp,
	selectLinkedVisionStamp,
} from "@/lib/vtt/vision-sheet";
import type { TokenVitals } from "@/lib/vtt/vital-feedback";
import {
	clearLabels,
	drawDoors,
	drawLightPreview,
	drawLightZones,
	drawMoveArrow,
	drawRulerPath,
	drawSpellTemplate,
	drawWallMagnet,
	drawWallPreview,
	drawWalls,
	dsColor,
	parseHexColor,
} from "@/lib/vtt/vtt-draw";
import { sceneVisionReady, useVTTStore } from "@/lib/vtt/vtt-store";
import {
	beginWallPress,
	computeWallDrag,
	pickWallGrab,
	resolveWallPoint,
	setWallDragging,
	WALL_MAGNET_SCREEN_PX,
	type WallPress,
	type WallSnapContext,
	wallEndpoints,
} from "@/lib/vtt/wall-edit";
import {
	commitWallMoves,
	finishWallDraft,
	toggleDoor,
} from "@/lib/vtt/wall-sync";
import {
	blockingWalls,
	doorIconRadius,
	doorWithinReach,
	hitTestDoorIcon,
	isOpenable,
	movementBlockingWalls,
	type VTTWall,
	type WallPoint,
} from "@/lib/vtt/walls";
import { fallenMark } from "./fallen-mark";
import { dashedRing, hiddenBadge, stackPlanTokens } from "./plan-token-layers";
import { mountPlanVitalFeedback } from "./plan-vital-feedback";
import type { SpawnToken } from "./use-own-character-entry";
import { usePlanAreaFx } from "./use-plan-area-fx";
import { usePlanSpellFx } from "./use-plan-spell-fx";
import { ownsPlayableToken } from "./use-player-turn";
import { useFrozenCast, useSpellSight } from "./use-spell-sight";
import {
	type PasteTokens,
	useVTTTokenClipboard,
} from "./use-vtt-token-clipboard";
import { VTTAttackResult } from "./vtt-attack-result";
import { VTTBattleWatch } from "./vtt-battle-watch";
import { VTTCombatPanel } from "./vtt-combat-panel";
import type { PassageActivate } from "./vtt-passage-arrival";
import {
	type VTTPlanCommands,
	VTTPlanDiscoveries,
} from "./vtt-plan-discoveries";
import { VTTPlanPlay } from "./vtt-plan-play";
import { VTTPlanTurn } from "./vtt-plan-turn";
import { VTTTokenStatusTooltip } from "./vtt-token-status-tooltip";

function paintPings(
	layer: Graphics,
	pings: readonly ActivePing[],
	now: number,
	context: PingPaintContext,
) {
	layer.clear();
	const labels: PingLabelSpec[] = [];
	for (const ping of pings) {
		const label = drawPing(layer, ping, now, context);
		if (label) labels.push(label);
	}
	syncPingLabels(layer, labels);
}

function paintTokenAuras(
	layer: Graphics,
	tokens: readonly VTTToken[],
	displays: ReadonlyMap<string, Container>,
	gridSize: number,
) {
	layer.clear();
	for (const token of tokens) {
		const display = displays.get(token.id);
		if (!display || token.auras.length === 0) continue;
		for (const aura of token.auras) {
			const auraRadius = aura.radius * gridSize;
			const colorHex = parseHexColor(aura.color, 0x38bdf8);
			layer.circle(display.position.x, display.position.y, auraRadius);
			layer.fill({ color: colorHex, alpha: aura.opacity ?? 0.25 });
			layer.circle(display.position.x, display.position.y, auraRadius);
			layer.stroke({ width: 1.5, color: colorHex, alpha: 0.6 });
		}
	}
}

function placeMarquee(
	el: HTMLDivElement | null,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
) {
	if (!el) return;
	const left = Math.min(x0, x1);
	const top = Math.min(y0, y1);
	const width = Math.abs(x1 - x0);
	const height = Math.abs(y1 - y0);
	if (width < 2 && height < 2) {
		el.style.display = "none";
		return;
	}
	el.style.display = "block";
	el.style.left = `${left}px`;
	el.style.top = `${top}px`;
	el.style.width = `${width}px`;
	el.style.height = `${height}px`;
}

function hideMarquee(el: HTMLDivElement | null) {
	if (el) el.style.display = "none";
}

function auraPoseSignature(
	tokens: readonly VTTToken[],
	displays: ReadonlyMap<string, Container>,
	gridSize: number,
) {
	let sig = String(gridSize);
	for (const token of tokens) {
		const display = displays.get(token.id);
		if (!display || token.auras.length === 0) continue;
		const auras = token.auras
			.map((aura) => `${aura.radius}:${aura.color}:${aura.opacity ?? ""}`)
			.join(",");
		sig += `|${token.id}:${display.position.x.toFixed(1)}:${display.position.y.toFixed(1)}:${auras}`;
	}
	return sig;
}

interface VTTCanvasProps {
	planCommands?: VTTPlanCommands;
	onSpawnToken?: SpawnToken;
	scene: VTTScene | null;
	characterOwners?: readonly VTTCharacterOwner[];
	/** Foto atual da ficha, por token. Sem a entrada, vale o avatar gravado. */
	tokenAvatars?: ReadonlyMap<string, string | null>;
	/** Um lote por tick do arrasto, com todos os tokens do grupo. */
	onBroadcastDragBatch?: (moves: DragMove[]) => void;
	onUpdateToken?: (
		tokenId: string,
		updates: Partial<VTTToken>,
	) => Promise<unknown>;
	/** Cola os tokens já deslocados. A persistência é o insert do spawn. */
	onPasteTokens?: PasteTokens;
	renderRoster?: (canSee: (token: VTTToken) => boolean) => ReactNode;
	onRequestDeleteTokens?: () => void;
	onBroadcastDrag?: (tokenId: string, x: number, y: number) => void;
	onBroadcastCursor?: (x: number, y: number) => void;
	onBroadcastRuler?: (measurement: VTTRulerMeasurement | null) => void;
	onBroadcastPing?: (ping: VTTPingEvent) => void;
	onBroadcastFog?: (path: VTTFogPath) => void;
	onBroadcastTemplate?: (
		template: VTTSpellTemplate | null,
		placed?: boolean,
	) => void;
	onRemoveTemplates?: (ids: string[]) => void;
	onPersistFog?: (paths: VTTFogPath[]) => void;
	onActivateScene?: PassageActivate;
}

/** Quanto a visão espera sem mudar antes de ser recalculada (rajada de setas). */
const VISION_SETTLE_MS = 120;
/** Casa mínima na tela ao localizar uma peça: menor, ela vira um ponto. */
const LOCATE_CELL_PX = 44;

const EMPTY_CHARACTER_OWNERS: readonly VTTCharacterOwner[] = [];
const EMPTY_TOKEN_AVATARS: ReadonlyMap<string, string | null> = new Map();

/**
 * Fantasma do token arrastado, acima da névoa. Com a visão congelada até soltar,
 * o token pode passar por área escura: quem arrasta precisa ver onde vai soltar.
 */
function destroyChildren(layer: Container | null) {
	if (!layer) return;
	for (const child of layer.removeChildren()) child.destroy({ children: true });
}

function inkTexts(root: Container | null): TokenInkText[] {
	if (!root) return [];
	const out: TokenInkText[] = [];
	const walk = (node: Container) => {
		if (node instanceof Text) {
			const bounds = node.getBounds();
			const rawSize = node.style.fontSize;
			const fontSize =
				typeof rawSize === "number"
					? rawSize
					: Number.parseFloat(String(rawSize));
			out.push({
				text: node.text,
				fontSize,
				scaleX: node.scale.x,
				localWidth: node.width,
				localHeight: node.height,
				boundsWidth: bounds.width,
				boundsHeight: bounds.height,
				boundsX: bounds.x,
				boundsY: bounds.y,
			});
		}
		for (const child of node.children) {
			if (child instanceof Container) walk(child);
		}
	};
	walk(root);
	return out;
}

function syncDragGhost(
	layer: Container,
	token: {
		id: string;
		name: string;
		sizeCells: number;
		avatarUrl?: string | null;
	},
	x: number,
	y: number,
	gridSize: number,
) {
	let ghost = layer.getChildByLabel(token.id) as Container | null;
	if (!ghost) {
		ghost = new Container();
		ghost.label = token.id;
		const radius = (token.sizeCells * gridSize) / 2;
		const disc = new Graphics();
		disc.circle(0, 0, radius);
		disc.fill({ color: 0x18181b, alpha: 0.9 });
		disc.stroke({ width: 2, color: 0xfafafa, alpha: 0.9 });
		ghost.addChild(disc);
		// Sem retrato, as letras usam a mesma fonte do token (unidades do mapa).
		// Com foto, não desenha iniciais: elas cobriam o rosto durante o arrasto.
		if (dragGhostShowsInitials(token.avatarUrl)) {
			const initials = new Text({
				text: tokenInitials(token.name),
				resolution: 4,
				style: new TextStyle({
					fill: 0xa855f7,
					fontFamily: "system-ui, sans-serif",
					fontSize: tokenInitialsFontSize(radius),
					fontWeight: "bold",
				}),
			});
			initials.anchor.set(0.5);
			ghost.addChild(initials);
		}
		layer.addChild(ghost);
	}
	ghost.position.set(x, y);
}

/**
 * Só em localhost/dev (ferramenta de teste, como `window.__vtt_store__`): conta
 * quantas vezes a textura da névoa foi refeita. `pnpm check:fog-drag` usa isso
 * para garantir que arrastar um token não refaz a névoa.
 */
function countFogRender() {
	if (typeof window === "undefined") return;
	const host = window.location.hostname;
	if (!import.meta.env.DEV && host !== "localhost" && host !== "127.0.0.1")
		return;
	const w = window as unknown as { __fog_renders__?: number };
	w.__fog_renders__ = (w.__fog_renders__ ?? 0) + 1;
}

export function VTTCanvas(props: VTTCanvasProps) {
	const [failed, setFailed] = useState(false);
	if (!failed) return <PlanCanvas {...props} onFailure={setFailed} />;

	return (
		<div className="absolute inset-x-4 top-32 bottom-20 grid place-items-center overflow-y-auto pl-16">
			<div className="max-w-sm space-y-3 rounded-2xl border border-border/70 bg-card/95 p-4 text-center backdrop-blur-md">
				<div role="alert" className="space-y-1">
					<h2 className="text-base font-semibold">
						Não foi possível exibir o mapa
					</h2>
					<p className="text-sm text-muted-foreground">
						Tente abrir a planta novamente sem sair da mesa.
					</p>
				</div>
				<Button type="button" size="touch" onClick={() => setFailed(false)}>
					Tentar novamente
				</Button>
			</div>
		</div>
	);
}

function PlanCanvas({
	onFailure,
	planCommands,
	scene,
	characterOwners = EMPTY_CHARACTER_OWNERS,
	tokenAvatars = EMPTY_TOKEN_AVATARS,
	onBroadcastDragBatch,
	onUpdateToken,
	onPasteTokens,
	renderRoster,
	onRequestDeleteTokens,
	onBroadcastDrag,
	onBroadcastCursor,
	onBroadcastRuler,
	onBroadcastPing,
	onBroadcastFog,
	onBroadcastTemplate,
	onRemoveTemplates,
	onPersistFog,
	onActivateScene,
	onSpawnToken,
}: VTTCanvasProps & { onFailure: (failed: true) => void }) {
	const { user } = useAuth();
	const containerRef = useRef<HTMLDivElement | null>(null);
	const appRef = useRef<Application | null>(null);
	const pickingAttackTargetRef = useRef(false);
	const placeMapMarkerRef = useRef<((point: WallPoint) => boolean) | null>(
		null,
	);
	const [rendererReady, setRendererReady] = useState(false);
	const worldContainerRef = useRef<Container | null>(null);
	const mapLayerRef = useRef<Container | null>(null);
	const studioSurfaceLayerRef = useRef<Container | null>(null);
	const studioFurnitureLayerRef = useRef<Container | null>(null);
	const gridLayerRef = useRef<Graphics | null>(null);
	const aurasLayerRef = useRef<Graphics | null>(null);
	const tokensLayerRef = useRef<Container | null>(null);
	const gmTokensLayerRef = useRef<Container | null>(null);
	const fogExplorationLayerRef = useRef<Graphics | null>(null);
	const visionMaskRef = useRef<Graphics | null>(null);
	const dragGhostLayerRef = useRef<Container | null>(null);
	const gmExploredLayerRef = useRef<Graphics | null>(null);
	const penumbraMaskRef = useRef<Graphics | null>(null);
	const fogOfWarLayerRef = useRef<Container | null>(null);
	const fogSpriteRef = useRef<Sprite | null>(null);
	const fogTextureRef = useRef<RenderTexture | null>(null);
	const fogBrushPreviewLayerRef = useRef<Graphics | null>(null);
	// Paredes (só mestre): um Graphics para todas + um para a prévia do desenho.
	const wallsLayerRef = useRef<Graphics | null>(null);
	const doorsLayerRef = useRef<Graphics | null>(null);
	const doorIconsTopRef = useRef<Graphics | null>(null);
	const wallPreviewLayerRef = useRef<Graphics | null>(null);
	const lightZonesLayerRef = useRef<Graphics | null>(null);
	const lightSourcesRef = useRef<ReturnType<typeof attachLightSources> | null>(
		null,
	);
	const lightPreviewLayerRef = useRef<Graphics | null>(null);
	const lightDragRef = useRef<{
		x: number;
		y: number;
		mode: LightToolMode;
		mount?: SconceMount;
	} | null>(null);
	const lightCursorRef = useRef<{ x: number; y: number } | null>(null);
	const lastLightClickRef = useRef<{ x: number; y: number; t: number } | null>(
		null,
	);
	const wallCursorRef = useRef<{ x: number; y: number } | null>(null);
	const lastWallClickRef = useRef<{ x: number; y: number; t: number } | null>(
		null,
	);
	// Arrasto de parede/vértice (clique ainda sem arrastar também mora aqui) e o
	// ponto onde o ímã encaixou por último (para só redesenhar quando mudar).
	const wallPressRef = useRef<WallPress | null>(null);
	const wallMagnetRef = useRef<{ x: number; y: number } | null>(null);
	const remoteRulersLayerRef = useRef<Graphics | null>(null);
	const remoteRulersLabelsRef = useRef<Container | null>(null);
	const measurementLayerRef = useRef<Graphics | null>(null);
	const measurementLabelsRef = useRef<Container | null>(null);
	const templatesLayerRef = useRef<Graphics | null>(null);
	const areaTargetsLayerRef = useRef<Graphics | null>(null);
	const areaImpactLayerRef = useRef<Graphics | null>(null);
	const spellLayerRef = useRef<Container | null>(null);
	const attackLabelRef = useRef<HTMLDivElement>(null);
	const vitalLayerRef = useRef<HTMLDivElement>(null);
	const vitality = useRef<ReturnType<typeof mountPlanVitalFeedback> | null>(
		null,
	);
	const templateLabelsRef = useRef<Container | null>(null);
	const moveTrailLayerRef = useRef<Graphics | null>(null);
	const moveTrailLabelsRef = useRef<Container | null>(null);
	const pingsLayerRef = useRef<Graphics | null>(null);
	const remoteCursorsLayerRef = useRef<Container | null>(null);

	// Display containers map for direct 60fps WebGL interpolation without React state thrashing
	const tokenDisplayObjectsRef = useRef<Map<string, Container>>(new Map());
	// Passo de seta em andamento (desliza em ~100 ms) e a seta de direção de cada
	// token: a direção gira direto no objeto, sem reconstruir os tokens.
	const stepTweensRef = useRef<Map<string, StepTween>>(new Map());
	const facingArrowsRef = useRef<Map<string, Graphics>>(new Map());
	// Alça de giro do token selecionado. Gira no ticker, igual à seta de direção.
	// Uma só: o primeiro token que o teclado já giraria. O desenho é em px de
	// tela; o zoom só muda escala, posição e hit (`layoutRotateHandles`).
	const rotateHandlesRef = useRef<Map<string, Container>>(new Map());
	const rotateHandleMetaRef = useRef<
		Map<string, { outer: number; edge: Container }>
	>(new Map());
	const rotateScaleSeenRef = useRef<number | null>(null);
	const layoutRotateHandlesRef = useRef<(scale: number) => void>(() => {});
	const rotateDragRef = useRef<{
		pointerId: number;
		grabbedId: string;
		starts: { id: string; rotation: number }[];
	} | null>(null);
	const paintAurasRef = useRef<() => void>(() => {});
	const auraPoseRef = useRef("");
	// Anel da vez: um Graphics no token ativo. Não entra no ticker.
	const turnRingRef = useRef<Graphics | null>(null);
	const turnRingTokenRef = useRef<string | null>(null);
	const turnRingSigRef = useRef("");
	const sceneRef = useRef(scene);
	sceneRef.current = scene;
	paintAurasRef.current = () => {
		const layer = aurasLayerRef.current;
		if (!layer) return;
		const liveTokens = useVTTStore.getState().tokens;
		const gridSize = sceneRef.current?.gridSize || 70;
		const sig = auraPoseSignature(
			liveTokens,
			tokenDisplayObjectsRef.current,
			gridSize,
		);
		if (sig === auraPoseRef.current) return;
		auraPoseRef.current = sig;
		paintTokenAuras(
			layer,
			liveTokens,
			tokenDisplayObjectsRef.current,
			gridSize,
		);
	};
	layoutRotateHandlesRef.current = (scale: number) => {
		for (const [id, handle] of rotateHandlesRef.current) {
			const meta = rotateHandleMetaRef.current.get(id);
			if (!meta) continue;
			const screen = rotateHandleScreen(meta.outer, scale);
			handle.scale.set(screen.counterScale);
			meta.edge.position.set(0, -screen.edgePx);
			handle.hitArea = new Circle(0, -screen.centerPx, screen.hitTouchPx);
		}
	};
	const paintTurnRingRef = useRef<() => void>(() => {});
	paintTurnRingRef.current = () => {
		const combat = useCombatStore.getState();
		const vtt = useVTTStore.getState();
		let tokenVis = "gm";
		if (!vtt.isGM) {
			tokenVis = "";
			for (const token of vtt.tokens) {
				tokenVis += `${token.id}:${token.layer}:${token.isHidden ? 1 : 0}|`;
			}
		}
		const turnExists = combat.turnId
			? combat.combatants.some((c) => c.id === combat.turnId)
			: false;
		const sig = `${combat.status}:${combat.round ?? ""}:${combat.turnId ?? ""}:${turnExists ? 1 : 0}:${tokenVis}`;
		const node = turnRingRef.current;
		const paintedId = turnRingTokenRef.current;
		const hostNow = paintedId
			? tokenDisplayObjectsRef.current.get(paintedId)
			: null;
		const attached = Boolean(node && hostNow && node.parent === hostNow);
		if (sig === turnRingSigRef.current && attached) return;

		if (node) {
			node.parent?.removeChild(node);
			node.destroy();
			turnRingRef.current = null;
			turnRingTokenRef.current = null;
		}
		turnRingSigRef.current = sig;
		const id = currentTurnRingTokenId();
		if (!id) return;
		const host = tokenDisplayObjectsRef.current.get(id);
		const token = vtt.tokens.find((item) => item.id === id);
		const grid = sceneRef.current?.gridSize || 70;
		if (!host || !token) return;
		const baseRadius = (token.sizeCells * grid) / 2;
		const tScale = Math.min(1, baseRadius / 35);
		const radius = baseRadius + 6 * tScale;
		const ring = new Graphics();
		ring.label = "turn-ring";
		ring.eventMode = "none";
		ring.circle(0, 0, radius);
		// Cor lida de --primary. O número só entra se a variável não existir.
		ring.stroke({
			width: 3 * tScale,
			color: cssVarColor("--primary", 0x6d28d9),
			alpha: 1,
		});
		host.addChild(ring);
		turnRingRef.current = ring;
		turnRingTokenRef.current = id;
	};

	// Interaction refs
	const isDraggingViewportRef = useRef(false);
	const [fingers] = useState(createPlanFingers);
	const pointerTypeRef = useRef("mouse");
	// O que um toque pode ter mudado até virar gesto de dois dedos.
	const beforeTouchRef = useRef<Pick<
		ReturnType<typeof useVTTStore.getState>,
		| "selectedTokenIds"
		| "activeTokenIdForMenu"
		| "activeMeasurement"
		| "selectedTemplateId"
		| "selectedWallIds"
		| "selectedLightZoneId"
	> | null>(null);
	// Toque que só age ao soltar, parado (ou onde parar, em `roams`).
	const heldTapRef = useRef<{
		pointerId: number;
		x: number;
		y: number;
		at: number;
		moved: boolean;
		roams: boolean;
		run: (up: PointerEvent) => void;
	} | null>(null);
	// Peça arrastada por um dedo: onde ele está e o que as barras cobrem.
	const touchDragRef = useRef<{
		at: { x: number; y: number };
		/** Último ponto fora da faixa da borda (ou onde o arrasto começou). */
		rest: { x: number; y: number };
		insets: ReturnType<typeof planInsets>;
		time: number;
	} | null>(null);
	const edgeFrameRef = useRef(0);
	const loupeRef = useRef<HTMLCanvasElement>(null);
	const viewportDragStartRef = useRef({ x: 0, y: 0 });
	const isSpaceHeldRef = useRef(false);
	const isAltHeldRef = useRef(false);
	const templateStartRef = useRef<{ x: number; y: number } | null>(null);
	const lastTokenTapRef = useRef<{ id: string; time: number } | null>(null);
	// Press that started on a token; shields it from the empty-area deselect
	// on the same DOM event and decides tap vs. drag when it ends.
	const tokenPressRef = useRef<TokenPress | null>(null);
	// Toque longo num token com status: Tooltip com a lista inteira (celular).
	const statusLongPressRef = useRef(
		createStatusLongPress((tokenId) => {
			const s = useVTTStore.getState();
			if (!s.draggedTokenId) s.setHoveredStatusTokenId(tokenId);
		}),
	);
	// Set when a touch tap opens the token panel, so the click the browser
	// synthesizes after that tap cannot land on the panel that just appeared.
	const swallowTapClickRef = useRef(false);

	// Fog Drawing refs
	const fogStrokeStartRef = useRef<{ x: number; y: number } | null>(null);
	const fogCurrentPointsRef = useRef<{ x: number; y: number }[]>([]);

	// Token Dragging refs
	const draggingTokenIdRef = useRef<string | null>(null);
	// A press on a token only becomes a drag once it leaves the tap slop
	// (TOKEN_TAP_SLOP_PX, tracked by tokenPressRef), so taps and double-taps
	// that open the token menu never nudge the token.
	const pendingTokenDragRef = useRef<{
		id: string;
		grabX: number;
		grabY: number;
		additive: boolean;
		members: { id: string; x: number; y: number }[];
	} | null>(null);
	const dragGroupRef = useRef<{
		grabX: number;
		grabY: number;
		members: { id: string; x: number; y: number }[];
	} | null>(null);
	const marqueeRef = useRef<{
		startX: number;
		startY: number;
		additive: boolean;
		moved: boolean;
	} | null>(null);
	const marqueeElRef = useRef<HTMLDivElement | null>(null);
	const rightPressRef = useRef<RightPress | null>(null);
	const characterOwnersRef = useRef(characterOwners);
	characterOwnersRef.current = characterOwners;
	const tokenAvatarsRef = useRef(tokenAvatars);
	tokenAvatarsRef.current = tokenAvatars;
	const onBroadcastRulerRef = useRef(onBroadcastRuler);
	onBroadcastRulerRef.current = onBroadcastRuler;
	const onUpdateTokenRef = useRef(onUpdateToken);
	onUpdateTokenRef.current = onUpdateToken;
	const { handleShortcut } = useVTTTokenClipboard({
		scene,
		userId: user?.id,
		onPaste: onPasteTokens,
		onRequestDelete: onRequestDeleteTokens,
	});
	const tokenShortcutRef = useRef(handleShortcut);
	tokenShortcutRef.current = handleShortcut;
	// Régua: aperto em andamento (clique vs. arrasto) e o último clique (duplo).
	const rulerPressRef = useRef<{
		x: number;
		y: number;
		moved: boolean;
		fresh: boolean;
	} | null>(null);
	const lastRulerClickRef = useRef<{ x: number; y: number; t: number } | null>(
		null,
	);
	const userIdRef = useRef(user?.id);
	userIdRef.current = user?.id;
	const userNameRef = useRef("Você");
	userNameRef.current = personName(user) ?? "Você";
	const onRemoveTemplatesRef = useRef(onRemoveTemplates);
	onRemoveTemplatesRef.current = onRemoveTemplates;
	const authorNameRef = useRef<string | null>(null);
	authorNameRef.current = personName(user);
	const lastBroadcastTimeRef = useRef(0);
	const lastCursorBroadcastRef = useRef(0);

	devCount("canvasRender");
	const setViewport = useVTTStore((s) => s.setViewport);
	const activeTool = useVTTStore((s) => s.activeTool);
	const activeLayer = useVTTStore((s) => s.activeLayer);
	const tokens = useVTTStore((s) => s.tokens);
	const linkedCharacterIds = tokens
		.map((token) => token.characterId)
		.filter((id): id is string => Boolean(id))
		.join("|");
	const linkedSheetHp = useRPGStore((s) =>
		selectLinkedSheetHpStamp(s.characters, linkedCharacterIds),
	);
	const selectedTokenIds = useVTTStore((s) => s.selectedTokenIds);
	const setSelectedTokenIds = useVTTStore((s) => s.setSelectedTokenIds);
	const setActiveTokenIdForMenu = useVTTStore((s) => s.setActiveTokenIdForMenu);
	const updateToken = useVTTStore((s) => s.updateToken);
	const updateTokens = useVTTStore((s) => s.updateTokens);
	const setActiveMeasurement = useVTTStore((s) => s.setActiveMeasurement);
	const setDraggedTokenIds = useVTTStore((s) => s.setDraggedTokenIds);
	const toggleSelectTokenId = useVTTStore((s) => s.toggleSelectTokenId);
	const fogPaths = useVTTStore((s) => s.fogPaths);
	const addFogPath = useVTTStore((s) => s.addFogPath);
	const activeFogTool = useVTTStore((s) => s.activeFogTool);
	const activeFogMode = useVTTStore((s) => s.activeFogMode);
	const fogBrushRadius = useVTTStore((s) => s.fogBrushRadius);
	const remoteMeasurements = useVTTStore((s) => s.remoteMeasurements);
	const userColor = useVTTStore((s) => s.userColor);
	const isGM = useVTTStore((s) => s.isGM);
	const canManageTokens = useVTTStore((s) => s.isGM || s.isCoGM);
	// Position and the remote target stay out of this key so a drag does not
	// destroy and recreate the sprite on every pointer move.
	const tokenAppearance = useMemo(() => tokensAppearanceKey(tokens), [tokens]);
	// Foto da ficha. A string só muda quando a url resolvida muda, então um
	// arrasto (x/y) não reconstrói o sprite. O mapa em si fica no ref.
	const tokenAvatarKey = useMemo(
		() => tokenAvatarMapKey(tokenAvatars),
		[tokenAvatars],
	);
	// Visão dos jogadores: o alcance vem da ficha (se definido) e as paredes
	// bloqueiam. A lista só é lida pelos efeitos via ref; o que dispara refazer a
	// névoa é a assinatura (visionSig), não qualquer token da mesa se mexer.
	const walls = useVTTStore((s) => s.walls);
	const spellWallsReady = useVTTStore((s) => s.wallsStatus === "ready");
	const terrain = useMemo(
		() => spellTerrain(scene ?? undefined, walls, spellWallsReady),
		[scene, walls, spellWallsReady],
	);
	// Só o que bloqueia agora: parede e porta fechada. Porta aberta deixa ver e passar.
	const blockers = useMemo(() => blockingWalls(walls), [walls]);
	// Luz padrão da cena e áreas de luz: o alcance de cada personagem depende da
	// luz do lugar onde ele está (dia, penumbra ou escuro).
	const sceneLight = toLightLevel(scene?.lightLevel);
	const lightZones = useVTTStore((s) => s.lightZones);
	const sheetVisionStamp = useRPGStore((s) =>
		selectLinkedVisionStamp(s.characters, linkedCharacterIds),
	);
	const sheetVision = useMemo(
		() => parseVisionStamp(sheetVisionStamp),
		[sheetVisionStamp],
	);
	const visionCell = scene?.gridSize || 70;
	// A visão só muda quando o movimento TERMINA: enquanto o token é arrastado, a
	// visão fica onde ele estava antes (arrastar sem soltar não revela o mapa).
	const draggedForVision = useVTTStore((s) => s.draggedTokenIds);
	const standingRef = useRef<Map<string, { x: number; y: number }>>(new Map());
	const visionReady = useVTTStore(sceneVisionReady);
	const visionList = useMemo(() => {
		if (!visionReady) return [];
		const standing = freezeDragged(
			tokens,
			new Set(draggedForVision),
			standingRef.current,
		);
		standingRef.current = standing;
		return visionSources(
			tokens,
			visionCell,
			(token) => {
				// A luz é a do lugar onde o token está para a visão (parado, não a
				// meio do arrasto).
				const at = standing.get(token.id) ?? token;
				return resolveTokenVisionCells(
					token,
					sheetVision,
					lightAt({ x: at.x, y: at.y }, lightZones, sceneLight, blockers),
				);
			},
			(token) => standing.get(token.id) ?? token,
		);
	}, [
		visionReady,
		tokens,
		visionCell,
		sheetVision,
		sceneLight,
		lightZones,
		blockers,
		draggedForVision,
	]);
	const visionListRef = useRef(visionList);
	visionListRef.current = visionList;
	const wallsRef = useRef(blockers);
	wallsRef.current = blockers;
	const tokenVisibility = useMemo(() => {
		noteVisionPass();
		return visibleTokenIds(tokens, isGM, scene, {
			sources: visionList,
			walls: blockers,
		});
	}, [tokens, isGM, scene, visionList, blockers]);
	const diagonalRule = useVTTStore((s) => s.diagonalRule);
	const activeTemplateKind = useVTTStore((s) => s.activeTemplateKind);
	const previewTemplate = useVTTStore((s) => s.previewTemplate);
	const placedTemplates = useVTTStore((s) => s.placedTemplates);
	const remoteTemplates = useVTTStore((s) => s.remoteTemplates);
	const remoteTemplatePreviews = useVTTStore((s) => s.remoteTemplatePreviews);
	const selectedTemplateId = useVTTStore((s) => s.selectedTemplateId);
	const setPreviewTemplate = useVTTStore((s) => s.setPreviewTemplate);
	const addPlacedTemplate = useVTTStore((s) => s.addPlacedTemplate);
	const selectedWallIds = useVTTStore((s) => s.selectedWallIds);
	const wallDraft = useVTTStore((s) => s.wallDraft);

	// 1. Initialize PixiJS Application
	useEffect(() => {
		if (!containerRef.current) return;

		let tickerCallback: (() => void) | null = null;
		let stopPingLoop: (() => void) | null = null;
		let stopRemoteCursors: (() => void) | null = null;

		function mount(app: Application) {
			appRef.current = app;

			// Setup hierarchical containers
			const world = new Container();
			worldContainerRef.current = world;
			app.stage.addChild(world);

			const mapLayer = new Container();
			mapLayerRef.current = mapLayer;
			world.addChild(mapLayer);

			const studioSurfaceLayer = new Container();
			studioSurfaceLayer.eventMode = "none";
			studioSurfaceLayerRef.current = studioSurfaceLayer;
			world.addChild(studioSurfaceLayer);

			const studioFurnitureLayer = new Container();
			studioFurnitureLayer.eventMode = "none";
			studioFurnitureLayerRef.current = studioFurnitureLayer;
			world.addChild(studioFurnitureLayer);

			const lightSourcesLayer = new Container();
			lightSourcesLayer.eventMode = "none";
			world.addChild(lightSourcesLayer);
			lightSourcesRef.current = attachLightSources(
				app,
				lightSourcesLayer,
				world,
			);

			const aurasLayer = new Graphics();
			aurasLayerRef.current = aurasLayer;
			world.addChild(aurasLayer);

			const gridLayer = new Graphics();
			gridLayerRef.current = gridLayer;
			world.addChild(gridLayer);

			// Portas: objeto do mapa que todo mundo vê, abaixo dos tokens e da névoa.
			const doorsLayer = new Graphics();
			doorsLayer.eventMode = "none";
			doorsLayerRef.current = doorsLayer;
			world.addChild(doorsLayer);

			const tokensLayer = new Container();
			tokensLayerRef.current = tokensLayer;
			world.addChild(tokensLayer);

			const areaImpact = new Graphics();
			areaImpact.eventMode = "none";
			areaImpactLayerRef.current = areaImpact;
			world.addChild(areaImpact);

			// Magias: acima dos tokens e abaixo da névoa, que esconde o resto.
			const spellLayer = new Container();
			spellLayer.eventMode = "none";
			spellLayerRef.current = spellLayer;
			world.addChild(spellLayer);

			const gmTokensLayer = new Container();
			gmTokensLayerRef.current = gmTokensLayer;
			world.addChild(gmTokensLayer);

			// Exploration Penumbra overlay (intermediate layer for visited regions)
			const fogExplorationLayer = new Graphics();
			fogExplorationLayerRef.current = fogExplorationLayer;
			world.addChild(fogExplorationLayer);

			// Véu da névoa: a textura é pintada à parte, para o revelar não furar o mapa.
			const fogOfWarLayer = new Container();
			const fogSprite = new Sprite(Texture.EMPTY);
			fogSpriteRef.current = fogSprite;
			fogOfWarLayer.addChild(fogSprite);
			fogOfWarLayerRef.current = fogOfWarLayer;
			world.addChild(fogOfWarLayer);

			// Ícones das portas ACIMA da névoa (mestre e modo Exploração): em cima da
			// parede, que é a borda da visão, o ícone abaixo da névoa saía cortado.
			const doorIconsTop = new Graphics();
			doorIconsTop.eventMode = "none";
			doorIconsTopRef.current = doorIconsTop;
			world.addChild(doorIconsTop);

			// Só o mestre: realce do que os jogadores já exploraram e da visão atual.
			// Fica acima do véu do mestre e abaixo das peças dele (stackPlanTokens).
			const gmExploredLayer = new Graphics();
			gmExploredLayer.eventMode = "none";
			gmExploredLayerRef.current = gmExploredLayer;
			world.addChild(gmExploredLayer);

			// Fantasma do token arrastado (acima da névoa).
			const dragGhostLayer = new Container();
			dragGhostLayer.eventMode = "none";
			dragGhostLayerRef.current = dragGhostLayer;
			world.addChild(dragGhostLayer);

			// Máscara da visão (recorta a névoa opaca). Fica no mundo para herdar zoom
			// e pan, mas não desenha nada por si só.
			const visionMask = new Graphics();
			visionMaskRef.current = visionMask;
			world.addChild(visionMask);

			// Máscara da penumbra: só o que se enxerga AGORA (a da névoa também leva o
			// que já foi explorado). Recortar com cut() quebrava quando as visões de
			// dois personagens se sobrepunham.
			const penumbraMask = new Graphics();
			penumbraMaskRef.current = penumbraMask;
			world.addChild(penumbraMask);

			const fogBrushPreviewLayer = new Graphics();
			fogBrushPreviewLayerRef.current = fogBrushPreviewLayer;
			world.addChild(fogBrushPreviewLayer);

			// Paredes por cima da névoa: o mestre as vê mesmo em área escondida.
			const wallsLayer = new Graphics();
			wallsLayerRef.current = wallsLayer;
			world.addChild(wallsLayer);

			const wallPreviewLayer = new Graphics();
			wallPreviewLayerRef.current = wallPreviewLayer;
			world.addChild(wallPreviewLayer);

			// Áreas de luz (só o mestre as vê) e a prévia do desenho de uma nova.
			const lightZonesLayer = new Graphics();
			lightZonesLayer.eventMode = "none";
			lightZonesLayerRef.current = lightZonesLayer;
			world.addChild(lightZonesLayer);

			const lightPreviewLayer = new Graphics();
			lightPreviewLayer.eventMode = "none";
			lightPreviewLayerRef.current = lightPreviewLayer;
			world.addChild(lightPreviewLayer);

			const templatesLayer = new Graphics();
			templatesLayerRef.current = templatesLayer;
			world.addChild(templatesLayer);

			const areaTargets = new Graphics();
			areaTargets.eventMode = "none";
			areaTargetsLayerRef.current = areaTargets;
			world.addChild(areaTargets);

			const templateLabels = new Container();
			templateLabelsRef.current = templateLabels;
			world.addChild(templateLabels);

			const moveTrailLayer = new Graphics();
			moveTrailLayerRef.current = moveTrailLayer;
			world.addChild(moveTrailLayer);

			const moveTrailLabels = new Container();
			moveTrailLabelsRef.current = moveTrailLabels;
			world.addChild(moveTrailLabels);

			const remoteRulersLayer = new Graphics();
			remoteRulersLayerRef.current = remoteRulersLayer;
			world.addChild(remoteRulersLayer);

			const remoteRulersLabels = new Container();
			remoteRulersLabelsRef.current = remoteRulersLabels;
			world.addChild(remoteRulersLabels);

			const measurementLayer = new Graphics();
			measurementLayerRef.current = measurementLayer;
			world.addChild(measurementLayer);

			const measurementLabels = new Container();
			measurementLabelsRef.current = measurementLabels;
			world.addChild(measurementLabels);

			const pingsLayer = new Graphics();
			pingsLayerRef.current = pingsLayer;
			world.addChild(pingsLayer);

			// O callback entra no ticker do Pixi só enquanto houver ping e sai
			// quando a lista esvazia. O frame lê o store, sem re-render do React.
			// Fica neste init porque o app WebGL ainda não existe no render.
			// Cor de quem pingou e, no destaque, onde está o token (só se você o vê:
			// um token escondido ou fora da sua visão não ganha setas).
			const pingContext: PingPaintContext = {
				resolveColor: (hex) => parseHexColor(hex, 0xa855f7),
				resolveToken: (id) => {
					const display = tokenDisplayObjectsRef.current.get(id);
					if (!display || !display.visible) return null;
					const token = useVTTStore
						.getState()
						.tokens.find((item) => item.id === id);
					if (!token) return null;
					const cell = sceneRef.current?.gridSize || 70;
					return {
						x: display.position.x,
						y: display.position.y,
						radius: ((token.sizeCells > 0 ? token.sizeCells : 1) * cell) / 2,
					};
				},
			};
			const pingLoop = createPingAnimationLoop({
				now: () => Date.now(),
				getPings: () => useVTTStore.getState().activePings,
				removeIds: (ids) => {
					const { removePing } = useVTTStore.getState();
					for (const id of ids) removePing(id);
				},
				draw: (pings, now) => {
					notePingPaint();
					paintPings(pingsLayer, pings, now, {
						...pingContext,
						reducedMotion: prefersReducedMotion(),
						zoom: useVTTStore.getState().viewport.scale,
					});
				},
				clear: () => {
					pingsLayer.clear();
					syncPingLabels(pingsLayer, []);
				},
				addTicker: (tick) => {
					app.ticker.add(tick);
				},
				removeTicker: (tick) => {
					app.ticker.remove(tick);
				},
				onStats: publishPingLoopStats,
			});
			const unsubscribePings = useVTTStore.subscribe((state, previous) => {
				if (state.activePings !== previous.activePings) pingLoop.sync();
			});
			pingLoop.sync();
			stopPingLoop = () => {
				unsubscribePings();
				pingLoop.stop();
			};

			const remoteCursorsLayer = new Container();
			remoteCursorsLayerRef.current = remoteCursorsLayer;
			world.addChild(remoteCursorsLayer);
			// Cursores dos outros: desenho e suavizado em `remote-cursor-layer.ts`.
			stopRemoteCursors = attachRemoteCursors(remoteCursorsLayer, app.ticker);

			// Initial viewport position
			const initVp = useVTTStore.getState().viewport;
			world.position.set(initVp.x, initVp.y);
			world.scale.set(initVp.scale);

			// 60FPS pose. The pointer owns a dragged token. A remote target eases.
			// Anything else sits on x/y. Rebuilding the sprite here is what made
			// the token jump back and forth.
			if (vitalLayerRef.current) {
				vitality.current = mountPlanVitalFeedback(vitalLayerRef.current, () => {
					const state = useVTTStore.getState();
					return {
						scene: sceneRef.current,
						state,
						screen: app.screen,
						sprites: tokenDisplayObjectsRef.current,
						visionReady: sceneVisionReady(state),
						sees: (p) =>
							isSeenByAny(p, visionListRef.current, wallsRef.current),
					};
				});
			}
			tickerCallback = () => {
				const state = useVTTStore.getState();
				let moved = false;

				for (const t of state.tokens) {
					const displayObj = tokenDisplayObjectsRef.current.get(t.id);
					if (!displayObj) continue;
					const pose = tokenPose(
						t,
						state.draggedTokenId,
						state.draggedTokenIds,
					);
					const arrow = facingArrowsRef.current.get(t.id);
					const handle = rotateHandlesRef.current.get(t.id);
					if (arrow || handle) {
						const facing = facingRadians(t);
						if (arrow && arrow.rotation !== facing) arrow.rotation = facing;
						if (handle && handle.rotation !== facing) handle.rotation = facing;
					}
					if (pose.mode === "drag") {
						stepTweensRef.current.delete(t.id);
						continue;
					}
					if (pose.mode === "place") {
						const tween = stepTweensRef.current.get(t.id);
						if (tween && tweenTargets(tween, pose)) {
							const sample = sampleStepTween(tween, performance.now());
							displayObj.position.set(sample.x, sample.y);
							if (sample.done) stepTweensRef.current.delete(t.id);
							moved = true;
							continue;
						}
						if (tween) stepTweensRef.current.delete(t.id);
						if (displayObj.x !== pose.x || displayObj.y !== pose.y) {
							displayObj.position.set(pose.x, pose.y);
							moved = true;
						}
						continue;
					}
					stepTweensRef.current.delete(t.id);
					const dx = pose.x - displayObj.x;
					const dy = pose.y - displayObj.y;
					if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
						displayObj.x += dx * 0.35;
						displayObj.y += dy * 0.35;
						moved = true;
					} else if (displayObj.x !== pose.x || displayObj.y !== pose.y) {
						displayObj.position.set(pose.x, pose.y);
						moved = true;
					}
				}
				if (moved) paintAurasRef.current();
				vitality.current?.paint();
			};

			app.ticker.add(tickerCallback);
			devExposeTokenPos((id) => {
				const display = tokenDisplayObjectsRef.current.get(id);
				return display ? { x: display.x, y: display.y } : null;
			});
			devExposeTokenInk((id) => {
				const display = tokenDisplayObjectsRef.current.get(id);
				if (!display) return null;
				const bounds = display.getBounds();
				const ghost = dragGhostLayerRef.current?.getChildByLabel(id) ?? null;
				return {
					x: display.x,
					y: display.y,
					worldScaleX: display.worldTransform.a,
					worldScaleY: display.worldTransform.d,
					boundsWidth: bounds.width,
					boundsHeight: bounds.height,
					boundsX: bounds.x,
					boundsY: bounds.y,
					texts: inkTexts(display),
					ghost: ghost instanceof Container ? inkTexts(ghost) : [],
				};
			});
			devExposeFacing((id) => {
				const arrow = facingArrowsRef.current.get(id);
				if (!arrow) return null;
				const degrees = (arrow.rotation * 180) / Math.PI;
				return Math.round(((degrees % 360) + 360) % 360);
			});
			setRendererReady(true);
		}

		const stopRenderer = startPlanRenderer(
			containerRef.current,
			mount,
			onFailure,
		);

		return () => {
			vitality.current?.dispose();
			vitality.current = null;
			stopPingLoop?.();
			stopPingLoop = null;
			stopRemoteCursors?.();
			stopRemoteCursors = null;
			lightSourcesRef.current?.destroy();
			lightSourcesRef.current = null;
			if (appRef.current) {
				if (tickerCallback) {
					appRef.current.ticker.remove(tickerCallback);
				}
				fogTextureRef.current?.destroy(true);
				fogTextureRef.current = null;
				clearStatusIconTextures();
				appRef.current = null;
			}
			stopRenderer();
		};
	}, [onFailure]);

	// A ordem das camadas é estado do Pixi: muda quando a pessoa vira mestre ou
	// perde o acesso, antes de o próximo quadro ser pintado.
	useLayoutEffect(() => {
		const world = worldContainerRef.current;
		if (!rendererReady || !world) return;
		stackPlanTokens(
			world,
			[
				tokensLayerRef.current,
				areaImpactLayerRef.current,
				spellLayerRef.current,
				gmTokensLayerRef.current,
			],
			{
				fog: fogExplorationLayerRef.current,
				staffTop: gmExploredLayerRef.current,
			},
			isGM,
		);
	}, [rendererReady, isGM]);

	// 2. Sync Viewport transformations to PixiJS world container.
	// A alça é desenhada uma vez em px de tela. O zoom do mundo mudaria o
	// tamanho dela se a escala e o afastamento da borda não acompanhassem.
	// Isso é estado do grafo Pixi, não estado derivado do React: este efeito
	// já empurra o viewport para o mundo, e só aqui a alça é reposicionada —
	// apenas quando o zoom muda. Pan não mexe nela, e os tokens não são
	// reconstruídos. Vai direto da store ao Pixi: passar por um render do React a
	// cada quadro era o que fazia a pinça e o arrasto engasgarem no celular.
	useLayoutEffect(() => {
		if (!rendererReady) return;
		const place = () => {
			const world = worldContainerRef.current;
			if (!world) return;
			const { x, y, scale } = useVTTStore.getState().viewport;
			world.position.set(x, y);
			world.scale.set(scale);
			if (rotateScaleSeenRef.current !== scale) {
				rotateScaleSeenRef.current = scale;
				layoutRotateHandlesRef.current(scale);
			}
		};
		place();
		return useVTTStore.subscribe((state, previous) => {
			if (state.viewport !== previous.viewport) place();
		});
	}, [rendererReady]);

	useEffect(() => {
		const app = appRef.current;
		const canvas = loupeRef.current;
		if (!rendererReady || !app || !canvas) return;
		return attachDragLoupe(app, canvas, () => {
			const id = draggingTokenIdRef.current;
			const shown = id && tokenDisplayObjectsRef.current.get(id);
			const drag = touchDragRef.current;
			const current = sceneRef.current;
			const token =
				id && useVTTStore.getState().tokens.find((item) => item.id === id);
			if (!drag || !shown || !token || !current) return null;
			const { x, y, scale } = useVTTStore.getState().viewport;
			const landing = snapToGrid(
				shown.position,
				current.gridType,
				current.gridSize,
				token.sizeCells,
				{ x: current.gridOffsetX ?? 0, y: current.gridOffsetY ?? 0 },
			);
			return {
				piece: { x: x + shown.x * scale, y: y + shown.y * scale },
				landing: { x: x + landing.x * scale, y: y + landing.y * scale },
				size: token.sizeCells * current.gridSize * scale,
				top: drag.insets.top,
			};
		});
	}, [rendererReady]);

	// Só os campos que desenham mapa e grid: mexer em nome, névoa ou ordem da
	// cena não redesenha o grid (e arrastar a célula redesenha só o grid).
	const sceneMapImageUrl = scene?.mapImageUrl;
	const studioSurfaceEffects = scene?.studioSurfaceEffects;
	const studioWater = scene?.studioWater;
	const sceneGridType = scene?.gridType;
	const sceneGridSize = scene?.gridSize;
	const sceneGridColor = scene?.gridColor;
	const sceneGridOpacity = scene?.gridOpacity;
	const sceneGridOffsetX = scene?.gridOffsetX ?? 0;
	const sceneGridOffsetY = scene?.gridOffsetY ?? 0;
	const sceneWidth = scene?.width;
	const sceneHeight = scene?.height;
	const sceneMapScale = scene?.mapScale ?? 1;
	// 3a. Mapa (imagem ou fundo): só quando a imagem, o tamanho ou a escala mudam.
	// sceneMapScale entra nas deps de propósito: o grafo Pixi (Sprite/Graphics no
	// mapLayer) é estado imperativo fora do React. Sem este efeito, mudar a escala
	// na store não redimensiona o sprite nem o fundo — não há "derived state" a
	// sincronizar entre hooks, e sim um side-effect no scene graph externo.
	useEffect(() => {
		if (!rendererReady) return;
		const mapLayer = mapLayerRef.current;
		if (!appRef.current || !mapLayer) return;
		let cancelled = false;
		mapLayer.removeChildren();
		if (sceneWidth === undefined || sceneHeight === undefined) return;
		const drawWidth = sceneWidth * sceneMapScale;
		const drawHeight = sceneHeight * sceneMapScale;

		// Render Map Background Image if present
		if (sceneMapImageUrl) {
			Assets.load(sceneMapImageUrl)
				.then((texture) => {
					if (cancelled || mapLayer.destroyed) return;
					mapLayer.removeChildren();
					const sprite = new Sprite(texture);
					sprite.width = drawWidth;
					sprite.height = drawHeight;
					mapLayer.addChild(sprite);
				})
				.catch((err) => {
					console.warn("Falha ao carregar textura do mapa VTT:", err);
				});
		} else {
			const bg = new Graphics();
			bg.rect(0, 0, drawWidth, drawHeight);
			const palette = document.createElement("canvas").getContext("2d");
			if (palette && containerRef.current) {
				palette.fillStyle = getComputedStyle(containerRef.current).color;
				palette.fillRect(0, 0, 1, 1);
				const [r, g, b] = palette.getImageData(0, 0, 1, 1).data;
				bg.fill({ color: (r << 16) | (g << 8) | b, alpha: 0.04 });
			}
			mapLayer.addChild(bg);
		}

		return () => {
			cancelled = true;
		};
	}, [sceneMapImageUrl, sceneWidth, sceneHeight, sceneMapScale, rendererReady]);

	useEffect(() => {
		const app = appRef.current;
		const world = worldContainerRef.current;
		const layer = studioSurfaceLayerRef.current;
		if (
			!rendererReady ||
			!app ||
			!world ||
			!layer ||
			!sceneMapImageUrl ||
			!sceneWidth ||
			!sceneHeight
		)
			return;
		return attachStudioSurfaceLayer({
			app,
			world,
			layer,
			width: sceneWidth * sceneMapScale,
			height: sceneHeight * sceneMapScale,
			effects: studioSurfaceEffects,
			water: studioWater,
		});
	}, [
		rendererReady,
		sceneMapImageUrl,
		sceneWidth,
		sceneHeight,
		sceneMapScale,
		studioSurfaceEffects,
		studioWater,
	]);

	const studioFurniture = scene?.studioFurniture;
	useEffect(() => {
		const layer = studioFurnitureLayerRef.current;
		if (!rendererReady || !layer) return;
		let cancelled = false;
		if (
			studioFurniture?.length &&
			sceneWidth !== undefined &&
			sceneHeight !== undefined
		) {
			const width = sceneWidth * sceneMapScale;
			const height = sceneHeight * sceneMapScale;
			void Promise.all(
				studioFurniture.map(async ({ kind, point, size, angle }) => {
					if (isStudioStructure(kind)) return null;
					try {
						const texture = await Assets.load<Texture>(objectArt(kind));
						return { texture, point, size, angle };
					} catch (error) {
						console.warn("Falha ao carregar objeto da cena:", kind, error);
						return null;
					}
				}),
			).then((objects) => {
				if (cancelled || layer.destroyed) return;
				for (const object of objects) {
					if (!object) continue;
					const { texture, point, size, angle } = object;
					const sprite = new Sprite(texture);
					sprite.anchor.set(0.5);
					sprite.position.set(point.x * width, point.y * height);
					sprite.scale.set(
						(size * width) / Math.max(1, texture.width, texture.height),
					);
					sprite.angle = angle;
					layer.addChild(sprite);
				}
			});
		}
		return () => {
			cancelled = true;
			if (!layer.destroyed) {
				for (const child of layer.removeChildren()) child.destroy();
			}
		};
	}, [rendererReady, studioFurniture, sceneWidth, sceneHeight, sceneMapScale]);

	useEffect(() => {
		const mapLayer = mapLayerRef.current;
		const furnitureLayer = studioFurnitureLayerRef.current;
		const surfaceLayer = studioSurfaceLayerRef.current;
		if (!rendererReady || !mapLayer || !furnitureLayer || !surfaceLayer) return;
		const brightness = 1 - LIGHT_LEVEL_SHADE[sceneLight];
		mapLayer.tint =
			furnitureLayer.tint =
			surfaceLayer.tint =
				[brightness, brightness, brightness];
	}, [rendererReady, sceneLight]);

	// 3b. Grid procedural: redesenha só quando célula, offset, tipo, cor,
	// opacidade ou escala mudam. Arrastar a célula/offset não recarrega o mapa.
	// Mesma justificativa Pixi: Graphics do gridLayer é externo ao React; a escala
	// altera o retângulo do grid (width/height * mapScale).
	useEffect(() => {
		if (!rendererReady) return;
		const grid = gridLayerRef.current;
		if (!appRef.current || !grid) return;
		grid.clear();
		if (
			sceneGridType === undefined ||
			sceneGridSize === undefined ||
			sceneGridColor === undefined ||
			sceneGridOpacity === undefined ||
			sceneWidth === undefined ||
			sceneHeight === undefined
		)
			return;

		const drawWidth = sceneWidth * sceneMapScale;
		const drawHeight = sceneHeight * sceneMapScale;

		// Draw Procedural Grid
		if (sceneGridType === "none" || sceneGridSize <= 0 || sceneGridOpacity <= 0)
			return;

		const colorHex = parseHexColor(sceneGridColor, 0xffffff);

		const gridOrigin = { x: sceneGridOffsetX, y: sceneGridOffsetY };
		if (sceneGridType === "square") {
			const lines = squareGridLines(
				drawWidth,
				drawHeight,
				sceneGridSize,
				gridOrigin,
			);
			grid.beginPath();
			for (const x of lines.xs) {
				grid.moveTo(x, 0);
				grid.lineTo(x, drawHeight);
			}
			for (const y of lines.ys) {
				grid.moveTo(0, y);
				grid.lineTo(drawWidth, y);
			}
			grid.stroke({ width: 1, color: colorHex, alpha: sceneGridOpacity });
		} else if (sceneGridType === "hex_pointy") {
			const r = sceneGridSize / 2;
			grid.beginPath();
			for (const center of pointyHexCenters(
				drawWidth,
				drawHeight,
				sceneGridSize,
				gridOrigin,
			)) {
				const corners = getPointyHexCorners(center.x, center.y, r);
				grid.moveTo(corners[0].x, corners[0].y);
				for (let i = 1; i < 6; i++) {
					grid.lineTo(corners[i].x, corners[i].y);
				}
				grid.closePath();
			}
			grid.stroke({ width: 1, color: colorHex, alpha: sceneGridOpacity });
		} else if (sceneGridType === "hex_flat") {
			const r = sceneGridSize / 2;
			grid.beginPath();
			for (const center of flatHexCenters(
				drawWidth,
				drawHeight,
				sceneGridSize,
				gridOrigin,
			)) {
				const corners = getFlatHexCorners(center.x, center.y, r);
				grid.moveTo(corners[0].x, corners[0].y);
				for (let i = 1; i < 6; i++) {
					grid.lineTo(corners[i].x, corners[i].y);
				}
				grid.closePath();
			}
			grid.stroke({ width: 1, color: colorHex, alpha: sceneGridOpacity });
		}
	}, [
		sceneGridType,
		sceneGridSize,
		sceneGridColor,
		sceneGridOpacity,
		sceneGridOffsetX,
		sceneGridOffsetY,
		sceneWidth,
		sceneHeight,
		sceneMapScale,
		rendererReady,
	]);

	// 4. Render Tokens and Auras on the Stage (with exploration visibility & layer isolation)
	// tokenAppearance, tokenAvatarKey e tokenVisibility são a chave de redesenho.
	// x/y e o alvo remoto ficam de fora: incluí-los destruía o sprite a cada
	// movimento e o ticker puxava o token de volta para o outro lado. A foto da
	// ficha entra só em tokenAvatarKey.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a chave acima é a dependência; o efeito lê os tokens na hora pelo store.
	useEffect(() => {
		if (!rendererReady) return;
		if (
			!tokensLayerRef.current ||
			!gmTokensLayerRef.current ||
			!aurasLayerRef.current ||
			!scene
		)
			return;

		const tokensLayer = tokensLayerRef.current;
		const gmTokensLayer = gmTokensLayerRef.current;
		// Latest list. x/y updates do not rerun this effect, so the tokens
		// closed over from render would be from the last time the drawing changed.
		const liveTokens = useVTTStore.getState().tokens;

		devCount("tokenRebuild");
		tokensLayer.removeChildren();
		gmTokensLayer.removeChildren();
		tokenDisplayObjectsRef.current.clear();
		facingArrowsRef.current.clear();
		rotateHandlesRef.current.clear();
		rotateHandleMetaRef.current.clear();
		stepTweensRef.current.clear();

		const gridSize = scene.gridSize || 70;
		const foreground = cssVarColor("--foreground", 0xfafafa);
		const background = cssVarColor("--background", 0x18181b);
		const hpFill = cssVarColor("--primary", foreground);
		const liveForHandle = useVTTStore.getState();
		const rotateAnchorId =
			liveForHandle.activeTool === "select"
				? (rotateHandleAnchor(
						keyboardMovers(
							selectedTokenIds,
							liveTokens.map((item) => ({
								id: item.id,
								x: item.x,
								y: item.y,
								sizeCells: item.sizeCells,
								isLocked: item.isLocked,
								canMove:
									canControlVTTToken(
										item,
										user?.id,
										canManageTokens,
										characterOwners,
									) &&
									canSelectTokenLayer(liveForHandle.activeLayer, item.layer),
							})),
						),
					)?.id ?? null)
				: null;
		// Celular/toque: 1 ícone de status maior + "+N" (lido por render, não
		// por frame).
		const compactStatus =
			typeof window !== "undefined" &&
			window.matchMedia?.("(max-width: 639px), (pointer: coarse)").matches ===
				true;

		const nextVitals = new Map<string, TokenVitals>();
		for (const token of liveTokens) {
			// Security filter: GM layer tokens are NEVER added to player view
			if (token.layer === "gm" && !isGM) continue;
			if (token.isHidden && !isGM) continue;

			// Exploration Mode Line-of-Sight check for Players:
			// If fog and exploration are active, NPCs / monsters outside active player vision radius are hidden
			if (!isGM && scene.fogEnabled && scene.fogExploration) {
				const isPlayerControlled =
					token.characterId ||
					(token.controlledBy && token.controlledBy.length > 0);
				if (!isPlayerControlled) {
					// Monstro só aparece se alguém que enxerga o vê: no alcance e sem parede no meio.
					const isInActiveVision = isSeenByAny(
						{ x: token.x, y: token.y },
						visionListRef.current,
						wallsRef.current,
					);

					if (!isInActiveVision) {
						continue; // Hide enemy/monster in explored penumbra
					}
				}
			}

			const isGMLayer = token.layer === "gm";
			const tokenRadius = (token.sizeCells * gridSize) / 2;
			const tokenScale = Math.max(0.15, Math.min(1, tokenRadius / 38));
			const isSelected = selectedTokenIds.includes(token.id);
			const status = summarizeConditions(token.conditions);
			const hasStatusRow = status.visible.length > 0;
			const disc = scaledStatusDiscMetrics(tokenRadius, compactStatus);

			// 4.2 Token Container
			const tokenContainer = new Container();
			tokenContainer.position.set(token.x, token.y);
			tokenContainer.eventMode = "static";
			const canControl = canControlVTTToken(
				token,
				user?.id,
				canManageTokens,
				characterOwners,
			);
			tokenContainer.cursor =
				token.isLocked || !canControl ? "default" : "grab";
			// Só quem conduz recebe a peça oculta. Ela fica legível e leva o contorno
			// tracejado, em vez de sumir no mapa.
			const concealed = isGMLayer || token.isHidden;
			tokenContainer.alpha = concealed ? 0.88 : 1;

			// Register in display objects map for zero-thrash GPU interpolation
			tokenDisplayObjectsRef.current.set(token.id, tokenContainer);

			// Base circular background
			const bg = new Graphics();
			bg.circle(0, 0, tokenRadius);
			bg.fill({ color: isGMLayer ? 0x2e1065 : 0x18181b });
			tokenContainer.addChild(bg);

			// Foto atual da ficha, com o avatar gravado de reserva.
			const avatarUrl = shownTokenAvatarUrl(token, tokenAvatarsRef.current);
			if (avatarUrl) {
				Assets.load(avatarUrl)
					.then((tex) => {
						const sprite = new Sprite(tex);
						sprite.anchor.set(0.5);
						sprite.scale.set(
							tokenAvatarCoverScale(tokenRadius * 2, tex.width, tex.height),
						);

						const mask = new Graphics();
						mask.circle(0, 0, Math.max(1, tokenRadius - 1 * tokenScale));
						mask.fill({ color: 0xffffff });
						sprite.mask = mask;

						tokenContainer.addChildAt(mask, 1);
						tokenContainer.addChildAt(sprite, 2);
					})
					.catch(() => {
						const initials = tokenInitials(token.name);
						const text = new Text({
							text: initials,
							resolution: 4,
							style: new TextStyle({
								fontFamily: "system-ui, sans-serif",
								fontSize: tokenInitialsFontSize(tokenRadius),
								fontWeight: "bold",
								fill: "#ffffff",
							}),
						});
						text.anchor.set(0.5);
						tokenContainer.addChild(text);
					});
			} else {
				const initials = tokenInitials(token.name);
				const text = new Text({
					text: initials,
					resolution: 4,
					style: new TextStyle({
						fontFamily: "system-ui, sans-serif",
						fontSize: tokenInitialsFontSize(tokenRadius),
						fontWeight: "bold",
						fill: isGMLayer ? "#c084fc" : "#a855f7",
					}),
				});
				text.anchor.set(0.5);
				tokenContainer.addChild(text);
			}

			// Border Ring
			// Seleção > status (2px na cor do 1º status) > anel padrão.
			const ringStyle = tokenRingStyle(token.conditions, isSelected, isGMLayer);
			if (concealed) {
				tokenContainer.addChild(
					dashedRing(
						tokenRadius,
						Math.max(2, ringStyle.width) * tokenScale,
						ringStyle.color,
					),
				);
			} else {
				const ring = new Graphics();
				ring.circle(0, 0, tokenRadius);
				ring.stroke({
					width: ringStyle.width * tokenScale,
					color: ringStyle.color,
				});
				tokenContainer.addChild(ring);
			}

			// Seta de direção: para onde o personagem olha (o cone de visão aponta
			// para lá). Só aparece com a névoa de exploração ligada.
			if (scene.fogEnabled && scene.fogExploration && isVisionToken(token)) {
				const arrow = new Graphics();
				const tip = tokenRadius + 9 * tokenScale;
				const base = tokenRadius + 1.5 * tokenScale;
				const half = 5 * tokenScale;
				arrow.poly([0, -tip, -half, -base, half, -base]);
				arrow.fill({ color: ringStyle.color, alpha: 0.9 });
				arrow.rotation = facingRadians(token);
				facingArrowsRef.current.set(token.id, arrow);
				tokenContainer.addChild(arrow);
			}

			// Disco/anel de efeitos ao redor do token (vazado no centro para nunca
			// cobrir o retrato do personagem, escalando proporcionalmente ao tokenRadius).
			if (hasStatusRow) {
				const ringTex = statusRingTexture(status.visible);
				if (ringTex !== Texture.EMPTY) {
					const ringSprite = new Sprite(ringTex);
					ringSprite.anchor.set(0.5);
					const spriteDiameter = tokenRadius * STATUS_RING_SPRITE_FACTOR * 2;
					ringSprite.width = spriteDiameter;
					ringSprite.height = spriteDiameter;
					tokenContainer.addChild(ringSprite);
				}
			}

			// Selection outer pulse ring (drawn outside the status ring when present)
			if (isSelected) {
				const outerGlow = new Graphics();
				const glowRadius =
					(hasStatusRow ? disc.ringOuterRadius : tokenRadius) + 3 * tokenScale;
				outerGlow.circle(0, 0, glowRadius);
				outerGlow.stroke({
					width: 1.5 * tokenScale,
					color: 0x38bdf8,
					alpha: 0.65,
				});
				tokenContainer.addChild(outerGlow);
			}

			if (token.isHidden && !isGMLayer)
				tokenContainer.addChild(
					hiddenBadge(tokenRadius, tokenScale, { background, foreground }),
				);

			// GM Shield Badge
			if (isGMLayer) {
				const gmBadge = new Graphics();
				gmBadge.circle(tokenRadius * 0.65, -tokenRadius * 0.65, 8 * tokenScale);
				gmBadge.fill({ color: 0x581c87 });
				gmBadge.stroke({ width: 1.5 * tokenScale, color: 0xc084fc });
				tokenContainer.addChild(gmBadge);

				const gmText = new Text({
					text: "GM",
					resolution: 4,
					style: new TextStyle({
						fontFamily: "system-ui, sans-serif",
						fontSize: 8 * tokenScale,
						fontWeight: "bold",
						fill: "#ffffff",
					}),
				});
				gmText.anchor.set(0.5);
				gmText.position.set(tokenRadius * 0.65, -tokenRadius * 0.65);
				tokenContainer.addChild(gmText);
			}

			const fallen = fallenKind(token, linkedSheetHp);
			if (fallen) tokenContainer.addChild(fallenMark(tokenRadius, fallen));

			const hp = getTokenVitals(token, linkedSheetHp);
			if (hp) {
				if (token.layer === "token" && token.sceneId === scene.id)
					nextVitals.set(token.id, hp);
				const currentHp = hp.current;
				const maxHp = Math.max(1, hp.max);
				const hpRatio = Math.max(0, Math.min(1, currentHp / maxHp));

				const barWidth = tokenRadius * 1.65;
				const barHeight = Math.max(1.2, 5.5 * tokenScale);
				const topEdge = hasStatusRow ? disc.ringOuterRadius : tokenRadius;
				const barY = -topEdge - barHeight - 4 * tokenScale;
				const barCorner = 2.5 * tokenScale;

				const hpBar = new Graphics();
				hpBar.roundRect(-barWidth / 2, barY, barWidth, barHeight, barCorner);
				hpBar.fill({ color: 0x000000, alpha: 0.8 });

				if (hpRatio > 0) {
					hpBar.roundRect(
						-barWidth / 2,
						barY,
						Math.max(2 * tokenScale, barWidth * hpRatio),
						barHeight,
						barCorner,
					);
					hpBar.fill({ color: hpFill });
				}

				if (hp.temporary > 0) {
					const tempRatio = Math.min(1, hp.temporary / maxHp);
					hpBar.roundRect(
						-barWidth / 2,
						barY,
						Math.max(2 * tokenScale, barWidth * tempRatio),
						barHeight * 0.4,
						barCorner,
					);
					hpBar.fill({ color: 0x22d3ee });
				}

				hpBar.roundRect(-barWidth / 2, barY, barWidth, barHeight, barCorner);
				hpBar.stroke({ width: 1 * tokenScale, color: 0xffffff, alpha: 0.3 });

				tokenContainer.addChild(hpBar);
			}

			// Elevation Badge
			if (token.elevation && token.elevation !== 0) {
				const elevText = new Text({
					text: `↑ ${token.elevation}m`,
					resolution: 4,
					style: new TextStyle({
						fontFamily: "system-ui, sans-serif",
						fontSize: Math.max(3, 9 * tokenScale),
						fontWeight: "bold",
						fill: "#38bdf8",
						dropShadow: {
							alpha: 0.8,
							angle: Math.PI / 6,
							blur: 2 * tokenScale,
							color: "#000000",
							distance: 1 * tokenScale,
						},
					}),
				});
				elevText.anchor.set(0.5);
				const bottomEdge = hasStatusRow ? disc.ringOuterRadius : tokenRadius;
				elevText.position.set(0, bottomEdge + 8 * tokenScale);
				tokenContainer.addChild(elevText);
			}

			// Uma alça, no primeiro token que o teclado já giraria. Desenhada em px
			// de tela; `layoutRotateHandles` acerta escala, posição e hit no zoom.
			if (token.id === rotateAnchorId) {
				const outerRadius = rotateHandleOuterRadius(tokenRadius, hasStatusRow);
				const handle = new Container();
				handle.eventMode = "static";
				handle.cursor = "grab";
				handle.label = "rotate-handle";
				handle.rotation = facingRadians(token);
				const edge = new Container();
				edge.eventMode = "none";
				edge.label = "rotate-edge";
				const graphic = new Graphics();
				graphic.eventMode = "none";
				graphic.moveTo(0, 0);
				graphic.lineTo(0, -ROTATE_HANDLE_GAP_PX);
				graphic.stroke({
					width: ROTATE_HANDLE_STEM_PX,
					color: foreground,
					alpha: 0.75,
					cap: "round",
				});
				graphic.circle(
					0,
					-ROTATE_HANDLE_GAP_PX,
					ROTATE_HANDLE_KNOB_PX / 2 + ROTATE_HANDLE_OUTLINE_PX,
				);
				graphic.fill({ color: background });
				graphic.circle(0, -ROTATE_HANDLE_GAP_PX, ROTATE_HANDLE_KNOB_PX / 2);
				graphic.fill({ color: foreground });
				edge.addChild(graphic);
				handle.addChild(edge);
				handle.on("pointerdown", (ev) => {
					const live = useVTTStore.getState();
					const current = live.tokens.find((item) => item.id === token.id);
					const local = ev.getLocalPosition(tokenContainer);
					if (
						pointerHitsRotateHandleScreen(
							local.x,
							local.y,
							current?.rotation ?? 0,
							outerRadius,
							live.viewport.scale,
							ev.pointerType,
						)
					) {
						ev.stopPropagation();
					}
				});
				tokenContainer.addChild(handle);
				rotateHandlesRef.current.set(token.id, handle);
				rotateHandleMetaRef.current.set(token.id, {
					outer: outerRadius,
					edge,
				});
			}

			// Tooltip do DS com os status (DOM, fora do canvas): só marca qual
			// token está sob o ponteiro; nada no ticker.
			if (hasStatusRow || !canControl) {
				// Hover só com mouse; no toque a lista vem no toque longo.
				tokenContainer.on("pointerover", (e) => {
					if (e.pointerType !== "mouse") return;
					if (useVTTStore.getState().draggedTokenId) return;
					useVTTStore.getState().setHoveredStatusTokenId(token.id);
				});
				tokenContainer.on("pointerout", (e) => {
					// No toque, o nome fica até o próximo toque.
					if (!canControl && e.pointerType !== "mouse") return;
					const s = useVTTStore.getState();
					if (s.hoveredStatusTokenId === token.id)
						s.setHoveredStatusTokenId(null);
				});
			}

			// Token Pointer Events (Drag & Selection with Strict Layer Isolation)
			tokenContainer.on("pointerdown", (e) => {
				// Qualquer jogador que vê o token pode ver os status dele.
				if (hasStatusRow && e.pointerType !== "mouse") {
					statusLongPressRef.current.start(token.id, e.clientX, e.clientY);
				}
				if (!canControl) {
					if (
						e.button === 0 &&
						useVTTStore.getState().activeTool === "select" &&
						userIdRef.current
					)
						explainRefusedToken(token, userIdRef.current);
					// Um toque diz quem é: só as iniciais não bastam. Espera o quadro
					// porque o mesmo toque fecha o nome aberto antes.
					if (
						e.pointerType !== "mouse" &&
						useVTTStore.getState().activeTool === "select"
					)
						requestAnimationFrame(() => {
							if (!fingers.camera)
								useVTTStore.getState().setHoveredStatusTokenId(token.id);
						});
					return;
				}
				if (e.button === 2) {
					e.stopPropagation();
					rightPressRef.current = beginRightPress(
						e.clientX,
						e.clientY,
						token.id,
					);
					return;
				}

				const live = useVTTStore.getState();
				if (
					e.button === 0 &&
					!isSpaceHeldRef.current &&
					!e.altKey &&
					live.activeTool === "select" &&
					!token.isLocked
				) {
					const local = e.getLocalPosition(tokenContainer);
					const spinning = live.tokens.find((item) => item.id === token.id);
					if (
						token.id === rotateAnchorId &&
						pointerHitsRotateHandleScreen(
							local.x,
							local.y,
							spinning?.rotation ?? token.rotation ?? 0,
							rotateHandleOuterRadius(tokenRadius, hasStatusRow),
							live.viewport.scale,
							e.pointerType,
						)
					) {
						e.stopPropagation();
						return;
					}
				}
				if (
					e.button === 0 &&
					!isSpaceHeldRef.current &&
					!e.altKey &&
					live.activeTool === "select"
				) {
					// Strict Layer Isolation:
					// 1. Map Layer: Tokens cannot be selected/dragged
					if (live.activeLayer === "map") return;
					// 2. GM Layer: Only GM tokens can be selected
					if (live.activeLayer === "gm" && !isGMLayer) return;
					// 3. Token Layer: GM tokens cannot be selected
					if (live.activeLayer === "token" && isGMLayer) return;

					e.stopPropagation();
					const additive = isAdditiveSelect(e);
					tokenPressRef.current = beginTokenPress(
						token.id,
						e,
						e.nativeEvent instanceof Event ? e.nativeEvent : null,
					);
					const current = useVTTStore.getState();
					// A token already in the selection keeps the rest, so the
					// group can move together. Shift/Ctrl/Command adds on release.
					if (!additive && !current.selectedTokenIds.includes(token.id)) {
						setSelectedTokenIds([token.id]);
					}
					const openMenuId = current.activeTokenIdForMenu;
					if (!additive && openMenuId && openMenuId !== token.id) {
						setActiveTokenIdForMenu(null);
					}

					const now = Date.now();
					if (
						!additive &&
						isDoublePress(lastTokenTapRef.current, token.id, now)
					) {
						// Mouse: duplo clique abre a Ficha na mesa. Toque: segue
						// abrindo o menu do token (que tem o botão da ficha), já que
						// no celular não há clique direito.
						if (e.pointerType === "mouse") {
							setActiveTokenIdForMenu(null);
							useVTTStore.getState().setShowCharacterSheetId(token.id);
						} else {
							setActiveTokenIdForMenu(token.id);
						}
						lastTokenTapRef.current = null;
						pendingTokenDragRef.current = null;
						return;
					}
					if (!additive) lastTokenTapRef.current = { id: token.id, time: now };

					if (!token.isLocked) {
						const rect = containerRef.current?.getBoundingClientRect();
						if (rect) {
							const vp = useVTTStore.getState().viewport;
							const clientX = e.clientX - rect.left;
							const clientY = e.clientY - rect.top;
							const worldX = (clientX - vp.x) / vp.scale;
							const worldY = (clientY - vp.y) / vp.scale;
							const selectedIds = useVTTStore.getState().selectedTokenIds;
							const members = dragMembers({
								grabbedId: token.id,
								selectedIds: additive
									? selectedIds
									: selectedIds.includes(token.id)
										? selectedIds
										: [token.id],
								additive,
								tokens: useVTTStore.getState().tokens.map((item) => {
									const shown = tokenDisplayObjectsRef.current.get(item.id);
									return {
										id: item.id,
										x: shown?.position.x ?? item.x,
										y: shown?.position.y ?? item.y,
										isLocked: item.isLocked,
										canMove:
											canControlVTTToken(
												item,
												userIdRef.current,
												live.isGM || live.isCoGM,
												characterOwnersRef.current,
											) && canSelectTokenLayer(live.activeLayer, item.layer),
									};
								}),
							});
							pendingTokenDragRef.current = {
								id: token.id,
								grabX: worldX,
								grabY: worldY,
								additive,
								members,
							};
						}
					}
				}
			});

			// Área de toque: de longe a peça encolhe, o dedo não. Só responde a
			// toque, e só na peça mais próxima dele.
			const touchArea = new Container();
			touchArea.label = "touch-area";
			touchArea.eventMode = "static";
			touchArea.hitArea = {
				contains: (x, y) => {
					if (pointerTypeRef.current === "mouse") return false;
					const at = {
						x: tokenContainer.x + x,
						y: tokenContainer.y + y,
					};
					const live = useVTTStore.getState();
					const pieces = live.tokens.flatMap((item) => {
						const shown = tokenDisplayObjectsRef.current.get(item.id);
						return shown?.visible && item.layer !== "map"
							? [
									{
										id: item.id,
										x: shown.x,
										y: shown.y,
										radius: (item.sizeCells * (scene.gridSize || 70)) / 2,
									},
								]
							: [];
					});
					return touchedPiece(at, pieces, live.viewport.scale)?.id === token.id;
				},
			};
			tokenContainer.addChild(touchArea);

			if (isGMLayer) {
				gmTokensLayer.addChild(tokenContainer);
			} else {
				tokensLayer.addChild(tokenContainer);
			}
		}
		vitality.current?.sync(scene.id, isGM, nextVitals);
		// Containers novos: o anel antigo ficou no container descartado.
		// A alça acabou de ser desenhada em px de tela; o zoom atual ainda não
		// passou por este rebuild, então a escala/posição/hit entram aqui.
		layoutRotateHandlesRef.current(useVTTStore.getState().viewport.scale);
		auraPoseRef.current = "";
		paintAurasRef.current();
		paintTurnRingRef.current();
	}, [
		rendererReady,
		tokenAppearance,
		tokenAvatarKey,
		tokenVisibility,
		characterOwners,
		user?.id,
		scene,
		selectedTokenIds,
		activeTool,
		activeLayer,
		isGM,
		canManageTokens,
		setSelectedTokenIds,
		setActiveTokenIdForMenu,
		linkedSheetHp,
	]);

	useEffect(() => {
		// Anel da vez no canvas. Não é estado derivado: assina as stores e
		// desenha uma vez quando muda o token da vez (ou a visibilidade que
		// esconde esse token do jogador). Não há ticker. Iniciativa e pan
		// não trocam a assinatura, então o stroke não roda de novo.
		if (!rendererReady) return;
		const paint = () => paintTurnRingRef.current();
		const unCombat = useCombatStore.subscribe(paint);
		const unVtt = useVTTStore.subscribe((state, prev) => {
			if (state.isGM === prev.isGM && state.tokens === prev.tokens) return;
			paint();
		});
		paint();
		return () => {
			unCombat();
			unVtt();
			const node = turnRingRef.current;
			if (node) {
				node.parent?.removeChild(node);
				node.destroy();
				turnRingRef.current = null;
			}
			turnRingTokenRef.current = null;
			turnRingSigRef.current = "";
		};
	}, [rendererReady]);

	// 5a. Textura da névoa pintada. Depende só da cena e das pinturas: mover um
	// token NÃO pode refazê-la (era um redesenho de até 4096×4096 a cada
	// movimento do mouse, o que travava a mesa com a névoa ligada).
	const hasScene = scene != null;
	const sceneFogEnabled = scene?.fogEnabled ?? false;
	const sceneFogExploration = scene?.fogExploration ?? false;
	const fogWidth = (scene?.width || 4000) * (scene?.mapScale || 1);
	const fogHeight = (scene?.height || 4000) * (scene?.mapScale || 1);
	useLayoutEffect(() => {
		if (!rendererReady || !hasScene) return;
		const fogLayer = fogOfWarLayerRef.current;
		if (!fogLayer) return;
		if (!sceneFogEnabled) {
			fogLayer.visible = false;
			return;
		}
		fogLayer.visible = true;
		countFogRender();

		// Véu do mestre: quase preto, ainda dá para ver o mapa por baixo.
		// Jogador: névoa opaca. A textura é só a cobertura (branco = névoa).
		const fogColor = isGM ? GM_FOG_COLOR : PLAYER_FOG_COLOR;
		const fogAlpha = isGM ? GM_FOG_ALPHA : 1;
		const sprite = fogSpriteRef.current;
		const app = appRef.current;
		if (sprite && app && fogWidth > 0 && fogHeight > 0) {
			const fit = Math.min(1, 4096 / Math.max(fogWidth, fogHeight));
			const texW = Math.max(1, Math.ceil(fogWidth * fit));
			const texH = Math.max(1, Math.ceil(fogHeight * fit));
			let texture = fogTextureRef.current;
			if (!texture || texture.width !== texW || texture.height !== texH) {
				sprite.texture = Texture.EMPTY;
				texture?.destroy(true);
				texture = RenderTexture.create({ width: texW, height: texH });
				fogTextureRef.current = texture;
			}
			const composite = buildFogComposite({
				width: fogWidth,
				height: fogHeight,
				paths: fogPaths,
			});
			composite.scale.set(fit);
			app.renderer.render({
				container: composite,
				target: texture,
				clear: true,
			});
			composite.destroy({ children: true });
			sprite.texture = texture;
			sprite.width = fogWidth;
			sprite.height = fogHeight;
			sprite.tint = fogColor;
			sprite.alpha = fogAlpha;
		}
	}, [
		rendererReady,
		hasScene,
		sceneFogEnabled,
		fogWidth,
		fogHeight,
		fogPaths,
		isGM,
	]);

	// 5b. Visão do modo Exploração. Cada token que enxerga ganha um polígono
	// (recortado pelas paredes). Em TODOS os clientes o que ele vê vira memória do
	// grupo; só para o jogador o polígono recorta a névoa opaca e a penumbra.
	// É vetor (barato) e só refaz quando QUEM ENXERGA muda ou as paredes mudam
	// (visionSig / blockers), não quando qualquer token da mesa se mexe.
	const visionSig = visionKey(visionList);
	// Rajada de passos: o recálculo caro (polígonos, máscaras, exploração) espera o
	// movimento terminar (~um passo de seta) e roda UMA vez com a visão MAIS RECENTE
	// (o efeito lê a lista na hora), em vez de rodar a cada passo.
	const deferredVisionSig = useSettledValue(visionSig, VISION_SETTLE_MS);
	const sceneId = scene?.id ?? null;
	const exploredVersion = useExploredStore((s) => s.version);
	const showPlayerExploration = useVTTStore((s) => s.showPlayerExploration);
	const showAllVisionCones = useVTTStore((s) => s.showAllVisionCones);
	// biome-ignore lint/correctness/useExhaustiveDependencies: deferredVisionSig, walls e exploredVersion são as dependências; o efeito lê a lista e a grade na hora (ref/store).
	useEffect(() => {
		if (!rendererReady) return;
		devCount("visionRun");
		const layer = fogExplorationLayerRef.current;
		const fogLayer = fogOfWarLayerRef.current;
		const mask = visionMaskRef.current;
		const penumbraMask = penumbraMaskRef.current;
		if (!layer || !fogLayer || !mask || !penumbraMask) return;
		layer.clear();
		mask.clear();
		penumbraMask.clear();
		const overlay = gmExploredLayerRef.current;
		overlay?.clear();
		if (!sceneFogEnabled || !sceneFogExploration || !sceneId) {
			layer.visible = false;
			layer.mask = null;
			fogLayer.mask = null;
			return;
		}

		// Cada fonte vira o cone voltado para onde olha + a casa ao redor.
		const polygons = visionListRef.current.map((source) => ({
			id: source.id,
			parts: sourcePolygons(source, wallsRef.current),
		}));

		// Memória do grupo: o que cada um vê fica marcado. Só quem controla o token
		// (e o mestre) grava no banco; os outros marcam a tela e recebem o resto
		// pelo aviso em tempo real.
		const meta = exploredMeta(fogWidth, fogHeight, visionCell);
		const explored = useExploredStore.getState();
		const before = explored.grid;
		explored.ensure(sceneId, meta);
		if (useExploredStore.getState().grid !== before) {
			void exploredSync.load(sceneId, meta);
		}
		const live = useVTTStore.getState();
		for (const polygon of polygons) {
			const fresh = useExploredStore.getState().mark(sceneId, polygon.parts);
			if (fresh.length === 0) continue;
			const token = live.tokens.find((item) => item.id === polygon.id);
			if (
				token &&
				canControlVTTToken(
					token,
					userIdRef.current,
					live.isGM || live.isCoGM,
					characterOwnersRef.current,
				)
			) {
				exploredSync.track(sceneId, meta, fresh);
			}
		}

		if (isGM) {
			layer.visible = false;
			layer.mask = null;
			fogLayer.mask = null;
			// O mestre não tem névoa de jogador, mas vê o que o grupo já liberou: o
			// explorado sem véu e, em contorno, para onde cada um olha agora.
			if (overlay && showPlayerExploration) {
				const tint = cssVarColor("--primary", 0x6d28d9);
				const memory = useExploredStore.getState();
				if (memory.sceneId === sceneId && memory.grid) {
					for (const run of exploredRuns(memory.grid)) {
						overlay.rect(run.x, run.y, run.w, run.h);
						mask.rect(run.x, run.y, run.w, run.h);
					}
					overlay.fill({ color: tint, alpha: 0.05 });
					mask.fill(0xffffff);
					fogLayer.setMask({ mask, inverse: true });
				}
				for (const polygon of polygons) {
					// Cone só do token selecionado (ou de todos, se o mestre pedir):
					// com muitos personagens, todos os cones juntos viram uma bagunça.
					if (
						!showAllVisionCones &&
						!useVTTStore.getState().selectedTokenIds.includes(polygon.id)
					)
						continue;
					polygon.parts.forEach((part, index) => {
						const flat = flattenPolygon(part);
						if (flat.length < 6) return;
						overlay.poly(flat, true);
						overlay.fill({ color: tint, alpha: 0.1 });
						// Só o cone leva contorno (o círculo curto fica só no realce).
						if (index === 0) {
							overlay.poly(flat, true);
							overlay.stroke({ width: 2, color: tint, alpha: 0.85 });
						}
					});
				}
			}
			return;
		}
		layer.visible = true;
		layer.rect(0, 0, fogWidth, fogHeight);
		layer.fill({ color: 0x090a0f, alpha: 0.55 });
		// O que o grupo já explorou também revela o mapa (a penumbra o deixa em
		// meia-luz). Vai na MESMA máscara da visão: duas máscaras aninhadas não se
		// combinam no Pixi.
		const memory = useExploredStore.getState();
		if (memory.sceneId === sceneId && memory.grid) {
			for (const run of exploredRuns(memory.grid)) {
				mask.rect(run.x, run.y, run.w, run.h);
			}
		}
		for (const polygon of polygons) {
			for (const part of polygon.parts) {
				const flat = flattenPolygon(part);
				if (flat.length < 6) continue;
				mask.poly(flat, true);
				penumbraMask.poly(flat, true);
			}
		}
		mask.fill(0xffffff);
		penumbraMask.fill(0xffffff);
		// Máscaras invertidas: a névoa opaca e a penumbra ficam só FORA do que se
		// enxerga (a névoa também libera o que o grupo já explorou).
		fogLayer.setMask({ mask, inverse: true });
		layer.setMask({ mask: penumbraMask, inverse: true });
	}, [
		rendererReady,
		sceneFogEnabled,
		sceneFogExploration,
		sceneId,
		isGM,
		fogWidth,
		fogHeight,
		visionCell,
		deferredVisionSig,
		blockers,
		exploredVersion,
		showPlayerExploration,
		showAllVisionCones,
		selectedTokenIds,
	]);

	const viewScale = useSettledScale();
	const sceneScaleDistance = scene?.gridScaleDistance ?? 1;
	const sceneScaleUnit = scene?.gridScaleUnit ?? "m";

	// 7. Réguas dos outros jogadores, com o nome de quem mede no total.
	useEffect(() => {
		if (!rendererReady || !sceneGridType || !sceneGridSize) return;
		const layer = remoteRulersLayerRef.current;
		const labels = remoteRulersLabelsRef.current;
		if (!layer || !labels) return;
		layer.clear();
		clearLabels(labels);
		for (const m of Object.values(remoteMeasurements)) {
			drawRulerPath(layer, labels, m, {
				gridType: sceneGridType,
				gridSize: sceneGridSize,
				origin: { x: sceneGridOffsetX, y: sceneGridOffsetY },
				viewScale,
				color: m.color,
				owner: m.userName,
			});
		}
	}, [
		remoteMeasurements,
		rendererReady,
		sceneGridType,
		sceneGridSize,
		sceneGridOffsetX,
		sceneGridOffsetY,
		viewScale,
	]);

	// 7a. Régua local: desenha direto da store (sem re-render do canvas) e
	// transmite a cada mudança, com no máximo um envio a cada 40 ms enquanto a
	// ponta só se move; pontos novos, fixar e apagar saem na hora.
	useEffect(() => {
		if (!rendererReady) return;
		const paint = () => {
			const layer = measurementLayerRef.current;
			const labels = measurementLabelsRef.current;
			const current = sceneRef.current;
			if (!layer || !labels) return;
			layer.clear();
			clearLabels(labels);
			const state = useVTTStore.getState();
			const m = state.activeMeasurement;
			if (!m || !current) return;
			const vp = state.viewport;
			const screen = appRef.current?.screen;
			drawRulerPath(layer, labels, m, {
				gridType: current.gridType,
				gridSize: current.gridSize,
				origin: { x: current.gridOffsetX ?? 0, y: current.gridOffsetY ?? 0 },
				viewScale: vp.scale,
				color: state.userColor,
				// Fora do cabeçalho (≈7,5 rem) e da toolbar à esquerda.
				bounds: screen && {
					x0: (72 - vp.x) / vp.scale,
					y0: (120 - vp.y) / vp.scale,
					x1: (screen.width - 12 - vp.x) / vp.scale,
					y1: (screen.height - 12 - vp.y) / vp.scale,
				},
			});
		};
		paint();
		const unsubscribe = useVTTStore.subscribe((state, prev) => {
			if (
				state.activeMeasurement !== prev.activeMeasurement ||
				(state.activeMeasurement && state.viewport !== prev.viewport) ||
				state.userColor !== prev.userColor
			)
				paint();
		});
		const stopBroadcast = subscribeRulerBroadcast((measurement) =>
			onBroadcastRulerRef.current?.(measurement),
		);
		return () => {
			unsubscribe();
			stopBroadcast();
		};
	}, [rendererReady]);

	useEffect(() => {
		const layer = areaTargetsLayerRef.current;
		if (!rendererReady || !layer) return;
		layer.clear();
		if (!isGM || !selectedTemplateId || !sceneGridSize || !sceneId) return;
		const template =
			placedTemplates.find(({ id }) => id === selectedTemplateId) ??
			remoteTemplates[selectedTemplateId];
		if (!template) return;
		const color = parseHexColor(template.color, 0xffffff);
		for (const token of tokensInSpellTemplate(
			template,
			sceneGridSize,
			tokens.filter((token) => token.sceneId === sceneId),
			terrain,
		)) {
			layer.circle(token.x, token.y, (token.sizeCells * sceneGridSize) / 2 + 4);
		}
		layer.stroke({ color, width: 2.5, alpha: 0.95 });
	}, [
		terrain,
		rendererReady,
		isGM,
		selectedTemplateId,
		placedTemplates,
		remoteTemplates,
		sceneGridSize,
		sceneId,
		tokens,
	]);

	const attackFeedback = useVTTStore((state) => state.attackFeedback);
	const followTurns = useCombatStore((state) => state.followTurns);
	const followRound = useCombatStore((state) => state.round);
	const followCombatId = useCombatStore((state) => state.combatId);
	const followTokenId = useCombatStore((state) =>
		(state.followTurns || !canManageTokens) &&
		state.status === "ready" &&
		state.sceneId === sceneId &&
		state.round !== null
			? state.combatants.find(({ id }) => id === state.turnId)?.tokenId
			: undefined,
	);
	const combatPanelOpen = useCombatStore((state) => state.panelOpen);
	const cast = useSpellFxStore((state) =>
		state.cast?.sceneId === sceneId ? state.cast : null,
	);
	// O jogador sempre confere a névoa: a faixa da vez e o registro da luta só
	// podem citar quem está à vista.
	const combatFogPaths = !isGM && sceneFogEnabled ? fogPaths : null;
	const planAttackFog = useMemo(
		() => (combatFogPaths ? studioPaintedFogCoverage(combatFogPaths) : null),
		[combatFogPaths],
	);
	const attackFogCoverage = attackFeedback ? planAttackFog : null;

	useEffect(() => {
		const app = appRef.current;
		const label = attackLabelRef.current;
		if (!rendererReady || !app || !label || !attackFeedback || !sceneGridSize)
			return;
		const { attackerId, targetId } = attackFeedback;
		const cell = sceneGridSize;
		const sprites = tokenDisplayObjectsRef.current;
		const coversPoint = (point: WallPoint) =>
			attackFogCoverage &&
			(!visionReady ||
				(attackFogCoverage(point) &&
					(!scene?.fogExploration ||
						!isSeenByAny(point, visionListRef.current, wallsRef.current))));

		function paintResult() {
			if (!app || !label) return;
			const attacker = sprites.get(attackerId);
			const target = sprites.get(targetId);
			const { tokens, viewport, activeSceneId, fogLoadStatus } =
				useVTTStore.getState();
			const defender = tokens.find(({ id }) => id === targetId);
			if (
				document.hidden ||
				activeSceneId !== sceneId ||
				(attackFogCoverage && fogLoadStatus !== "ready") ||
				!attacker?.visible ||
				!target?.visible ||
				!defender ||
				coversPoint(attacker) ||
				coversPoint(target)
			) {
				label.style.visibility = "hidden";
				return;
			}
			const { x, y, scale } = viewport;
			const screenX = x + target.x * scale;
			const screenY = y + target.y * scale;
			if (
				screenX < 0 ||
				screenY < 0 ||
				screenX > app.screen.width ||
				screenY > app.screen.height
			) {
				label.style.visibility = "hidden";
				return;
			}
			const top = screenY - (defender.sizeCells * cell * scale) / 2 - 8;
			label.style.left = `clamp(3rem, ${screenX}px, calc(100% - 3rem))`;
			label.style.top = `${Math.max(36, top)}px`;
			label.style.visibility = "visible";
		}

		paintResult();
		app.ticker.add(paintResult);
		return () => {
			app.ticker?.remove(paintResult);
			label.style.visibility = "hidden";
		};
	}, [
		rendererReady,
		attackFeedback,
		attackFogCoverage,
		visionReady,
		scene?.fogExploration,
		sceneId,
		sceneGridSize,
	]);

	const areaImpact = useVTTStore((state) => state.areaImpact);
	useEffect(() => {
		const app = appRef.current;
		const layer = areaImpactLayerRef.current;
		const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
		if (
			!rendererReady ||
			!app ||
			!layer ||
			!sceneGridSize ||
			!areaImpact ||
			areaImpact.sceneId !== sceneId ||
			document.hidden ||
			motion?.matches
		)
			return;

		const affected = new Set(areaImpact.tokenIds);
		const wave = areaWave(areaImpact.footprint, areaImpact.effect);
		const delays = new Map<string, number>();
		for (const token of useVTTStore.getState().tokens)
			if (affected.has(token.id)) delays.set(token.id, wave.delayAt(token));
		const startedAt = areaImpact.startedAt;
		const cell = sceneGridSize;
		function paintImpact() {
			if (!layer || !app) return;
			layer.clear();
			const elapsed = performance.now() - startedAt;
			if (document.hidden || elapsed >= wave.duration || motion?.matches) {
				app.ticker.remove(paintImpact);
				return;
			}
			const state = useVTTStore.getState();
			for (const token of state.tokens) {
				if (
					token.sceneId !== sceneId ||
					!delays.has(token.id) ||
					(!state.isGM && (token.isHidden || token.layer === "gm"))
				)
					continue;
				const display = tokenDisplayObjectsRef.current.get(token.id);
				if (!display?.visible) continue;
				const delay = delays.get(token.id) ?? 0;
				if (elapsed < delay) continue;
				const progress = (elapsed - delay) / (wave.duration - delay);
				const radius =
					((token.sizeCells * cell) / 2) * (0.94 + progress * 0.85);
				const { x, y, scale } = state.viewport;
				const screenX = x + display.x * scale;
				const screenY = y + display.y * scale;
				const extent = radius * scale;
				if (
					screenX + extent < 0 ||
					screenY + extent < 0 ||
					screenX - extent > app.screen.width ||
					screenY - extent > app.screen.height
				)
					continue;
				layer.circle(display.x, display.y, radius).stroke({
					color: wave.color,
					alpha: (1 - progress) * 0.92,
					width: 4 - progress * 2,
				});
				layer.circle(display.x, display.y, radius * 0.78).stroke({
					color: wave.color,
					alpha: (1 - progress) * 0.44,
					width: 1.5,
				});
			}
		}
		if (performance.now() - startedAt >= wave.duration) return;
		app.ticker.add(paintImpact);
		return () => {
			if (layer.destroyed) return;
			app.ticker.remove(paintImpact);
			layer.clear();
		};
	}, [rendererReady, areaImpact, sceneId, sceneGridSize]);

	// 7b. Moldes (prévia local, colocados e remotos) com a medida na ponta.
	useEffect(() => {
		if (!rendererReady || !sceneGridSize) return;
		const layer = templatesLayerRef.current;
		const labels = templateLabelsRef.current;
		if (!layer || !labels) return;
		layer.clear();
		clearLabels(labels);

		const allTemplates: VTTSpellTemplate[] = [
			...placedTemplates,
			...Object.values(remoteTemplates),
			...Object.values(remoteTemplatePreviews),
		];
		if (previewTemplate) allTemplates.push(previewTemplate);

		for (const template of allTemplates) {
			drawSpellTemplate(layer, template, sceneGridSize, labels, {
				terrain,
				viewScale,
				scaleDistance: sceneScaleDistance,
				unit: sceneScaleUnit,
				selected: template.id === selectedTemplateId,
			});
		}
	}, [
		placedTemplates,
		remoteTemplates,
		remoteTemplatePreviews,
		terrain,
		previewTemplate,
		selectedTemplateId,
		sceneGridSize,
		sceneScaleDistance,
		sceneScaleUnit,
		viewScale,
		rendererReady,
	]);

	// 7b2. Histórico de movimentos: o movimento escolhido na lista (forte) e a
	// trilha do token filtrado (fraca). Só mestre e co-mestre têm a lista.
	const moveLog = useMoveStore((s) => s.moves);
	const focusedMoveId = useMoveStore((s) => s.focusedMoveId);
	const moveFilterTokenId = useMoveStore((s) => s.filterTokenId);
	const movePanelOpen = useMoveStore((s) => s.panelOpen);
	useEffect(() => {
		if (!rendererReady || !sceneGridSize) return;
		const layer = moveTrailLayerRef.current;
		const labels = moveTrailLabelsRef.current;
		if (!layer || !labels) return;
		layer.clear();
		clearLabels(labels);
		if (!movePanelOpen || !scene) return;
		const accent = dsColor("--primary", 0xa855f7);
		const inScene = moveLog.filter((move) => move.sceneId === scene.id);
		const trail = moveFilterTokenId
			? inScene.filter((move) => move.tokenId === moveFilterTokenId)
			: [];
		for (const move of trail) {
			if (move.id === focusedMoveId) continue;
			drawMoveArrow(layer, labels, move.from, move.to, {
				viewScale,
				gridSize: sceneGridSize,
				color: accent,
				emphasis: false,
			});
		}
		const focused = inScene.find((move) => move.id === focusedMoveId);
		if (focused) {
			drawMoveArrow(layer, labels, focused.from, focused.to, {
				viewScale,
				gridSize: sceneGridSize,
				color: accent,
				emphasis: true,
				caption: formatDistance(focused.distance, focused.unit),
			});
		}
	}, [
		moveLog,
		focusedMoveId,
		moveFilterTokenId,
		movePanelOpen,
		scene,
		sceneGridSize,
		viewScale,
		rendererReady,
	]);

	// 7c. Paredes: redesenha só na camada do mestre ou quando usando a ferramenta de parede.
	// Na camada normal (token ou mapa), as linhas das paredes não aparecem no mapa.
	// Portas: ícone no meio do vão. Com névoa de exploração (ou para o mestre) o
	// ícone vai acima da névoa e o jogador só vê as portas que já revelou; nos demais
	// casos fica abaixo dela, como os tokens.
	const doorsOnTop = isGM || (sceneFogEnabled && sceneFogExploration);
	// biome-ignore lint/correctness/useExhaustiveDependencies: exploredVersion é a dependência; a grade é lida na hora pela store.
	useEffect(() => {
		const below = doorsLayerRef.current;
		const top = doorIconsTopRef.current;
		if (!rendererReady || !below || !top) return;
		const radius = doorIconRadius(visionCell);
		if (!doorsOnTop) {
			drawDoors(below, walls, radius);
			top.clear();
			return;
		}
		below.clear();
		const memory = useExploredStore.getState();
		const grid = memory.sceneId === sceneId ? memory.grid : null;
		const shown = isGM
			? walls
			: walls.filter((wall) => !isOpenable(wall) || doorRevealed(wall, grid));
		drawDoors(top, shown, radius);
	}, [
		walls,
		rendererReady,
		visionCell,
		doorsOnTop,
		isGM,
		sceneId,
		exploredVersion,
	]);

	// A arandela também mostra as paredes para o mestre durante a colocação.
	const lightDrawShape = useVTTStore((s) => s.lightDrawShape);
	const showWalls =
		isGM &&
		(activeLayer === "gm" ||
			(activeTool === "light" && lightDrawShape === "sconce"));
	useEffect(() => {
		if (!rendererReady || !wallsLayerRef.current) return;
		drawWalls(wallsLayerRef.current, showWalls ? walls : [], selectedWallIds);
	}, [walls, selectedWallIds, showWalls, rendererReady]);

	// Áreas de luz: o mestre as vê com a ferramenta Luz ou na camada do mestre.
	const lightSelectedId = useVTTStore((s) => s.selectedLightZoneId);
	useEffect(() => {
		if (!rendererReady) return;
		lightSourcesRef.current?.update(lightZones, blockers, {
			width: fogWidth,
			height: fogHeight,
		});
	}, [rendererReady, lightZones, blockers, fogWidth, fogHeight]);
	const lightDraftPoints = useVTTStore((s) => s.lightDraft);
	const lightDrawLevel = useVTTStore((s) => s.lightDrawLevel);
	const showLightZones =
		isGM && (activeTool === "light" || activeLayer === "gm");
	useEffect(() => {
		const layer = lightZonesLayerRef.current;
		if (!rendererReady || !layer) return;
		if (!showLightZones) {
			layer.clear();
			return;
		}
		drawLightZones(
			layer,
			lightZones,
			activeTool === "light" ? lightSelectedId : null,
		);
	}, [lightZones, lightSelectedId, showLightZones, activeTool, rendererReady]);
	useEffect(() => {
		const layer = lightPreviewLayerRef.current;
		if (!rendererReady || !layer) return;
		if (
			activeTool !== "light" ||
			lightDrawShape !== "polygon" ||
			lightDraftPoints.length === 0
		) {
			lightCursorRef.current = null;
			layer.clear();
			return;
		}
		drawLightPreview(layer, lightDrawLevel, {
			kind: "polygon",
			points: lightDraftPoints,
			cursor: lightCursorRef.current,
		});
	}, [
		activeTool,
		lightDraftPoints,
		lightDrawLevel,
		lightDrawShape,
		rendererReady,
	]);

	// 7d. Prévia da polilinha (os pontos fixos; o trecho até o cursor é
	// atualizado direto no pointermove, sem passar pelo React).
	useEffect(() => {
		if (!rendererReady || !wallPreviewLayerRef.current) return;
		if (wallDraft.length === 0) wallCursorRef.current = null;
		drawWallPreview(
			wallPreviewLayerRef.current,
			wallDraft,
			wallCursorRef.current,
		);
	}, [wallDraft, rendererReady]);

	// Confirma o movimento de tokens, seja soltar o arrasto ou apertar uma seta: o
	// jogador é barrado por parede, porta fechada e janela; o token vira para onde
	// andou; a posição é gravada, entra no histórico e vai para os outros. Um só
	// caminho para os dois jeitos de mover, para as regras não divergirem.
	// `commitUnchanged`: o arrasto sempre confirma (os outros precisam ver o token
	// voltar quando foi barrado); a seta barrada não grava nem registra nada.
	// `animate`: a seta desliza o token (~100 ms) em vez de teletransportar; o
	// arrasto solta no ponto final como sempre.
	// Toda a mudança na store sai numa só chamada (um render por toque, qualquer
	// que seja o tamanho do grupo).
	const commitTokenMoves = (
		moves: readonly {
			id: string;
			from: { x: number; y: number };
			to: { x: number; y: number };
		}[],
		options: { commitUnchanged: boolean; animate?: boolean },
	): { wasBlocked: boolean } => {
		if (!scene) return { wasBlocked: false };
		const live = useVTTStore.getState();
		const blockers = movementBlockingWalls(live.walls);
		let wasBlocked = false;
		const plan: {
			token: VTTToken;
			finalPos: { x: number; y: number };
			from: { x: number; y: number };
			committed: Partial<VTTToken>;
		}[] = [];
		for (const move of moves) {
			const token = live.tokens.find((item) => item.id === move.id);
			if (!token) continue;
			const blocked = moveBlocked(move.from, move.to, blockers, isGM);
			const finalPos = blocked ? move.from : move.to;
			if (blocked) wasBlocked = true;
			if (
				!options.commitUnchanged &&
				finalPos.x === move.from.x &&
				finalPos.y === move.from.y
			)
				continue;
			const display = tokenDisplayObjectsRef.current.get(move.id);
			if (display) {
				// O passo parte de ONDE O DESENHO ESTÁ (meio do passo anterior), então
				// alternar cima/baixo rápido não pula nem volta ao local antigo.
				const tween = options.animate
					? startStepTween(
							{ x: display.x, y: display.y },
							finalPos,
							performance.now(),
							stepTweenDuration(prefersReducedMotion()),
						)
					: null;
				if (tween) stepTweensRef.current.set(move.id, tween);
				else {
					stepTweensRef.current.delete(move.id);
					display.position.set(finalPos.x, finalPos.y);
				}
			}
			// Mover de verdade também vira o token para onde ele andou (é para lá
			// que o cone de visão aponta). Ficar no mesmo lugar não vira.
			const facing = facingFromMove(move.from, finalPos);
			plan.push({
				token,
				finalPos,
				from: move.from,
				committed:
					facing === null
						? { x: finalPos.x, y: finalPos.y }
						: { x: finalPos.x, y: finalPos.y, rotation: facing },
			});
		}
		// A posição local é a verdade deste passo: um alvo de interpolação velho
		// (de quando outro usuário moveu o token) puxaria o desenho de volta.
		updateTokens(
			plan.map((entry) => ({
				tokenId: entry.token.id,
				updates: { ...entry.committed, targetX: undefined, targetY: undefined },
			})),
		);
		const finalMoves: DragMove[] = [];
		for (const entry of plan) {
			const { token, finalPos, committed } = entry;
			if (onUpdateToken) {
				const saved = onUpdateToken(token.id, committed);
				// Histórico: aparece na hora; se o servidor recusar a posição
				// (o token volta), a linha é retirada.
				const authorId = userIdRef.current;
				if (authorId) {
					recordMove(
						{
							sceneId: scene.id,
							tokenId: token.id,
							tokenName: token.name,
							from: { x: entry.from.x, y: entry.from.y },
							to: { x: finalPos.x, y: finalPos.y },
							authorId,
							authorName: authorNameRef.current,
						},
						Promise.resolve(saved),
					);
				}
			}
			if (!onBroadcastDragBatch && onBroadcastDrag) {
				onBroadcastDrag(token.id, finalPos.x, finalPos.y);
			}
			finalMoves.push({ tokenId: token.id, x: finalPos.x, y: finalPos.y });
		}
		// A posição final de todo o grupo sai numa mensagem só.
		if (onBroadcastDragBatch && finalMoves.length > 0) {
			onBroadcastDragBatch(finalMoves);
		}
		if (wasBlocked) {
			showToast("info", {
				title: "Movimento bloqueado",
				description:
					"Você não pode atravessar paredes nem janelas. Peça ao mestre.",
			});
		}
		return { wasBlocked };
	};
	const commitTokenMovesRef = useRef(commitTokenMoves);
	commitTokenMovesRef.current = commitTokenMoves;

	// Manda um ping do tipo pedido. "Todos aqui" é do mestre (jogador manda ping
	// comum); "Destacar" precisa de um personagem que você vê, apontado ou
	// selecionado. O som e o desenho variam com o tipo.
	const sendPing = (
		requested: PingKind,
		world: { x: number; y: number },
		passageId?: string,
	) => {
		const live = useVTTStore.getState();
		const canManage = live.isGM || live.isCoGM;
		const kind = allowedPingKind(requested, canManage);
		let x = world.x;
		let y = world.y;
		let tokenId: string | undefined;
		if (kind === "highlight") {
			const eligible = live.tokens.filter(
				(token) =>
					(canManage || (!token.isHidden && token.layer !== "gm")) &&
					tokenDisplayObjectsRef.current.get(token.id)?.visible !== false,
			);
			const target = highlightTarget(
				world,
				eligible,
				scene?.gridSize ?? 70,
				live.selectedTokenIds,
			);
			const token = eligible.find((item) => item.id === target);
			if (!token) {
				showToast("info", {
					title: "Escolha um personagem",
					description: "Aponte para um token ou selecione-o antes de destacar.",
				});
				return;
			}
			tokenId = token.id;
			x = token.x;
			y = token.y;
		}
		const accepted = live.addPing({
			x,
			y,
			userId: userIdRef.current ?? "self",
			userName: userNameRef.current || (isGM ? "Mestre" : "Jogador"),
			color: userColor,
			timestamp: Date.now(),
			kind,
			...(tokenId ? { tokenId } : {}),
			...(passageId ? { passageId } : {}),
		});
		if (!accepted) return;
		playPingAudio(Date.now(), kind);
		onBroadcastPingRef.current?.(accepted);
		if (passageId) showToast("info", { title: "Pedido de passagem enviado" });
	};
	const sendPingRef = useRef(sendPing);
	sendPingRef.current = sendPing;
	const lastArrowStepRef = useRef(0);
	const onBroadcastPingRef = useRef(onBroadcastPing);
	onBroadcastPingRef.current = onBroadcastPing;
	// Ctrl + apertar no mapa vazio abre a roda de pings NA HORA (igual no Windows e no Mac);
	// arrastar escolhe o tipo e soltar pinga. A roda só é desenhada um instante depois.
	const pingHoldRef = useRef<{
		clientX: number;
		clientY: number;
		world: { x: number; y: number };
		startedAt: number;
		timer: ReturnType<typeof setTimeout> | null;
	} | null>(null);

	// 9. Native DOM event listeners for Pan, Zoom, Token Drag, Fog Painting, Alt-Ping & Ruler
	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;

		// Lida na hora: o zoom não pode refazer estes ouvintes a cada quadro.
		const view = () => useVTTStore.getState().viewport;
		const camera = createFrameWriter(setViewport);
		const gridOrigin = scene
			? { x: scene.gridOffsetX ?? 0, y: scene.gridOffsetY ?? 0 }
			: ZERO_ORIGIN;

		const currentSpellTerrain = () => {
			const state = useVTTStore.getState();
			return spellTerrain(
				scene ?? undefined,
				state.walls,
				state.wallsStatus === "ready",
			);
		};
		const committedSpellTemplates = () => {
			const state = useVTTStore.getState();
			return [
				...state.placedTemplates,
				...Object.values(state.remoteTemplates),
			];
		};
		const screenToWorld = (screenX: number, screenY: number) => {
			const rect = container.getBoundingClientRect();
			const clientX = screenX - rect.left;
			const clientY = screenY - rect.top;
			const { x, y, scale } = view();
			return { x: (clientX - x) / scale, y: (clientY - y) / scale };
		};

		const rulerCtx: RulerContext | null = scene
			? {
					gridSize: scene.gridSize,
					scaleDistance: scene.gridScaleDistance,
					unit: scene.gridScaleUnit,
					diagonalRule,
				}
			: null;
		const templateSize = () => {
			const cells = useVTTStore.getState().templateSizeCells;
			return cells ? { sizeCells: cells } : {};
		};
		// A régua mede de centro a centro de casa ("medir os blocos").
		const snapRuler = (point: { x: number; y: number }) =>
			scene
				? snapToGrid(point, scene.gridType, scene.gridSize, 1, gridOrigin)
				: point;

		// Quem responde ao teclado: os selecionados que o usuário pode mover (controla,
		// não está travado e está na camada ativa). Vale para setas e giro.
		const keyboardTargets = () => {
			const live = useVTTStore.getState();
			return keyboardMovers(
				live.selectedTokenIds,
				live.tokens.map((item) => ({
					id: item.id,
					x: item.x,
					y: item.y,
					sizeCells: item.sizeCells,
					isLocked: item.isLocked,
					canMove:
						canControlVTTToken(
							item,
							userIdRef.current,
							live.isGM || live.isCoGM,
							characterOwnersRef.current,
						) && canSelectTokenLayer(live.activeLayer, item.layer),
				})),
			);
		};

		// Parede: grade (preferência + Shift), ímã (Alt desliga) e as pontas candidatas.
		const wallSnapContext = (mods: {
			shiftKey: boolean;
			altKey: boolean;
		}): WallSnapContext | null =>
			scene
				? {
						gridType: scene.gridType,
						gridSize: scene.gridSize,
						origin: gridOrigin,
						snapGrid: useVTTStore.getState().wallSnapGrid,
						invert: mods.shiftKey,
						magnetOff: mods.altKey,
						magnetRadius: WALL_MAGNET_SCREEN_PX / view().scale,
					}
				: null;
		// Prévia do arrasto: redesenha só as camadas das paredes e dos ícones de porta.
		const paintWallEdit = (list: readonly VTTWall[]) => {
			const layer = wallsLayerRef.current;
			if (layer) drawWalls(layer, list, useVTTStore.getState().selectedWallIds);
			const top = doorIconsTopRef.current;
			if (top && scene)
				drawDoors(top, list, doorIconRadius(scene.gridSize || 70));
		};
		const endWallPress = () => {
			wallPressRef.current = null;
			wallMagnetRef.current = null;
			setWallDragging(false);
			wallPreviewLayerRef.current?.clear();
			paintWallEdit(useVTTStore.getState().walls);
		};

		const handleKeyDown = (e: KeyboardEvent) => {
			// Esc durante o arrasto de uma parede: cancela e ela volta ao lugar.
			if (e.key === "Escape" && wallPressRef.current) {
				e.preventDefault();
				endWallPress();
				return;
			}
			const activeEl =
				document.activeElement instanceof Element
					? document.activeElement
					: null;
			const typing =
				isEditableElement(e.target instanceof Element ? e.target : null) ||
				isEditableElement(activeEl);
			// Espaço num campo ou dentro de um dialog não vira a mão de arrastar.
			const blocked = isVttShortcutBlocked(e);
			if (e.code === "Space" && !e.repeat && !blocked) {
				isSpaceHeldRef.current = true;
				container.style.cursor = "grab";
			}
			if (e.code === "AltLeft" || e.code === "AltRight") {
				isAltHeldRef.current = true;
			}
			if (tokenShortcutRef.current(e)) return;
			// Tool shortcuts (V/H/R/G/T/F) live in VTTToolbar; only Escape here.
			if (typing) return;
			// Setas: movem os tokens selecionados uma casa (juntos, se forem vários),
			// com as mesmas regras do arrasto. Não vale com campo, diálogo, Biblioteca
			// ou ficha com o foco, nem durante um arrasto.
			const stepDir = stepDirectionOf(e.key);
			if (
				stepDir &&
				scene &&
				activeTool === "select" &&
				!blocked &&
				!e.ctrlKey &&
				!e.metaKey &&
				!e.altKey &&
				!draggingTokenIdRef.current &&
				!dragGroupRef.current
			) {
				const movers = keyboardTargets();
				if (movers.length > 0) {
					// Segurar a seta repete, mas no máximo ~7 casas por segundo: cada
					// casa é gravada e entra no histórico.
					e.preventDefault();
					const now = Date.now();
					if (e.repeat && now - lastArrowStepRef.current < 140) return;
					lastArrowStepRef.current = now;
					commitTokenMovesRef.current(
						planStep(movers, stepDir, {
							gridType: scene.gridType,
							gridSize: scene.gridSize,
							origin: gridOrigin,
						}),
						{ commitUnchanged: false, animate: true },
					);
					paintAurasRef.current();
					followTokenRef.current(movers[0].id);
					return;
				}
			}

			// Q/E: giram os selecionados no mesmo lugar (45°; com Shift, 15°). Mesmas
			// condições das setas. Cada toque é gravado, então segurar repete com limite.
			const turn = rotationDelta(e.key, e.shiftKey);
			if (
				turn !== null &&
				activeTool === "select" &&
				!blocked &&
				!e.ctrlKey &&
				!e.metaKey &&
				!e.altKey &&
				!draggingTokenIdRef.current &&
				!dragGroupRef.current
			) {
				const live = useVTTStore.getState();
				const targets = keyboardTargets().map((member) => ({
					id: member.id,
					rotation: live.tokens.find((item) => item.id === member.id)?.rotation,
				}));
				if (targets.length > 0) {
					e.preventDefault();
					const now = Date.now();
					if (e.repeat && now - lastArrowStepRef.current < 120) return;
					lastArrowStepRef.current = now;
					const turns = planRotation(targets, turn);
					// Uma mudança na store para o grupo todo; a gravação passa pela fila
					// de posição/direção (só a última rotação precisa chegar ao banco).
					updateTokens(
						turns.map((next) => ({
							tokenId: next.id,
							updates: { rotation: next.rotation },
						})),
					);
					for (const next of turns) {
						void onUpdateTokenRef.current?.(next.id, {
							rotation: next.rotation,
						});
					}
					return;
				}
			}
			// Esc dentro de um dialog (ex.: imagem em tela cheia) fecha só o dialog.
			const inDialog =
				e.target instanceof Element && e.target.closest('[role="dialog"]');
			const ruler = useVTTStore.getState().activeMeasurement;
			if (
				activeTool === "ruler" &&
				ruler &&
				rulerCtx &&
				!inDialog &&
				!blocked &&
				(e.key === "Escape" || e.key === "Backspace" || e.key === "Enter")
			) {
				if (e.key !== "Escape") e.preventDefault();
				const next = rulerOnKey(
					{
						measurement: ruler,
						press: rulerPressRef.current,
						lastClick: lastRulerClickRef.current,
					},
					e.key,
					rulerCtx,
				);
				rulerPressRef.current = next.press;
				lastRulerClickRef.current = next.lastClick;
				setActiveMeasurement(next.measurement);
			}
			if (e.key === "Escape" && pingHoldRef.current) cancelPingHold();
			if (e.key === "Escape" && !inDialog) {
				setActiveTokenIdForMenu(null);
				setPreviewTemplate(null);
				templateStartRef.current = null;
				useVTTStore.getState().setSelectedTemplateId(null);
				if (onBroadcastTemplate) onBroadcastTemplate(null);
			}
			const live = useVTTStore.getState();
			if (
				!blocked &&
				!(live.activeTool === "wall" && live.selectedWallIds.length > 0)
			) {
				const selected =
					live.placedTemplates.find(
						(template) => template.id === live.selectedTemplateId,
					) ??
					Object.values(live.remoteTemplates).find(
						(template) => template.id === live.selectedTemplateId,
					);
				const canDelete = selected
					? canRemoveSpellTemplate(
							{
								userId: userIdRef.current,
								isGM: live.isGM,
								isCoGM: live.isCoGM,
							},
							selected,
							{
								unownedBelongsTo: live.placedTemplates.some(
									(template) => template.id === selected.id,
								)
									? userIdRef.current
									: null,
							},
						)
					: false;
				const removeId = shouldDeleteSelectedTemplate({
					key: e.key,
					editable: typing,
					selectedTemplateId: live.selectedTemplateId,
					canDelete,
				});
				if (removeId) {
					e.preventDefault();
					live.removeTemplatesByIds([removeId]);
					onRemoveTemplatesRef.current?.([removeId]);
				}
			}
		};

		// Perder o foco da janela (Alt+Tab, Cmd+Tab, outra aba) perde o keyup: solta
		// Alt e Espaço, senão o ping/a mão de arrastar ficam presos.
		const releaseHeldKeys = () => {
			isSpaceHeldRef.current = false;
			isAltHeldRef.current = false;
			if (pingHoldRef.current) cancelPingHold();
			container.style.cursor = activeTool === "pan" ? "grab" : "default";
		};
		const handleVisibility = () => {
			if (document.visibilityState === "hidden") releaseHeldKeys();
		};

		const handleKeyUp = (e: KeyboardEvent) => {
			if (e.code === "Space") {
				isSpaceHeldRef.current = false;
				container.style.cursor = activeTool === "pan" ? "grab" : "default";
			}
			if (e.code === "AltLeft" || e.code === "AltRight") {
				isAltHeldRef.current = false;
			}
		};

		const handleWheel = (e: WheelEvent) => {
			e.preventDefault();

			const rect = container.getBoundingClientRect();
			const mouseX = e.clientX - rect.left;
			const mouseY = e.clientY - rect.top;

			const zoomFactor = e.deltaY < 0 ? 1.15 : 0.85;
			// Um arrasto à espera do quadro desfaria este passo de zoom.
			camera.flush();
			const current = view();
			setViewport(
				zoomAround(
					current,
					{ x: mouseX, y: mouseY },
					current.scale * zoomFactor,
				),
			);
		};

		// Desiste do gesto da roda (esc, perder o foco, arrasto, soltar): fecha a roda.
		const cancelPingHold = () => {
			const hold = pingHoldRef.current;
			if (hold?.timer) clearTimeout(hold.timer);
			pingHoldRef.current = null;
			useVTTStore.getState().closePingWheel();
		};

		const local = (event: PointerEvent) => {
			const rect = container.getBoundingClientRect();
			return { x: event.clientX - rect.left, y: event.clientY - rect.top };
		};
		const startPan = (event: PointerEvent) => {
			const from = view();
			isDraggingViewportRef.current = true;
			viewportDragStartRef.current = {
				x: event.clientX - from.x,
				y: event.clientY - from.y,
			};
		};

		// Larga o que o dedo ou o ponteiro começou, sem gravar nem transmitir
		// nada além de devolver ao lugar a peça que os outros viram andar.
		const cancelPress = () => {
			const live = useVTTStore.getState();
			heldTapRef.current = null;
			statusLongPressRef.current.end();
			const spinning = rotateDragRef.current;
			rotateDragRef.current = null;
			if (spinning)
				live.updateTokens(
					spinning.starts.map((start) => ({
						tokenId: start.id,
						updates: { rotation: start.rotation },
					})),
				);
			if (pingHoldRef.current) cancelPingHold();
			if (lightDragRef.current) {
				lightDragRef.current = null;
				lightPreviewLayerRef.current?.clear();
			}
			if (wallPressRef.current) endWallPress();
			rightPressRef.current = null;
			marqueeRef.current = null;
			hideMarquee(marqueeElRef.current);
			tokenPressRef.current = null;
			pendingTokenDragRef.current = null;
			lastTokenTapRef.current = null;
			fogStrokeStartRef.current = null;
			fogCurrentPointsRef.current = [];
			fogBrushPreviewLayerRef.current?.clear();
			rulerPressRef.current = null;
			lastRulerClickRef.current = null;
			if (templateStartRef.current) {
				templateStartRef.current = null;
				setPreviewTemplate(null);
				onBroadcastTemplate?.(null);
			}
			const group = dragGroupRef.current;
			if (group) {
				for (const member of group.members) {
					tokenDisplayObjectsRef.current
						.get(member.id)
						?.position.set(member.x, member.y);
					if (!onBroadcastDragBatch)
						onBroadcastDrag?.(member.id, member.x, member.y);
				}
				updateTokens(
					group.members.map(({ id, x, y }) => ({
						tokenId: id,
						updates: { x, y },
					})),
				);
				onBroadcastDragBatch?.(
					group.members.map(({ id, x, y }) => ({ tokenId: id, x, y })),
				);
				paintAurasRef.current();
				dragGroupRef.current = null;
				destroyChildren(dragGhostLayerRef.current);
			}
			if (draggingTokenIdRef.current) {
				draggingTokenIdRef.current = null;
				setDraggedTokenIds([]);
			}
			isDraggingViewportRef.current = false;
			camera.drop();
			container.style.cursor = activeTool === "pan" ? "grab" : "default";
		};

		// Antes do Pixi e da mesa: o segundo dedo é sempre da câmera, em qualquer
		// ferramenta, e desfaz o que o primeiro já tinha começado.
		const captureFinger = (event: PointerEvent) => {
			pointerTypeRef.current = event.pointerType;
			if (event.pointerType !== "touch") return;
			const live = useVTTStore.getState();
			const { camera: already } = fingers;
			camera.flush();
			if (
				fingers.down(event.pointerId, local(event), event.isPrimary, view()) ===
				"first"
			) {
				beforeTouchRef.current = {
					selectedTokenIds: live.selectedTokenIds,
					activeTokenIdForMenu: live.activeTokenIdForMenu,
					activeMeasurement: live.activeMeasurement,
					selectedTemplateId: live.selectedTemplateId,
					selectedWallIds: live.selectedWallIds,
					selectedLightZoneId: live.selectedLightZoneId,
				};
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			if (already) return;
			cancelPress();
			const before = beforeTouchRef.current;
			if (before) useVTTStore.setState(before);
			// O nome que o primeiro dedo abriu: ele não queria saber quem era.
			live.setHoveredStatusTokenId(null);
			// Segura as câmeras automáticas enquanto os dedos mandam.
			isDraggingViewportRef.current = true;
		};

		const captureMapMarkerPlacement = (event: PointerEvent) => {
			if (
				event.button !== 0 ||
				!event.isPrimary ||
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				isSpaceHeldRef.current
			)
				return;
			// No toque, marca ao soltar: o dedo ainda pode virar arrasto ou pinça.
			if (
				event.pointerType === "touch" &&
				(pickingAttackTargetRef.current || placeMapMarkerRef.current)
			) {
				event.stopPropagation();
				heldTapRef.current = {
					pointerId: event.pointerId,
					x: event.clientX,
					y: event.clientY,
					at: Date.now(),
					moved: false,
					roams: false,
					run: (up) => {
						if (!pickingAttackTargetRef.current)
							placeMapMarkerRef.current?.(
								screenToWorld(up.clientX, up.clientY),
							);
					},
				};
				return;
			}
			if (
				pickingAttackTargetRef.current ||
				placeMapMarkerRef.current?.(screenToWorld(event.clientX, event.clientY))
			) {
				event.preventDefault();
				event.stopPropagation();
			}
		};

		// Alça de giro: uma só, no primeiro que o teclado já giraria.
		const grabRotateHandle = (e: PointerEvent) => {
			if (activeTool !== "select" || !scene) return null;
			const movers = keyboardTargets();
			const anchor = movers[0];
			const tokensNow = useVTTStore.getState().tokens;
			const token = anchor && tokensNow.find((item) => item.id === anchor.id);
			if (!token) return null;
			const world = screenToWorld(e.clientX, e.clientY);
			const radius = (token.sizeCells * (scene.gridSize || 70)) / 2;
			const hasStatus =
				summarizeConditions(token.conditions).visible.length > 0;
			if (
				!pointerHitsRotateHandleScreen(
					world.x - token.x,
					world.y - token.y,
					token.rotation ?? 0,
					rotateHandleOuterRadius(radius, hasStatus),
					view().scale,
					e.pointerType,
				)
			)
				return null;
			return {
				pointerId: e.pointerId,
				grabbedId: anchor.id,
				starts: movers.map((member) => ({
					id: member.id,
					rotation:
						tokensNow.find((item) => item.id === member.id)?.rotation ?? 0,
				})),
			};
		};

		/**
		 * O que o mouse faz já ao apertar (pingar, abrir porta, pôr um ponto), o
		 * dedo faz ao soltar: antes disso ele ainda pode virar arrasto ou pinça.
		 * "roams" marca onde o dedo soltar; "tap" só vale parado, e arrastar move
		 * o mapa.
		 */
		const touchWaits = (e: PointerEvent): "tap" | "roams" | null => {
			const live = useVTTStore.getState();
			if (activeTool === "ping") return "tap";
			if (activeTool === "select")
				return tokenPressRef.current || grabRotateHandle(e) ? null : "tap";
			if (!isGM || !scene) return null;
			if (activeTool === "wall") {
				if (live.wallDraft.length > 0) return "roams";
				return pickWallGrab({
					walls: live.walls,
					selectedIds: live.selectedWallIds,
					world: screenToWorld(e.clientX, e.clientY),
					scale: view().scale,
					shift: false,
				})
					? null
					: "roams";
			}
			if (activeTool === "light") {
				if (live.lightDrawShape === "select") return "tap";
				if (live.lightDrawShape === "polygon") return "roams";
			}
			return null;
		};

		const handlePointerDown = (e: PointerEvent) => {
			// Toque novo fecha a lista de status aberta pelo toque longo.
			if (e.pointerType !== "mouse") {
				const s = useVTTStore.getState();
				if (s.hoveredStatusTokenId) s.setHoveredStatusTokenId(null);
			}
			const waits = e.pointerType === "touch" ? touchWaits(e) : null;
			if (!waits) {
				handlePress(e);
				return;
			}
			heldTapRef.current = {
				pointerId: e.pointerId,
				x: e.clientX,
				y: e.clientY,
				at: Date.now(),
				moved: false,
				roams: waits === "roams",
				run: handlePress,
			};
		};

		const handlePress = (e: PointerEvent) => {
			// O evento sabe se o Alt está apertado AGORA; a variável pode ter ficado
			// ligada se o keyup se perdeu (Alt+Tab, Cmd+Tab, menu do navegador), e aí
			// todo clique virava ping até o F5. O Espaço não tem essa informação no
			// evento: sem o foco da janela, o keyup dele também se perdeu.
			isAltHeldRef.current = e.altKey;
			if (isSpaceHeldRef.current && !document.hasFocus()) {
				isSpaceHeldRef.current = false;
			}
			const isMiddleClick = e.button === 1;
			const isLeftClick = e.button === 0;
			const isRightClick = e.button === 2;

			// Right press pans once it moves. A tap on a token still opens its menu.
			if (isRightClick) {
				lastRulerClickRef.current = null;
				if (!rightPressRef.current) {
					rightPressRef.current = beginRightPress(e.clientX, e.clientY, null);
				}
				return;
			}

			// Pan start
			if (
				isMiddleClick ||
				(isLeftClick && (isSpaceHeldRef.current || activeTool === "pan"))
			) {
				isDraggingViewportRef.current = true;
				viewportDragStartRef.current = {
					x: e.clientX - view().x,
					y: e.clientY - view().y,
				};
				container.style.cursor = "grabbing";
				return;
			}

			const worldPoint = screenToWorld(e.clientX, e.clientY);

			// Fast Alt + Click Instant Ping OR Ping tool.
			// Throttle local: ping recusado não toca som nem entra no broadcast.
			// Na ferramenta Parede (mestre), Alt é "sem ímã": não vira ping.
			const altIsWallMagnet = activeTool === "wall" && isGM;
			if (
				((isAltHeldRef.current && !altIsWallMagnet) || activeTool === "ping") &&
				isLeftClick
			) {
				sendPingRef.current(useVTTStore.getState().pingKind, {
					x: worldPoint.x,
					y: worldPoint.y,
				});
				return;
			}

			// Alça de giro: arrastar gira os selecionados no lugar. Não move.
			if (isLeftClick) {
				const spin = grabRotateHandle(e);
				if (spin) {
					rotateDragRef.current = spin;
					return;
				}
			}

			// Fog of War Drawing (GM Only)
			if (activeTool === "fog" && isGM && isLeftClick) {
				fogStrokeStartRef.current = worldPoint;
				fogCurrentPointsRef.current = [worldPoint];
				return;
			}

			// Parede (mestre): clique fixa um ponto da polilinha; sem desenho em
			// andamento, clique numa parede a seleciona (Shift soma) e arrastar move
			// a seleção; arrastar um vértice move só aquela ponta.
			if (activeTool === "wall" && isGM && isLeftClick && scene) {
				const store = useVTTStore.getState();
				const draft = store.wallDraft;
				if (draft.length === 0) {
					const grab = pickWallGrab({
						walls: store.walls,
						selectedIds: store.selectedWallIds,
						world: worldPoint,
						scale: view().scale,
						shift: e.shiftKey,
					});
					if (grab) {
						lastWallClickRef.current = null;
						if (grab.type === "toggle") {
							const sel = store.selectedWallIds;
							store.setSelectedWallIds(
								sel.includes(grab.id)
									? sel.filter((id) => id !== grab.id)
									: [...sel, grab.id],
							);
							return;
						}
						if (grab.select) store.setSelectedWallIds(grab.select);
						wallPressRef.current = beginWallPress({
							mode: grab.mode,
							hitId: grab.hitId,
							wasMultiSelected: grab.wasMultiSelected,
							screen: { x: e.clientX, y: e.clientY },
							world: worldPoint,
							walls: store.walls,
							ids: grab.ids,
							vertex: grab.vertex,
						});
						return;
					}
				}
				const snapCtx = wallSnapContext(e);
				const p = snapCtx
					? resolveWallPoint(worldPoint, snapCtx, [
							...wallEndpoints(store.walls),
							...draft,
						]).point
					: worldPoint;
				const now = Date.now();
				const last = lastWallClickRef.current;
				lastWallClickRef.current = { x: e.clientX, y: e.clientY, t: now };
				// Duplo clique encerra o desenho.
				if (
					draft.length > 0 &&
					last &&
					now - last.t < 350 &&
					Math.hypot(e.clientX - last.x, e.clientY - last.y) <
						(e.pointerType === "touch" ? 24 : 6)
				) {
					lastWallClickRef.current = null;
					finishWallDraft();
					return;
				}
				const prev = draft.at(-1);
				if (!prev || prev.x !== p.x || prev.y !== p.y) {
					wallCursorRef.current = p;
					store.setWallDraft([...draft, p]);
				}
				if (draft.length === 0 && store.selectedWallIds.length > 0)
					store.setSelectedWallIds([]);
				return;
			}

			// Luz (mestre): em "Selecionar" o clique escolhe uma área; nas formas, o
			// arrasto desenha círculo ou retângulo e os cliques marcam o polígono.
			if (activeTool === "light" && isGM && isLeftClick && scene) {
				const store = useVTTStore.getState();
				const mode = store.lightDrawShape;
				if (mode === "select") {
					const hit = zoneAt(
						worldPoint,
						store.lightZones,
						Math.max(18, 18 / store.viewport.scale),
					);
					store.setSelectedLightZoneId(hit ? hit.id : null);
					return;
				}
				if (mode === "polygon") {
					const draft = store.lightDraft;
					const now = Date.now();
					const last = lastLightClickRef.current;
					lastLightClickRef.current = { x: e.clientX, y: e.clientY, t: now };
					// Duplo clique fecha a área.
					if (
						draft.length > 0 &&
						last &&
						now - last.t < 350 &&
						Math.hypot(e.clientX - last.x, e.clientY - last.y) <
							(e.pointerType === "touch" ? 24 : 6)
					) {
						lastLightClickRef.current = null;
						void finishLightDraft();
						return;
					}
					lightCursorRef.current = { x: worldPoint.x, y: worldPoint.y };
					store.setLightDraft([...draft, { x: worldPoint.x, y: worldPoint.y }]);
					store.setSelectedLightZoneId(null);
					return;
				}
				const mount =
					mode === "sconce"
						? findSconceMount(store.walls, worldPoint, store.viewport.scale)
						: null;
				if (mode === "sconce" && !mount) {
					showToast("info", {
						title: "Coloque a arandela perto de uma parede da cena",
					});
					return;
				}
				lightDragRef.current = {
					x: worldPoint.x,
					y: worldPoint.y,
					mode,
					mount: mount ?? undefined,
				};
				store.setSelectedLightZoneId(null);
				return;
			}

			// Deselect if clicking on empty canvas. A press on a token reaches this
			// listener right after the token handler (same DOM event), so it must
			// not undo the selection/panel that handler just set.
			// Porta: o clique abre ou fecha. O mestre abre qualquer uma; o jogador
			// precisa de um personagem a até 1,5 casa dela. Um token pressionado tem
			// prioridade (não vira clique na porta atrás dele).
			if (
				isLeftClick &&
				activeTool === "select" &&
				!tokenPressRef.current &&
				scene
			) {
				const live = useVTTStore.getState();
				// O ícone é a única parte clicável da porta (o traço do vão não aparece).
				const door = hitTestDoorIcon(
					live.walls,
					worldPoint,
					// De longe o ícone encolhe; o dedo, não.
					Math.max(
						doorIconRadius(scene.gridSize || 70) * 1.35,
						e.pointerType === "touch" ? TOUCH_REACH_PX / view().scale : 0,
					),
				);
				if (door) {
					const staff = live.isGM || live.isCoGM;
					const mine = live.tokens.filter(
						(t) =>
							t.layer === "token" &&
							canControlVTTToken(
								t,
								userIdRef.current,
								staff,
								characterOwnersRef.current,
							),
					);
					if (
						staff ||
						doorWithinReach(
							door,
							mine.map((t) => ({ x: t.x, y: t.y })),
							scene.gridSize || 70,
						)
					) {
						void toggleDoor(door.id, door.isOpen !== true);
					} else {
						showToast("info", {
							title: "Longe demais da porta",
							description: "Chegue mais perto com o seu personagem para abrir.",
						});
					}
					return;
				}
			}

			const additive = isAdditiveSelect(e);
			if (
				canvasPressAction(tokenPressRef.current, e, {
					isLeftClick,
					activeTool,
					additive,
				}) === "deselect"
			) {
				tokenPressRef.current = null;
				setSelectedTokenIds([]);
				setActiveTokenIdForMenu(null);
			}

			// Ctrl + apertar no mapa vazio abre a roda de pings (como no LoL), já no aperto: não
			// depende de o mouse ficar parado, então vale igual com mouse no Windows e com
			// trackpad no Mac. Arrastar escolhe o tipo, soltar pinga; Ctrl+clique rápido, sem
			// arrastar, manda o ping do tipo escolhido. A caixa de seleção aditiva é Shift/Cmd.
			if (
				startsPingWheel({
					button: e.button,
					ctrlKey: e.ctrlKey,
					metaKey: e.metaKey,
					altKey: e.altKey,
					shiftKey: e.shiftKey,
					tool: activeTool,
					spaceHeld: isSpaceHeldRef.current,
					overControlledToken: Boolean(tokenPressRef.current),
					hasScene: Boolean(scene),
				})
			) {
				cancelPingHold();
				const held = useVTTStore.getState();
				const hold = {
					clientX: e.clientX,
					clientY: e.clientY,
					world: { x: worldPoint.x, y: worldPoint.y },
					startedAt: Date.now(),
					timer: null as ReturnType<typeof setTimeout> | null,
				};
				hold.timer = setTimeout(() => {
					if (pingHoldRef.current !== hold) return;
					const root = document.querySelector<HTMLElement>("[data-ping-wheel]");
					if (root) revealWheelDom(root);
					useVTTStore.getState().revealPingWheel();
				}, WHEEL_REVEAL_MS);
				pingHoldRef.current = hold;
				held.openPingWheel({
					x: hold.clientX,
					y: hold.clientY,
					worldX: hold.world.x,
					worldY: hold.world.y,
					kinds: pingKindsFor(held.isGM || held.isCoGM).map((kind) => kind.id),
					hover: null,
					visible: false,
				});
			}

			// Drag on empty ground draws a selection box. Shift adds to it.
			if (
				isLeftClick &&
				activeTool === "select" &&
				!isSpaceHeldRef.current &&
				!isAltHeldRef.current &&
				!tokenPressRef.current &&
				!pingHoldRef.current
			) {
				const hit = scene
					? spellTemplateIdAtPoint(
							committedSpellTemplates(),
							worldPoint,
							scene.gridSize,
							currentSpellTerrain(),
						)
					: null;
				if (hit) {
					useVTTStore.getState().setSelectedTemplateId(hit);
					return;
				}
				useVTTStore.getState().setSelectedTemplateId(null);
				const rect = container.getBoundingClientRect();
				marqueeRef.current = {
					startX: e.clientX - rect.left,
					startY: e.clientY - rect.top,
					// Shift ou Cmd somam à seleção; o Ctrl agora é a roda de pings.
					additive: isAdditiveMarquee(e),
					moved: false,
				};
			}

			// Régua: clique marca pontos, arrastar mantém a reta ao soltar,
			// duplo clique fixa o caminho.
			if (activeTool === "ruler" && isLeftClick && rulerCtx) {
				const current = useVTTStore.getState().activeMeasurement;
				const next = rulerPointerDown(
					{
						measurement: current,
						press: rulerPressRef.current,
						lastClick: lastRulerClickRef.current,
					},
					{
						screenX: e.clientX,
						screenY: e.clientY,
						world: snapRuler(worldPoint),
						now: Date.now(),
					},
					rulerCtx,
				);
				lastRulerClickRef.current = next.lastClick;
				rulerPressRef.current = next.press;
				if (next.measurement !== current)
					setActiveMeasurement(next.measurement);
			}

			if (activeTool === "template" && isLeftClick && scene) {
				// Clique cria um molde novo mesmo em cima de outro; Shift+clique seleciona.
				const press = templateToolPress(
					e.shiftKey
						? spellTemplateIdAtPoint(
								committedSpellTemplates(),
								worldPoint,
								scene.gridSize,
								currentSpellTerrain(),
							)
						: null,
					e.shiftKey,
				);
				if (press.kind === "select") {
					useVTTStore.getState().setSelectedTemplateId(press.templateId);
					templateStartRef.current = null;
					return;
				}
				useVTTStore.getState().setSelectedTemplateId(null);
				const snapped = snapToGrid(
					worldPoint,
					scene.gridType,
					scene.gridSize,
					1,
					gridOrigin,
				);
				templateStartRef.current = snapped;
			}
		};

		// A peça segue o ponteiro; na borda, é a câmera que anda sob ela.
		const dragGroupTo = (worldPoint: { x: number; y: number }) => {
			const group = dragGroupRef.current;
			if (!group || !scene) return;
			const now = Date.now();
			const moved = translateMembers(
				group.members,
				worldPoint.x - group.grabX,
				worldPoint.y - group.grabY,
			);
			const broadcast = dragBroadcastDue(now, lastBroadcastTimeRef.current);
			if (broadcast) lastBroadcastTimeRef.current = now;
			const ghostLayer = dragGhostLayerRef.current;
			const ghostsOn =
				!isGM && scene.fogEnabled && scene.fogExploration && ghostLayer;
			for (const member of moved) {
				const display = tokenDisplayObjectsRef.current.get(member.id);
				if (display) display.position.set(member.x, member.y);
				if (ghostsOn) {
					const dragged = useVTTStore
						.getState()
						.tokens.find((item) => item.id === member.id);
					if (dragged)
						syncDragGhost(
							ghostLayer,
							{
								id: dragged.id,
								name: dragged.name,
								sizeCells: dragged.sizeCells,
								avatarUrl: shownTokenAvatarUrl(
									dragged,
									tokenAvatarsRef.current,
								),
							},
							member.x,
							member.y,
							scene.gridSize || 70,
						);
				}
				updateToken(member.id, { x: member.x, y: member.y });
				if (broadcast && !onBroadcastDragBatch && onBroadcastDrag) {
					onBroadcastDrag(member.id, member.x, member.y);
				}
			}
			if (broadcast && onBroadcastDragBatch) {
				onBroadcastDragBatch(
					moved.map((m) => ({ tokenId: m.id, x: m.x, y: m.y })),
				);
			}
			paintAurasRef.current();
		};
		// Uma tela de celular mostra poucas casas: segurar a peça perto da borda
		// leva o mapa junto, sem precisar soltar no meio do caminho.
		const followEdge = () => {
			edgeFrameRef.current = 0;
			const drag = touchDragRef.current;
			if (!drag || !dragGroupRef.current || !appRef.current) return;
			const now = performance.now();
			const { width, height } = appRef.current.screen;
			const area = {
				left: drag.insets.left,
				top: drag.insets.top,
				right: width - drag.insets.right,
				bottom: height - drag.insets.bottom,
			};
			drag.rest = edgeRest(drag.rest, drag.at, area);
			const push = edgePush(drag.at, drag.rest, area, now - drag.time);
			drag.time = now;
			if (push.x || push.y) {
				const from = view();
				setViewport({ x: from.x + push.x, y: from.y + push.y });
				const next = view();
				dragGroupTo({
					x: (drag.at.x - next.x) / next.scale,
					y: (drag.at.y - next.y) / next.scale,
				});
			}
			edgeFrameRef.current = requestAnimationFrame(followEdge);
		};

		const handlePointerMove = (e: PointerEvent) => {
			if (e.pointerType === "touch") {
				// Um dedo numa barra não arrasta a peça que outro segura no mapa.
				if (!fingers.has(e.pointerId)) return;
				const { camera: pinching } = fingers;
				const next = fingers.move(
					e.pointerId,
					local(e),
					appRef.current
						? planZoomFloor(scene ?? null, appRef.current.screen)
						: 0,
				);
				if (next) camera.push(next);
				if (pinching) return;
			}
			const held = heldTapRef.current;
			if (held && held.pointerId === e.pointerId && !held.moved) {
				if (
					Math.hypot(e.clientX - held.x, e.clientY - held.y) <=
					TOKEN_TAP_SLOP_PX
				)
					return;
				held.moved = true;
				const live = useVTTStore.getState();
				if (
					activeTool === "select" &&
					(live.isGM || live.isCoGM) &&
					!pickingAttackTargetRef.current &&
					!placeMapMarkerRef.current &&
					Date.now() - held.at >= AREA_HOLD_MS
				) {
					const rect = container.getBoundingClientRect();
					marqueeRef.current = {
						startX: held.x - rect.left,
						startY: held.y - rect.top,
						additive: false,
						moved: true,
					};
				} else if (!held.roams) startPan(e);
			}
			const spinning = rotateDragRef.current;
			if (spinning && spinning.pointerId === e.pointerId && scene) {
				const world = screenToWorld(e.clientX, e.clientY);
				const live = useVTTStore.getState();
				const grabbed = live.tokens.find(
					(token) => token.id === spinning.grabbedId,
				);
				const start = spinning.starts.find(
					(item) => item.id === spinning.grabbedId,
				);
				if (grabbed && start) {
					const raw = rotationFromLocalPointer(
						world.x - grabbed.x,
						world.y - grabbed.y,
					);
					if (raw !== null) {
						const next = steeredRotation(raw);
						const turns = planRotation(spinning.starts, next - start.rotation);
						const changed = turns.some((turn) => {
							const token = live.tokens.find((item) => item.id === turn.id);
							return token && (token.rotation ?? 0) !== turn.rotation;
						});
						if (changed) {
							live.updateTokens(
								turns.map((turn) => ({
									tokenId: turn.id,
									updates: { rotation: turn.rotation },
								})),
							);
						}
					}
				}
				return;
			}
			const hold = pingHoldRef.current;
			if (hold) {
				// A roda aparece neste quadro, assim que o ponteiro sai do miolo.
				// O destaque troca um atributo; não reconstrói a roda nem o Pixi.
				const wheel = useVTTStore.getState().pingWheel;
				if (wheel) {
					const dx = e.clientX - wheel.x;
					const dy = e.clientY - wheel.y;
					const hover = kindAtOffset(dx, dy, wheel.kinds);
					if (
						wheelRevealed(
							Date.now() - hold.startedAt,
							Math.hypot(dx, dy),
							WHEEL_DEAD_ZONE_PX,
						)
					) {
						showPingWheelFrame(hover);
					} else if (wheel.hover !== hover) {
						useVTTStore.getState().setPingWheelHover(hover);
					}
				}
				return;
			}
			// Mesmo remédio do clique: se o Alt já foi solto, a variável acompanha.
			if (isAltHeldRef.current && !e.altKey) isAltHeldRef.current = false;
			statusLongPressRef.current.move(e.clientX, e.clientY);
			const right = rightPressRef.current;
			if (right && !isDraggingViewportRef.current) {
				const next = trackRightPress(right, e.clientX, e.clientY);
				rightPressRef.current = next;
				if (next.moved) {
					const vp = useVTTStore.getState().viewport;
					isDraggingViewportRef.current = true;
					viewportDragStartRef.current = {
						x: e.clientX - vp.x,
						y: e.clientY - vp.y,
					};
					container.style.cursor = "grabbing";
					pendingTokenDragRef.current = null;
					dragGroupRef.current = null;
					draggingTokenIdRef.current = null;
					marqueeRef.current = null;
					hideMarquee(marqueeElRef.current);
					setDraggedTokenIds([]);
					destroyChildren(dragGhostLayerRef.current);
				}
			}
			if (isDraggingViewportRef.current) {
				const nextX = e.clientX - viewportDragStartRef.current.x;
				const nextY = e.clientY - viewportDragStartRef.current.y;
				camera.push({ ...view(), x: nextX, y: nextY });
				return;
			}

			const marquee = marqueeRef.current;
			if (marquee) {
				const rect = container.getBoundingClientRect();
				const x = e.clientX - rect.left;
				const y = e.clientY - rect.top;
				if (
					Math.hypot(x - marquee.startX, y - marquee.startY) > TOKEN_TAP_SLOP_PX
				) {
					marquee.moved = true;
				}
				if (marquee.moved) {
					placeMarquee(
						marqueeElRef.current,
						marquee.startX,
						marquee.startY,
						x,
						y,
					);
				}
			}

			const worldPoint = screenToWorld(e.clientX, e.clientY);

			// Luz: prévia do círculo/retângulo arrastado ou do polígono até o cursor.
			if (activeTool === "light" && isGM && lightPreviewLayerRef.current) {
				const store = useVTTStore.getState();
				const mode = store.lightDrawShape;
				const sourceMode = isLightSourceMode(mode);
				const start = lightDragRef.current;
				if (
					(mode === "circle" || mode === "rect" || sourceMode) &&
					start?.mode === mode
				) {
					const geometry = sourceMode
						? sourceFromDrag(
								mode,
								start,
								worldPoint,
								scene?.gridSize || 70,
								start.mount,
							)
						: geometryFromDrag(mode, start, worldPoint);
					drawLightPreview(
						lightPreviewLayerRef.current,
						sourceMode ? "bright" : store.lightDrawLevel,
						geometry ? { kind: "geometry", geometry } : null,
					);
				} else if (mode === "sconce") {
					const mount =
						e.target instanceof Node && container.contains(e.target)
							? findSconceMount(store.walls, worldPoint, store.viewport.scale)
							: null;
					drawLightPreview(
						lightPreviewLayerRef.current,
						"bright",
						mount ? { kind: "sconce", mount } : null,
					);
				} else if (mode === "polygon" && store.lightDraft.length > 0) {
					lightCursorRef.current = { x: worldPoint.x, y: worldPoint.y };
					drawLightPreview(lightPreviewLayerRef.current, store.lightDrawLevel, {
						kind: "polygon",
						points: store.lightDraft,
						cursor: worldPoint,
					});
				}
			}

			// Parede: arrasto (prévia ao vivo, nada gravado) ou prévia do segmento até
			// o cursor com o ímã. Só redesenha as camadas da parede e da prévia.
			if (
				activeTool === "wall" &&
				isGM &&
				scene &&
				wallPreviewLayerRef.current
			) {
				const layer = wallPreviewLayerRef.current;
				const live = useVTTStore.getState();
				const snapCtx = wallSnapContext(e);
				const press = wallPressRef.current;
				if (press && snapCtx) {
					if (
						!press.moved &&
						Math.hypot(
							e.clientX - press.startScreen.x,
							e.clientY - press.startScreen.y,
						) > TOKEN_TAP_SLOP_PX
					) {
						press.moved = true;
						setWallDragging(true);
					}
					if (press.moved) {
						const preview = computeWallDrag(press, worldPoint, snapCtx);
						paintWallEdit(preview.walls);
						layer.clear();
						drawWallMagnet(layer, preview.magnet, view().scale);
					}
				} else if (snapCtx) {
					const draft = live.wallDraft;
					const resolved = resolveWallPoint(worldPoint, snapCtx, [
						...wallEndpoints(live.walls),
						...draft,
					]);
					const c = wallCursorRef.current;
					const m = wallMagnetRef.current;
					const magnet = resolved.magnet;
					const magnetChanged = m?.x !== magnet?.x || m?.y !== magnet?.y;
					if (draft.length > 0) {
						if (!c || c.x !== resolved.point.x || c.y !== resolved.point.y) {
							wallCursorRef.current = resolved.point;
						}
						if (
							!c ||
							c.x !== resolved.point.x ||
							c.y !== resolved.point.y ||
							magnetChanged
						) {
							wallMagnetRef.current = magnet;
							drawWallPreview(layer, draft, resolved.point);
							drawWallMagnet(layer, magnet, view().scale);
						}
					} else if (magnetChanged) {
						// Sem desenho: o anel mostra onde um clique começaria encaixado.
						wallMagnetRef.current = magnet;
						layer.clear();
						drawWallMagnet(layer, magnet, view().scale);
					}
				}
			}
			// Saiu da ferramenta Parede: o anel do ímã não fica para trás.
			if (activeTool !== "wall" && wallMagnetRef.current) {
				wallMagnetRef.current = null;
				wallPreviewLayerRef.current?.clear();
			}
			const now = Date.now();

			// A press that leaves the tap slop is a drag: no panel, no double-click,
			// and a pending token press is promoted into an actual drag.
			const press = tokenPressRef.current;
			if (press && !press.moved) {
				const next = trackTokenPressMove(press, e.clientX, e.clientY);
				tokenPressRef.current = next;
				const pending = pendingTokenDragRef.current;
				if (next.moved) {
					lastTokenTapRef.current = null;
					if (
						pending &&
						pending.members.length > 0 &&
						!draggingTokenIdRef.current
					) {
						draggingTokenIdRef.current = pending.id;
						dragGroupRef.current = {
							grabX: pending.grabX,
							grabY: pending.grabY,
							members: pending.members,
						};
						touchDragRef.current =
							e.pointerType === "touch"
								? {
										at: local(e),
										rest: local(e),
										insets: planInsets(container),
										time: performance.now(),
									}
								: null;
						setDraggedTokenIds(pending.members.map((member) => member.id));
						if (pending.additive) {
							const selected = useVTTStore.getState().selectedTokenIds;
							setSelectedTokenIds(
								selectionFromMarquee(
									selected,
									pending.members.map((member) => member.id),
									true,
								),
							);
						}
						pendingTokenDragRef.current = null;
					}
				}
			}

			// Broadcast Live Cursor movement (throttled to ~30-60fps)
			// Quem arrasta um token não manda o cursor: o token já mostra onde ele
			// está, e cada mensagem a mais conta contra o limite do Realtime.
			if (
				onBroadcastCursor &&
				!draggingTokenIdRef.current &&
				cursorBroadcastDue(
					now,
					lastCursorBroadcastRef.current,
					useVTTStore.getState().onlineUsers.length,
				)
			) {
				lastCursorBroadcastRef.current = now;
				onBroadcastCursor(worldPoint.x, worldPoint.y);
			}

			// Handle Fog of War Live Preview Drawing (using shared drawFogGeometry)
			if (
				activeTool === "fog" &&
				isGM &&
				fogStrokeStartRef.current &&
				fogBrushPreviewLayerRef.current
			) {
				const previewLayer = fogBrushPreviewLayerRef.current;
				const start = fogStrokeStartRef.current;
				const isReveal = activeFogMode === "reveal";
				const previewColor = isReveal ? 0x22c55e : 0xef4444;

				previewLayer.clear();

				let previewPath: VTTFogPath | null = null;
				if (activeFogTool === "brush") {
					fogCurrentPointsRef.current.push(worldPoint);
					previewPath = {
						id: "live-preview",
						type: "brush",
						mode: activeFogMode,
						brushRadius: fogBrushRadius,
						points: [...fogCurrentPointsRef.current],
					};
				} else if (activeFogTool === "rect") {
					const rx = Math.min(start.x, worldPoint.x);
					const ry = Math.min(start.y, worldPoint.y);
					const rw = Math.abs(worldPoint.x - start.x);
					const rh = Math.abs(worldPoint.y - start.y);
					previewPath = {
						id: "live-preview",
						type: "rect",
						mode: activeFogMode,
						x: rx,
						y: ry,
						width: rw,
						height: rh,
					};
				} else if (activeFogTool === "circle") {
					const radius = Math.hypot(
						worldPoint.x - start.x,
						worldPoint.y - start.y,
					);
					previewPath = {
						id: "live-preview",
						type: "circle",
						mode: activeFogMode,
						x: start.x,
						y: start.y,
						radius,
					};
				}

				if (previewPath) {
					drawFogGeometry(previewLayer, previewPath, false, previewColor, 0.35);
				}
				return;
			}

			// Handle Token Dragging with Realtime Broadcast.
			// The sprite moves here. The store follows so the menu stays put,
			// but the canvas must not rebuild the token for that write.
			const group = dragGroupRef.current;
			if (group && draggingTokenIdRef.current && scene) {
				dragGroupTo(worldPoint);
				if (e.pointerType === "touch") {
					const drag = touchDragRef.current;
					if (drag) drag.at = local(e);
					if (!edgeFrameRef.current) {
						if (drag) drag.time = performance.now();
						edgeFrameRef.current = requestAnimationFrame(followEdge);
					}
				}
				return;
			}

			// Régua: a ponta segue o cursor (mouse) ou o dedo (arrasto).
			if (activeTool === "ruler" && rulerCtx) {
				const current = useVTTStore.getState().activeMeasurement;
				const next = rulerPointerMove(
					{
						measurement: current,
						press: rulerPressRef.current,
						lastClick: lastRulerClickRef.current,
					},
					{
						screenX: e.clientX,
						screenY: e.clientY,
						world: snapRuler(worldPoint),
					},
					rulerCtx,
				);
				rulerPressRef.current = next.press;
				if (next.measurement !== current)
					setActiveMeasurement(next.measurement);
			}

			if (activeTool === "template" && templateStartRef.current && scene) {
				const currentSnapped = snapToGrid(
					worldPoint,
					scene.gridType,
					scene.gridSize,
					1,
					gridOrigin,
				);
				const start = templateStartRef.current;
				const template: VTTSpellTemplate = {
					id: "live-template",
					kind: activeTemplateKind,
					originX: start.x,
					originY: start.y,
					targetX: currentSnapped.x,
					targetY: currentSnapped.y,
					color: userColor,
					...templateSize(),
				};
				setPreviewTemplate(template);
				if (onBroadcastTemplate) onBroadcastTemplate(template);
			}
		};

		const handlePointerUp = (e: PointerEvent) => {
			// Nem a solta: gravaria a peça onde está o dedo da barra.
			if (e.pointerType === "touch" && !fingers.has(e.pointerId)) return;
			camera.flush();
			if (e.pointerType === "touch" && fingers.up(e.pointerId, view())) {
				if (!fingers.camera) isDraggingViewportRef.current = false;
				return;
			}
			// O sistema tomou o toque (ligação, gesto do aparelho): nada é gravado.
			if (e.type === "pointercancel") {
				cancelPress();
				return;
			}
			const held = heldTapRef.current;
			if (held?.pointerId === e.pointerId) {
				heldTapRef.current = null;
				if (!held.moved || held.roams) held.run(e);
			}
			const spinning = rotateDragRef.current;
			if (spinning && spinning.pointerId === e.pointerId) {
				rotateDragRef.current = null;
				const live = useVTTStore.getState();
				for (const start of spinning.starts) {
					const token = live.tokens.find((item) => item.id === start.id);
					if (!token) continue;
					const rotation = token.rotation ?? 0;
					if (rotation === (start.rotation ?? 0)) continue;
					void onUpdateTokenRef.current?.(start.id, { rotation });
				}
				return;
			}
			// Roda de pings: soltar escolhe a opção sob o cursor (ou o tipo escolhido, no miolo,
			// o que inclui o Ctrl+clique rápido, sem arrastar). Cancelar o toque descarta.
			const hold = pingHoldRef.current;
			if (hold) {
				if (hold.timer) clearTimeout(hold.timer);
				pingHoldRef.current = null;
				const live = useVTTStore.getState();
				const wheel = live.pingWheel;
				hideWheelDom(document.querySelector<HTMLElement>("[data-ping-wheel]"));
				live.closePingWheel();
				if (e.type !== "pointercancel" && wheel) {
					sendPingRef.current(wheel.hover ?? live.pingKind, {
						x: wheel.worldX,
						y: wheel.worldY,
					});
				}
				return;
			}
			// Luz: soltar fecha o círculo ou retângulo arrastado (cancelar o toque
			// descarta). A área nova já nasce selecionada para trocar a luz ou apagar.
			if (lightDragRef.current) {
				const start = lightDragRef.current;
				lightDragRef.current = null;
				lightPreviewLayerRef.current?.clear();
				const store = useVTTStore.getState();
				const mode = store.lightDrawShape;
				const sourceMode = isLightSourceMode(mode);
				if (
					e.type !== "pointercancel" &&
					store.activeTool === "light" &&
					store.isGM &&
					start.mode === mode &&
					(mode === "circle" || mode === "rect" || sourceMode)
				) {
					const end = screenToWorld(e.clientX, e.clientY);
					const geometry = sourceMode
						? sourceFromDrag(
								mode,
								start,
								end,
								scene?.gridSize || 70,
								start.mount,
							)
						: geometryFromDrag(mode, start, end);
					if (geometry) {
						void createLightZone(
							geometry,
							sourceMode ? "bright" : store.lightDrawLevel,
						).then((id) => {
							const live = useVTTStore.getState();
							if (id && live.activeSceneId === store.activeSceneId)
								live.setSelectedLightZoneId(id);
						});
					}
				}
				return;
			}
			// Parede: soltar grava o movimento UMA vez (a prévia que apareceu); um
			// clique sem arrastar só seleciona.
			const wallPress = wallPressRef.current;
			if (wallPress) {
				if (e.type !== "pointercancel" && wallPress.moved) {
					commitWallMoves(wallPress.last.moves);
				} else if (
					e.type !== "pointercancel" &&
					wallPress.wasMultiSelected &&
					wallPress.mode === "body"
				) {
					useVTTStore.getState().setSelectedWallIds([wallPress.hitId]);
				}
				endWallPress();
			}
			const right = rightPressRef.current;
			rightPressRef.current = null;
			const marquee = marqueeRef.current;
			marqueeRef.current = null;
			hideMarquee(marqueeElRef.current);

			// A touch/pen tap on a token (no drag) selects it and opens its panel.
			const press = tokenPressRef.current;
			const pending = pendingTokenDragRef.current;
			tokenPressRef.current = null;
			// Depois do toque longo (lista de status) o mesmo toque não abre o menu.
			const longPressed = statusLongPressRef.current.end();
			if (
				press &&
				!longPressed &&
				tokenPressEndAction(press, e.clientX, e.clientY) === "open-panel"
			) {
				swallowTapClickRef.current = press.pointerType === "touch";
				// Para o jogador, o toque mostra a faixa de jogo e o mapa continua à
				// vista. O painel completo abre em "Mais" ou no segundo toque.
				const { isGM, isCoGM } = useVTTStore.getState();
				if (isGM || isCoGM) setActiveTokenIdForMenu(press.tokenId);
			}
			if (
				press &&
				pending?.additive &&
				!longPressed &&
				isTokenTap(press, e.clientX, e.clientY)
			) {
				toggleSelectTokenId(press.tokenId, true);
			} else if (
				press &&
				!pending?.additive &&
				!longPressed &&
				isTokenTap(press, e.clientX, e.clientY)
			) {
				const selected = useVTTStore.getState().selectedTokenIds;
				if (selected.length > 1 && selected.includes(press.tokenId)) {
					setSelectedTokenIds([press.tokenId]);
				}
			}
			if (right && !right.moved && right.tokenId && !longPressed) {
				setSelectedTokenIds([right.tokenId]);
				setActiveTokenIdForMenu(right.tokenId);
			}
			if (marquee?.moved && scene) {
				const rect = container.getBoundingClientRect();
				const start = screenToWorld(
					rect.left + marquee.startX,
					rect.top + marquee.startY,
				);
				const end = screenToWorld(e.clientX, e.clientY);
				const live = useVTTStore.getState();
				const hits = tokensInsideRect(
					live.tokens
						.filter(
							(item) =>
								(live.isGM || (!item.isHidden && item.layer !== "gm")) &&
								canSelectTokenLayer(live.activeLayer, item.layer) &&
								canControlVTTToken(
									item,
									userIdRef.current,
									live.isGM || live.isCoGM,
									characterOwnersRef.current,
								) &&
								!item.isLocked,
						)
						.map((item) => ({ id: item.id, x: item.x, y: item.y })),
					{ x0: start.x, y0: start.y, x1: end.x, y1: end.y },
				);
				setSelectedTokenIds(
					selectionFromMarquee(live.selectedTokenIds, hits, marquee.additive),
				);
				setActiveTokenIdForMenu(null);
			}

			// Finish Fog of War Drawing and Commit
			if (activeTool === "fog" && isGM && fogStrokeStartRef.current) {
				const start = fogStrokeStartRef.current;
				const end = screenToWorld(e.clientX, e.clientY);
				fogStrokeStartRef.current = null;

				if (fogBrushPreviewLayerRef.current) {
					fogBrushPreviewLayerRef.current.clear();
				}

				let newFogPath: VTTFogPath | null = null;
				const id = `fog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

				if (
					activeFogTool === "brush" &&
					fogCurrentPointsRef.current.length > 0
				) {
					newFogPath = {
						id,
						type: "brush",
						mode: activeFogMode,
						brushRadius: fogBrushRadius,
						points: [...fogCurrentPointsRef.current],
					};
				} else if (activeFogTool === "rect") {
					const rw = Math.abs(end.x - start.x);
					const rh = Math.abs(end.y - start.y);
					if (rw > 5 && rh > 5) {
						newFogPath = {
							id,
							type: "rect",
							mode: activeFogMode,
							x: Math.min(start.x, end.x),
							y: Math.min(start.y, end.y),
							width: rw,
							height: rh,
						};
					}
				} else if (activeFogTool === "circle") {
					const radius = Math.hypot(end.x - start.x, end.y - start.y);
					if (radius > 5) {
						newFogPath = {
							id,
							type: "circle",
							mode: activeFogMode,
							x: start.x,
							y: start.y,
							radius,
						};
					}
				}

				if (newFogPath) {
					addFogPath(newFogPath);
					// Cobrir (ocultar) também apaga a memória de exploração debaixo do
					// traço: senão a área já explorada "furava" a névoa e não escurecia.
					if (scene?.fogExploration) uncoverExploredUnder(newFogPath, scene);
					if (onBroadcastFog) {
						onBroadcastFog(newFogPath);
					}
					if (onPersistFog) {
						onPersistFog([...fogPaths, newFogPath]);
					}
				}
				fogCurrentPointsRef.current = [];
				return;
			}

			if (pendingTokenDragRef.current) {
				lastTokenTapRef.current = {
					id: pendingTokenDragRef.current.id,
					time: Date.now(),
				};
				pendingTokenDragRef.current = null;
			}

			// Finish Token Dragging with Magnetic Grid Snapping & Persistence.
			// Clear the drag flag only after the snapped position is stored, so
			// a broadcast that arrives in between cannot start interpolating.
			const group = dragGroupRef.current;
			if (group && draggingTokenIdRef.current && scene) {
				const worldPoint = screenToWorld(e.clientX, e.clientY);
				const moved = translateMembers(
					group.members,
					worldPoint.x - group.grabX,
					worldPoint.y - group.grabY,
				);
				const liveTokens = useVTTStore.getState().tokens;
				const dropMoves = moved.flatMap((member) => {
					const orig = group.members.find((m) => m.id === member.id);
					const token = liveTokens.find((item) => item.id === member.id);
					if (!token || !orig) return [];
					const snapped = snapToGrid(
						{ x: member.x, y: member.y },
						scene.gridType,
						scene.gridSize,
						token.sizeCells,
						gridOrigin,
					);
					return [
						{ id: member.id, from: { x: orig.x, y: orig.y }, to: snapped },
					];
				});
				commitTokenMovesRef.current(dropMoves, { commitUnchanged: true });
				paintAurasRef.current();
				draggingTokenIdRef.current = null;
				dragGroupRef.current = null;
				setDraggedTokenIds([]);
				destroyChildren(dragGhostLayerRef.current);
			}

			if (isDraggingViewportRef.current) {
				isDraggingViewportRef.current = false;
				container.style.cursor =
					isSpaceHeldRef.current || activeTool === "pan" ? "grab" : "default";
			}

			const rulerPress = rulerPressRef.current;
			rulerPressRef.current = null;
			if (rulerPress && activeTool === "ruler" && rulerCtx) {
				const current = useVTTStore.getState().activeMeasurement;
				const next = rulerPointerUp(
					{
						measurement: current,
						press: rulerPress,
						lastClick: lastRulerClickRef.current,
					},
					{ world: snapRuler(screenToWorld(e.clientX, e.clientY)) },
					rulerCtx,
				);
				if (next.measurement !== current)
					setActiveMeasurement(next.measurement);
			}
			// Clique direito no chão (sem arrastar) tira o último ponto.
			if (
				right &&
				!right.moved &&
				!right.tokenId &&
				activeTool === "ruler" &&
				rulerCtx
			) {
				const current = useVTTStore.getState().activeMeasurement;
				if (current) setActiveMeasurement(rulerUndo(current, rulerCtx));
			}

			if (templateStartRef.current && scene && activeTool === "template") {
				const start = templateStartRef.current;
				templateStartRef.current = null;
				// A faixa da magia cresce ao marcar: o mesmo toque não aperta "Pronto".
				swallowTapClickRef.current = e.pointerType === "touch";
				const end = snapToGrid(
					screenToWorld(e.clientX, e.clientY),
					scene.gridType,
					scene.gridSize,
					1,
					gridOrigin,
				);
				const spellName = useVTTStore.getState().templateSpellName.trim();
				const placed: VTTSpellTemplate = {
					id: crypto.randomUUID(),
					kind: activeTemplateKind,
					originX: start.x,
					originY: start.y,
					targetX: end.x,
					targetY: end.y,
					color: userColor,
					userName: userNameRef.current,
					...(userIdRef.current ? { userId: userIdRef.current } : {}),
					...(spellName ? { spellName } : {}),
					...templateSize(),
				};
				addPlacedTemplate(placed);
				if (onBroadcastTemplate) onBroadcastTemplate(placed, true);
			}
		};

		const handleContextMenu = (e: MouseEvent) => e.preventDefault();

		// touchend follows pointerup; cancelling it drops the synthesized click.
		const handleTouchEnd = (e: TouchEvent) => {
			if (!swallowTapClickRef.current) return;
			swallowTapClickRef.current = false;
			if (e.cancelable) e.preventDefault();
		};

		container.addEventListener("pointerdown", captureFinger, true);
		window.addEventListener("keydown", handleKeyDown);
		window.addEventListener("keyup", handleKeyUp);
		container.addEventListener("wheel", handleWheel, { passive: false });
		container.addEventListener("pointerdown", captureMapMarkerPlacement, true);
		container.addEventListener("pointerdown", handlePointerDown);
		container.addEventListener("contextmenu", handleContextMenu);
		container.addEventListener("touchend", handleTouchEnd, { passive: false });
		window.addEventListener("blur", releaseHeldKeys);
		document.addEventListener("visibilitychange", handleVisibility);
		window.addEventListener("pointermove", handlePointerMove);
		window.addEventListener("pointerup", handlePointerUp);
		window.addEventListener("pointercancel", handlePointerUp);
		// A cena pode mudar com a peça parada na borda: o mapa segue andando.
		if (touchDragRef.current && dragGroupRef.current) {
			touchDragRef.current.time = performance.now();
			edgeFrameRef.current = requestAnimationFrame(followEdge);
		}

		return () => {
			camera.flush();
			cancelAnimationFrame(edgeFrameRef.current);
			edgeFrameRef.current = 0;
			container.removeEventListener("pointerdown", captureFinger, true);
			window.removeEventListener("keydown", handleKeyDown);
			window.removeEventListener("keyup", handleKeyUp);
			container.removeEventListener("wheel", handleWheel);
			container.removeEventListener(
				"pointerdown",
				captureMapMarkerPlacement,
				true,
			);
			container.removeEventListener("pointerdown", handlePointerDown);
			container.removeEventListener("touchend", handleTouchEnd);
			container.removeEventListener("contextmenu", handleContextMenu);
			window.removeEventListener("blur", releaseHeldKeys);
			document.removeEventListener("visibilitychange", handleVisibility);
			window.removeEventListener("pointermove", handlePointerMove);
			window.removeEventListener("pointerup", handlePointerUp);
			window.removeEventListener("pointercancel", handlePointerUp);
		};
	}, [
		fingers,
		setViewport,
		activeTool,
		scene,
		updateToken,
		updateTokens,
		onBroadcastDrag,
		onBroadcastDragBatch,
		onBroadcastCursor,
		onBroadcastFog,
		onBroadcastTemplate,
		onPersistFog,
		fogPaths,
		addFogPath,
		activeFogTool,
		activeFogMode,
		fogBrushRadius,
		userColor,
		isGM,
		diagonalRule,
		activeTemplateKind,
		setActiveMeasurement,
		setSelectedTokenIds,
		setActiveTokenIdForMenu,
		setDraggedTokenIds,
		toggleSelectTokenId,
		setPreviewTemplate,
		addPlacedTemplate,
	]);

	const combatFogReady = useVTTStore(
		(state) => state.fogLoadStatus === "ready",
	);
	const visibleCombatants = useMemo(
		() => new Set(tokenVisibility.split("|")),
		[tokenVisibility],
	);

	const selectedAttacker =
		selectedTokenIds.length === 1 && activeTool === "select"
			? tokens.find(({ id }) => id === selectedTokenIds[0])
			: undefined;
	const canSeeAttackToken = (token: VTTToken) =>
		(isGM || (!token.isHidden && token.layer !== "gm")) &&
		visibleCombatants.has(token.id) &&
		(!planAttackFog ||
			(combatFogReady &&
				(!planAttackFog(token) ||
					Boolean(
						scene?.fogExploration && isSeenByAny(token, visionList, blockers),
					))));
	const turnToken = followTokenId
		? tokens.find(({ id }) => id === followTokenId)
		: undefined;
	const turnFocusKey =
		turnToken && turnToken.sceneId === sceneId && turnToken.layer !== "map"
			? JSON.stringify([sceneId, followCombatId, followRound, turnToken.id])
			: null;
	const canFocusTurn = Boolean(
		turnToken &&
			(isGM || !sceneFogEnabled || (combatFogReady && visionReady)) &&
			canSeeAttackToken(turnToken),
	);
	// Sem "Seguir turnos", a câmera ainda busca a peça da pessoa na própria vez,
	// e só se ela estiver fora da área livre do mapa.
	const ownTurn = Boolean(
		!canManageTokens &&
			turnToken &&
			sceneId &&
			ownsPlayableToken(turnToken, sceneId, user?.id, characterOwners),
	);
	const focusedTurn = useRef<{ key: string; centered: boolean } | null>(null);
	useEffect(() => {
		const app = appRef.current;
		if ((!followTurns && !ownTurn) || !turnFocusKey || !followTokenId) {
			focusedTurn.current = null;
			return;
		}
		if (focusedTurn.current?.key !== turnFocusKey) {
			focusedTurn.current = { key: turnFocusKey, centered: false };
		}
		if (!rendererReady || !app || !canFocusTurn || focusedTurn.current.centered)
			return;

		const { tokens, activeSceneId, viewport } = useVTTStore.getState();
		if (activeSceneId !== sceneId) return;
		const token = tokens.find(({ id }) => id === followTokenId);
		if (!token || app.screen.width === 0 || app.screen.height === 0) return;
		focusedTurn.current.centered = true;
		if (isDraggingViewportRef.current || draggingTokenIdRef.current) return;

		if (
			!followTurns &&
			containerRef.current &&
			!viewportKeeping(
				token,
				viewport,
				app.screen,
				planInsets(containerRef.current),
				0,
			)
		)
			return;
		return glidePlanCamera(
			viewportCenteredOn(
				token,
				viewport.scale,
				app.screen,
				containerRef.current && planInsets(containerRef.current),
			),
			() =>
				isDraggingViewportRef.current || draggingTokenIdRef.current !== null,
		);
	}, [
		canFocusTurn,
		followTokenId,
		followTurns,
		ownTurn,
		rendererReady,
		sceneId,
		turnFocusKey,
	]);

	// Andar pelo teclado não tem ponteiro para segurar a peça na tela: quando ela
	// chega perto da borda livre, a câmera vai junto.
	const followTokenRef = useRef<(tokenId: string) => void>(() => {});
	followTokenRef.current = (tokenId) => {
		const app = appRef.current;
		const board = containerRef.current;
		const { tokens, viewport } = useVTTStore.getState();
		const token = tokens.find(({ id }) => id === tokenId);
		if (!app || !board || !token || isDraggingViewportRef.current) return;
		const next = viewportKeeping(
			token,
			viewport,
			app.screen,
			planInsets(board),
			FOLLOW_CELLS * (sceneGridSize || 70) * viewport.scale,
		);
		if (next) glidePlanCamera(next, () => isDraggingViewportRef.current);
	};
	const locateToken = (token: VTTToken) => {
		const app = appRef.current;
		if (!app?.screen.width || !app.screen.height) return;
		glidePlanCamera(
			viewportCenteredOn(
				token,
				// De longe, a peça volta em tamanho de jogo.
				Math.max(
					useVTTStore.getState().viewport.scale,
					LOCATE_CELL_PX / (sceneGridSize || 70),
				),
				app.screen,
				containerRef.current && planInsets(containerRef.current),
			),
			() => isDraggingViewportRef.current,
		);
	};

	const canAttack =
		scene &&
		selectedAttacker &&
		selectedAttacker.sceneId === scene.id &&
		selectedAttacker.layer !== "map" &&
		canSeeAttackToken(selectedAttacker) &&
		canControlVTTToken(
			selectedAttacker,
			user?.id,
			canManageTokens,
			characterOwners,
		);

	// Com uma peça só, o jogador examina e pede passagem sem precisar escolhê-la.
	const playableTokens =
		canManageTokens || !scene || selectedTokenIds.length > 0
			? []
			: tokens.filter((token) =>
					ownsPlayableToken(token, scene.id, user?.id, characterOwners),
				);
	const discoveryToken =
		tokens.find(({ id }) => id === selectedTokenIds[0]) ??
		(playableTokens.length === 1 ? playableTokens[0] : undefined);

	const canSeeOnBoard = (token: VTTToken) =>
		!!scene &&
		(ownsPlayableToken(token, scene.id, user?.id, characterOwners) ||
			((!sceneFogEnabled ||
				(combatFogReady && (!scene.fogExploration || visionReady))) &&
				canSeeAttackToken(token)));
	// biome-ignore lint/correctness/useExhaustiveDependencies: canSeeOnBoard nasce a cada render; o que ela lê está na lista
	const boardIds = useMemo(
		() => new Set(tokens.filter(canSeeOnBoard).map(({ id }) => id)),
		[
			tokens,
			scene,
			user?.id,
			characterOwners,
			isGM,
			sceneFogEnabled,
			combatFogReady,
			visionReady,
			visibleCombatants,
			planAttackFog,
			visionList,
			blockers,
		],
	);
	useSpellSight(tokens, canSeeOnBoard);
	const seenCast = useFrozenCast(cast, (id) => boardIds.has(id));
	usePlanSpellFx({
		ready: rendererReady,
		appRef,
		layerRef: spellLayerRef,
		tokensRef: tokenDisplayObjectsRef,
		cell: sceneGridSize,
		cast: seenCast,
	});
	usePlanAreaFx({
		ready: rendererReady,
		appRef,
		layerRef: spellLayerRef,
		cell: sceneGridSize,
		sceneId,
		impact: areaImpact,
	});
	return (
		<div className="absolute inset-0 h-full w-full">
			<div
				ref={containerRef}
				data-vtt-canvas=""
				className="absolute inset-0 h-full w-full touch-none select-none overflow-hidden bg-background"
			/>
			<VTTTokenStatusTooltip visibleIds={boardIds} />
			{scene && renderRoster?.(canSeeOnBoard)}
			{scene && combatPanelOpen && (
				<VTTCombatPanel
					sceneActive={scene.isActive}
					userId={user?.id}
					characterOwners={characterOwners}
					canSeeToken={canSeeOnBoard}
				/>
			)}
			{!rendererReady && (
				<output className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">
					Preparando o mapa…
				</output>
			)}
			{scene && (
				<VTTBattleWatch
					sceneId={scene.id}
					tokens={tokens}
					visibleIds={boardIds}
					stamp={linkedSheetHp}
					cast={seenCast}
				/>
			)}
			{rendererReady && scene && (
				<VTTPlanTurn
					scene={scene}
					tokens={tokens}
					visibleIds={boardIds}
					stamp={linkedSheetHp}
					userId={user?.id}
					characterOwners={characterOwners}
					onLocate={locateToken}
				/>
			)}
			{rendererReady && scene && user?.id && (
				<VTTPlanPlay
					scene={scene}
					attacker={canAttack ? selectedAttacker : undefined}
					tokens={tokens}
					canSee={canSeeAttackToken}
					walls={blockers}
					boardRef={containerRef}
					pickingTargetRef={pickingAttackTargetRef}
					userId={user.id}
					characterOwners={characterOwners}
					canManage={canManageTokens}
					loupeTop={
						draggedForVision.length > 0
							? touchDragRef.current?.insets.top
							: undefined
					}
					dragFrom={
						draggedForVision.length > 0
							? dragGroupRef.current?.members.find(
									({ id }) => id === draggingTokenIdRef.current,
								)
							: undefined
					}
					linkedSheetHp={linkedSheetHp}
					tokenAvatars={tokenAvatars}
					onLocate={locateToken}
					onSpawnToken={onSpawnToken}
				/>
			)}

			<div
				ref={vitalLayerRef}
				aria-hidden="true"
				data-vtt-vitals=""
				className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
			/>
			{attackFeedback && (
				<VTTAttackResult
					key={attackFeedback.started}
					ref={attackLabelRef}
					feedback={attackFeedback}
				/>
			)}
			{scene && user?.id && rendererReady && (
				<VTTPlanDiscoveries
					planCommands={planCommands}
					key={`${scene.id}:${user.id}`}
					scene={scene}
					placeRef={placeMapMarkerRef}
					onActivateScene={onActivateScene}
					token={discoveryToken}
					visionSource={visionList.find(({ id }) => id === discoveryToken?.id)}
					onPassagePing={(point, passageId) =>
						sendPing("passage", point, passageId)
					}
				/>
			)}
			<canvas
				ref={loupeRef}
				hidden
				data-vtt-loupe=""
				className="pointer-events-none absolute top-0 left-0 z-20 size-[104px] rounded-full border-2 border-border bg-background shadow-xl"
			/>
			<div
				ref={marqueeElRef}
				className="pointer-events-none absolute z-10 hidden border border-primary bg-primary/20"
			/>
		</div>
	);
}
