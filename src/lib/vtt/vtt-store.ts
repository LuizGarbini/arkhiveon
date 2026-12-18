import { create } from "zustand";
import type { StudioAttackFeedback } from "@/components/vtt-v2/studio-attack-aim";
import type { AreaImpact } from "./area-impact";
import {
	CURSOR_PALETTE,
	DEFAULT_CURSOR_COLOR,
	mustYieldColor,
	normalizeCursorColor,
	pickCursorColor,
} from "./cursor-color";
import {
	readChosenCursorColor,
	readShowRemoteCursors,
	writeChosenCursorColor,
	writeShowRemoteCursors,
} from "./cursor-prefs";
import type { DragMove } from "./drag-broadcast";
import type { LightPoint, LightToolMode, VTTLightZone } from "./light-zones";
import { DEFAULT_PING_KIND, type PingKind } from "./ping-kinds";
import {
	type ActivePing,
	admitPing,
	initialPingAdmission,
	type PingAdmission,
} from "./ping-queue";

import { rulerMeasurementForTool } from "./ruler-gesture";
import { createFolder, deleteFolder } from "./scene-folders";
import { withSceneGridDefaults } from "./scene-settings";
import type { VTTSpellTemplate, VTTTemplateKind } from "./template-math";
import type { CopiedToken } from "./token-clipboard";
import {
	type ActiveTokenOutcome,
	admitTokenOutcomes,
	type TokenOutcome,
} from "./token-outcomes";
import type { TokenSheetRow } from "./token-sheet";
import type {
	VTTDiagonalRule,
	VTTFogMode,
	VTTFogPath,
	VTTFogShapeType,
	VTTFogState,
	VTTLayer,
	VTTPingEvent,
	VTTPresenceUser,
	VTTRemoteCursor,
	VTTRemoteMeasurement,
	VTTRulerMeasurement,
	VTTScene,
	VTTSceneFolder,
	VTTToken,
} from "./types";
import type { LightLevel } from "./vision";
import { loadWallSnapPref, saveWallSnapPref } from "./wall-edit";
import {
	applyWallOp,
	type VTTWall,
	type WallKind,
	type WallOp,
	type WallPoint,
} from "./walls";

export type VTTTool =
	| "select"
	| "pan"
	| "ruler"
	| "ping"
	| "fog"
	| "template"
	| "wall"
	| "light";

/** Paredes da cena: `missing` = tabela ainda não existe (migração não aplicada). */
/** Roda de pings: onde abriu (tela e mapa), as opções e a que está sob o cursor. */
export interface PingWheelState {
	/** Centro da roda na tela (px do cliente). */
	x: number;
	y: number;
	/** Ponto do mapa onde o ping vai cair. */
	worldX: number;
	worldY: number;
	kinds: PingKind[];
	hover: PingKind | null;
	/**
	 * A roda existe desde o aperto (o mouse já escolhe o tipo), mas só é desenhada depois de
	 * um instante ou ao sair do miolo: um Ctrl+clique rápido não pisca a roda.
	 */
	visible: boolean;
}

/** Lista de tipos de ping: canto da lista, as opções e a que está sob o dedo. */
export interface PingPickerState {
	left: number;
	top: number;
	kinds: PingKind[];
	hover: PingKind | null;
}

type VTTFogLoadStatus = "idle" | "loading" | "ready" | "error";

export type VTTWallsStatus = "idle" | "loading" | "ready" | "missing" | "error";

/** Áreas de luz da cena: `missing` = tabela ainda não existe (migração não aplicada). */
export type VTTLightZonesStatus =
	| "idle"
	| "loading"
	| "ready"
	| "missing"
	| "error";

/** Mesmo corte de `useIsMobile` (390px cabe aqui). */
function isPhoneViewport(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(max-width: 639px)").matches
	);
}

export type { VTTRulerMeasurement } from "./types";

/** Paleta de cores de cursor/ping/régua (ver `cursor-color.ts`). */
export const VTT_PLAYER_COLORS = CURSOR_PALETTE;

interface VTTState {
	// Scenes
	scenes: VTTScene[];
	sceneFolders: VTTSceneFolder[];
	activeSceneId: string | null;
	passageArrival: { x: number; y: number } | null;
	isLoadingScenes: boolean;

	// Viewport state
	viewport: {
		x: number;
		y: number;
		scale: number;
	};

	// Active tool & layer
	activeTool: VTTTool;
	activeLayer: VTTLayer;
	diagonalRule: VTTDiagonalRule;
	activeTemplateKind: VTTTemplateKind;
	/** Alcance fixo dos próximos moldes, em casas; `null` = o arrasto define. */
	templateSizeCells: number | null;
	previewTemplate: VTTSpellTemplate | null;
	placedTemplates: VTTSpellTemplate[];
	remoteTemplates: Record<string, VTTSpellTemplate>;
	remoteTemplatePreviews: Record<string, VTTSpellTemplate>;
	/** Molde selecionado na mesa ou na lista. */
	selectedTemplateId: string | null;
	/** Nome da próxima magia colocada. Vazio usa o nome da forma. */
	templateSpellName: string;
	setRemoteTemplatePreview: (
		userId: string,
		template: VTTSpellTemplate | null,
	) => void;
	removeRemoteTemplates: (userId: string, ids: string[]) => void;
	removeTemplatesByIds: (ids: string[]) => void;
	setSelectedTemplateId: (id: string | null) => void;
	setTemplateSpellName: (name: string) => void;
	showTemplateControls: boolean;

	// Tokens & Fog for current scene
	tokens: VTTToken[];
	selectedTokenIds: string[];
	/** Cópia interna do Ctrl/Cmd+C. Não é a área de transferência do sistema. */
	tokenClipboard: {
		tokens: CopiedToken[];
		campaignId: string;
		userId: string;
	} | null;
	tokenSheets: Record<string, TokenSheetRow>;
	activeTokenIdForMenu: string | null;
	/** Token com status sob o ponteiro (Tooltip do DS sobre o canvas). */
	hoveredStatusTokenId: string | null;
	draggedTokenId: string | null;
	/** Every token currently following the pointer, including the grabbed one. */
	draggedTokenIds: string[];
	fogState: VTTFogState | null;
	fogLoadStatus: VTTFogLoadStatus;
	fogPaths: VTTFogPath[];
	activeFogTool: VTTFogShapeType;
	activeFogMode: VTTFogMode;
	fogBrushRadius: number;
	showFogControls: boolean;
	/** Mestre: realça o que os jogadores já exploraram e a visão atual de cada um. */
	showPlayerExploration: boolean;
	/** Mestre: desenha o cone de visão de TODOS os personagens (senão, só dos selecionados). */
	showAllVisionCones: boolean;

	// Realtime Presence & Remote Multiplayers
	onlineUsers: VTTPresenceUser[];
	remoteCursors: Record<string, VTTRemoteCursor>;
	remoteMeasurements: Record<string, VTTRemoteMeasurement>;
	userColor: string;
	/** A pessoa escolheu a cor (salva neste navegador); senão é a automática. */
	userColorChosen: boolean;
	/** Preferência local: mostrar o cursor com nome dos outros integrantes. */
	showRemoteCursors: boolean;

	// Overlays & Ephemeral Events
	activeMeasurement: VTTRulerMeasurement | null;
	activePings: ActivePing[];
	passageRequests: ActivePing[];
	areaImpact: (AreaImpact & { startedAt: number }) | null;
	attackFeedback: StudioAttackFeedback | null;
	showAttackFeedback: (
		sceneId: string,
		feedback: Omit<StudioAttackFeedback, "started">,
	) => void;
	clearAttackFeedback: (current: StudioAttackFeedback) => void;
	/** Resultados de salvaguarda e dano em exibição sobre as peças. */
	tokenOutcomes: readonly ActiveTokenOutcome[];
	seenTokenOutcomes: readonly string[];
	showTokenOutcomes: (
		sceneId: string,
		outcomes: readonly TokenOutcome[],
	) => void;
	seenAreaImpacts: string[];
	showAreaImpact: (impact: AreaImpact) => void;

	pingAdmission: PingAdmission;

	// UI Panels
	showGridSettings: boolean;
	/** 390 px: seção "Mais ajustes" da barra do grid aberta. */
	gridMoreOpen: boolean;
	showSceneManager: boolean;
	showRosterDrawer: boolean;
	/** Ficha em foco (a de cima). */
	showCharacterSheetId: string | null;
	/** Fichas abertas na mesa (ordem de abertura, no máximo 3). */
	openSheetIds: string[];
	isGM: boolean;
	/** Co-mestre: vê como jogador, mas gerencia tokens e fichas. */
	isCoGM: boolean;

	// Actions
	setScenes: (scenes: VTTScene[]) => void;
	setSceneFolders: (folders: VTTSceneFolder[]) => void;
	upsertSceneFolder: (folder: VTTSceneFolder) => void;
	removeSceneFolder: (folderId: string) => void;
	setActiveSceneId: (sceneId: string | null) => void;
	followPublishedPassage: (
		campaignId: string,
		sourceId: string,
		destinationId: string,
		arrival?: { x: number; y: number },
	) => void;
	addScene: (scene: VTTScene) => void;
	updateScene: (sceneId: string, updates: Partial<VTTScene>) => void;
	removeScene: (sceneId: string) => void;

	setViewport: (
		updates: Partial<{ x: number; y: number; scale: number }>,
	) => void;
	resetViewport: () => void;

	setActiveTool: (tool: VTTTool) => void;
	setActiveLayer: (layer: VTTLayer) => void;
	setDiagonalRule: (rule: VTTDiagonalRule) => void;
	setActiveTemplateKind: (kind: VTTTemplateKind) => void;
	setTemplateSizeCells: (cells: number | null) => void;
	setPreviewTemplate: (template: VTTSpellTemplate | null) => void;
	addPlacedTemplate: (template: VTTSpellTemplate) => void;
	clearPlacedTemplates: () => void;
	setRemoteTemplate: (
		userId: string,
		template: VTTSpellTemplate | null,
	) => void;
	setShowTemplateControls: (show: boolean) => void;

	setTokens: (tokens: VTTToken[]) => void;
	addToken: (token: VTTToken) => void;
	updateToken: (tokenId: string, updates: Partial<VTTToken>) => void;
	/** Vários tokens de uma vez (seta/arrasto em grupo): uma única mudança na store. */
	updateTokens: (
		batch: readonly { tokenId: string; updates: Partial<VTTToken> }[],
	) => void;
	setTokenTargetPosition: (
		tokenId: string,
		targetX: number,
		targetY: number,
	) => void;
	/** Vários alvos de uma vez (arrasto em grupo): uma única mudança na store. */
	setTokenTargetPositions: (moves: readonly DragMove[]) => void;
	removeToken: (tokenId: string) => void;
	setSelectedTokenIds: (ids: string[]) => void;
	setTokenClipboard: (clipboard: VTTState["tokenClipboard"]) => void;
	toggleSelectTokenId: (id: string, multiSelect?: boolean) => void;
	setActiveTokenIdForMenu: (id: string | null) => void;
	setHoveredStatusTokenId: (id: string | null) => void;
	setDraggedTokenId: (id: string | null) => void;
	setDraggedTokenIds: (ids: string[]) => void;

	// Fog Actions
	setFogState: (fogState: VTTFogState | null) => void;
	setFogLoadStatus: (sceneId: string, status: VTTFogLoadStatus) => void;
	setFogPaths: (paths: VTTFogPath[]) => void;
	addFogPath: (path: VTTFogPath) => void;
	clearFog: (mode: "all_hidden" | "all_revealed") => void;
	setActiveFogTool: (tool: VTTFogShapeType) => void;
	setActiveFogMode: (mode: VTTFogMode) => void;
	setFogBrushRadius: (radius: number) => void;
	setShowFogControls: (show: boolean) => void;
	setShowPlayerExploration: (show: boolean) => void;
	setShowAllVisionCones: (show: boolean) => void;

	// Presence & Broadcast actions
	setOnlineUsers: (users: VTTPresenceUser[]) => void;
	setRemoteCursor: (cursor: VTTRemoteCursor) => void;
	removeRemoteCursor: (userId: string) => void;
	setRemoteMeasurement: (
		userId: string,
		measurement: VTTRemoteMeasurement | null,
	) => void;
	setUserColor: (color: string) => void;
	/** Define a cor padrão: a escolhida antes ou a do id, fugindo das ocupadas. */
	initUserColor: (
		userId: string,
		others?: readonly { color: string }[],
	) => void;
	/** A pessoa escolhe a cor; fica salva por conta neste navegador. */
	chooseUserColor: (userId: string, color: string) => void;
	/** Volta para a cor automática (apaga a escolha salva). */
	resetUserColor: (
		userId: string,
		others?: readonly { color: string }[],
	) => void;
	/** Cor automática igual à de quem chegou antes: cede para uma livre. */
	reconcileUserColor: (
		me: { userId: string; onlineAt: number },
		others: readonly {
			userId: string;
			color: string;
			onlineAt: number;
			colorChosen?: boolean;
		}[],
	) => void;
	setShowRemoteCursors: (show: boolean) => void;

	setActiveMeasurement: (measurement: VTTRulerMeasurement | null) => void;
	/** `null` quando o ping foi descartado (throttle, duplicado ou já expirado). */
	addPing: (ping: VTTPingEvent, now?: number) => ActivePing | null;
	/** Tipo do próximo ping (Alt+clique, ferramenta Ping e o toque no mapa). */
	pingKind: PingKind;
	setPingKind: (kind: PingKind) => void;
	/** Roda de pings aberta (Ctrl + segurar), com a opção sob o cursor. */
	pingWheel: PingWheelState | null;
	openPingWheel: (wheel: PingWheelState) => void;
	setPingWheelHover: (hover: PingKind | null) => void;
	revealPingWheel: () => void;
	closePingWheel: () => void;
	/** Lista de tipos aberta ao segurar o botão de ping da barra (celular). */
	pingPicker: PingPickerState | null;
	openPingPicker: (picker: PingPickerState) => void;
	setPingPickerHover: (hover: PingKind | null) => void;
	closePingPicker: () => void;
	removePing: (id: string) => void;
	acknowledgePassageRequest: (request: ActivePing) => void;

	setShowGridSettings: (show: boolean) => void;
	setGridMoreOpen: (open: boolean) => void;
	setShowSceneManager: (show: boolean) => void;
	setShowRosterDrawer: (show: boolean) => void;
	/** Abre (ou traz para frente) a ficha; `null` fecha todas. */
	setShowCharacterSheetId: (characterId: string | null) => void;
	/** Fecha só esta ficha. */
	closeCharacterSheet: (id: string) => void;
	setIsGM: (isGM: boolean) => void;
	setIsCoGM: (isCoGM: boolean) => void;

	// Paredes (só mestre; F1)
	walls: VTTWall[];
	wallsStatus: VTTWallsStatus;
	selectedWallIds: string[];
	/** Pontos já fixados da polilinha em desenho (vazio = sem desenho). */
	wallDraft: WallPoint[];
	/** O que a ferramenta desenha agora: parede ou porta. */
	wallKind: WallKind;
	/** Encaixar a parede nos cantos da grade (padrão desligado; Shift inverte). */
	wallSnapGrid: boolean;
	wallUndo: WallOp[];
	wallRedo: WallOp[];
	setWalls: (walls: VTTWall[]) => void;
	setWallKind: (kind: WallKind) => void;
	setWallSnapGrid: (snap: boolean) => void;
	setWallsStatus: (status: VTTWallsStatus) => void;
	applyWallOpLocal: (op: WallOp) => void;
	setSelectedWallIds: (ids: string[]) => void;
	setWallDraft: (points: WallPoint[]) => void;
	setWallHistory: (undo: WallOp[], redo: WallOp[]) => void;

	// Áreas de luz (só mestre desenha; todos leem para calcular a visão)
	lightZones: VTTLightZone[];
	lightZonesStatus: VTTLightZonesStatus;
	selectedLightZoneId: string | null;
	/** Pontos já fixados do polígono em desenho (vazio = sem desenho). */
	lightDraft: LightPoint[];
	/** Luz e forma que a ferramenta desenha agora. */
	lightDrawLevel: LightLevel;
	lightDrawShape: LightToolMode;
	setLightZones: (zones: VTTLightZone[]) => void;
	setLightZonesStatus: (status: VTTLightZonesStatus) => void;
	addLightZoneLocal: (zone: VTTLightZone) => void;
	removeLightZoneLocal: (id: string) => void;
	setLightZoneLevelLocal: (id: string, level: LightLevel) => void;
	setSelectedLightZoneId: (id: string | null) => void;
	setLightDraft: (points: LightPoint[]) => void;
	setLightDrawLevel: (level: LightLevel) => void;
	setLightDrawShape: (shape: LightToolMode) => void;
}

export function sceneVisionReady(
	state: Pick<VTTState, "wallsStatus" | "lightZonesStatus">,
): boolean {
	return (
		state.wallsStatus === "ready" &&
		(state.lightZonesStatus === "ready" || state.lightZonesStatus === "missing")
	);
}

/** O ponteiro local está arrastando este token (sozinho ou num grupo)? */
export function isTokenDragged(
	state: { draggedTokenId: string | null; draggedTokenIds: readonly string[] },
	tokenId: string,
) {
	return (
		state.draggedTokenId === tokenId || state.draggedTokenIds.includes(tokenId)
	);
}

function applyTokenUpdate(
	state: { draggedTokenId: string | null; draggedTokenIds: readonly string[] },
	token: VTTToken,
	updates: Partial<VTTToken>,
): VTTToken {
	const next: VTTToken = { ...token, ...updates };
	// A local drag's x/y is where the token is. An old interpolation
	// target would pull the sprite back the other way on the next frame.
	if (
		isTokenDragged(state, token.id) &&
		(updates.x !== undefined || updates.y !== undefined) &&
		updates.targetX === undefined &&
		updates.targetY === undefined
	) {
		delete next.targetX;
		delete next.targetY;
	}
	const end = next.travelPath?.at(-1);
	if (
		end &&
		(end.x !== (next.targetX ?? next.x) || end.y !== (next.targetY ?? next.y))
	) {
		delete next.travelPath;
	}
	return next;
}

const MAX_PASSAGE_REQUESTS = 12;

const emptySceneContents = () => ({
	passageArrival: null,
	selectedTokenIds: [],
	activeTokenIdForMenu: null,
	hoveredStatusTokenId: null,
	tokens: [],
	tokenSheets: {},
	fogPaths: [],
	fogState: null,
	fogLoadStatus: "idle" as VTTFogLoadStatus,
	remoteCursors: {},
	remoteMeasurements: {},
	draggedTokenId: null,
	draggedTokenIds: [] as string[],
	activeMeasurement: null,
	activePings: [],
	passageRequests: [],
	pingAdmission: initialPingAdmission(),
	areaImpact: null,
	attackFeedback: null,
	seenAreaImpacts: [] as string[],
	tokenOutcomes: [] as readonly ActiveTokenOutcome[],
	seenTokenOutcomes: [] as readonly string[],
	placedTemplates: [],
	previewTemplate: null,
	remoteTemplates: {},
	remoteTemplatePreviews: {},
	selectedTemplateId: null,
	walls: [],
	wallsStatus: "idle" as VTTWallsStatus,
	selectedWallIds: [],
	wallDraft: [],
	wallKind: "wall" as WallKind,
	wallUndo: [],
	wallRedo: [],
	lightZones: [] as VTTLightZone[],
	lightZonesStatus: "idle" as VTTLightZonesStatus,
	selectedLightZoneId: null as string | null,
	lightDraft: [] as LightPoint[],
});

export const useVTTStore = create<VTTState>((set, get) => ({
	scenes: [],
	sceneFolders: [],
	activeSceneId: null,
	passageArrival: null,
	isLoadingScenes: false,

	viewport: {
		x: 0,
		y: 0,
		scale: 1,
	},

	activeTool: "select",
	activeLayer: "token",
	diagonalRule: "5105",
	activeTemplateKind: "cone60",
	templateSizeCells: null,
	previewTemplate: null,
	placedTemplates: [],
	remoteTemplates: {},
	remoteTemplatePreviews: {},
	selectedTemplateId: null,
	templateSpellName: "",
	showTemplateControls: false,

	tokens: [],
	tokenSheets: {},
	selectedTokenIds: [],
	tokenClipboard: null,
	activeTokenIdForMenu: null,
	hoveredStatusTokenId: null,
	draggedTokenId: null,
	draggedTokenIds: [],
	fogState: null,
	fogLoadStatus: "idle",
	fogPaths: [],
	activeFogTool: "brush",
	activeFogMode: "reveal",
	fogBrushRadius: 40,
	showFogControls: false,
	showPlayerExploration: true,
	showAllVisionCones: false,

	onlineUsers: [],
	remoteCursors: {},
	remoteMeasurements: {},
	// A cor real sai do id da pessoa em `initUserColor`, quando ela entra na mesa.
	userColor: DEFAULT_CURSOR_COLOR,
	userColorChosen: false,
	showRemoteCursors: readShowRemoteCursors(),

	activeMeasurement: null,
	activePings: [],
	passageRequests: [],
	pingKind: DEFAULT_PING_KIND,
	pingWheel: null,
	pingPicker: null,
	pingAdmission: initialPingAdmission(),
	areaImpact: null,
	attackFeedback: null,
	seenAreaImpacts: [] as string[],
	tokenOutcomes: [] as readonly ActiveTokenOutcome[],
	seenTokenOutcomes: [] as readonly string[],

	showGridSettings: false,
	gridMoreOpen: false,
	showSceneManager: false,
	showRosterDrawer: false,
	showCharacterSheetId: null,
	openSheetIds: [],
	isGM: false,
	isCoGM: false,

	walls: [],
	wallsStatus: "idle",
	selectedWallIds: [],
	wallDraft: [],
	wallKind: "wall",
	wallSnapGrid: loadWallSnapPref(),
	wallUndo: [],
	wallRedo: [],

	lightZones: [],
	lightZonesStatus: "idle",
	selectedLightZoneId: null,
	lightDraft: [],
	lightDrawLevel: "dark",
	lightDrawShape: "circle",

	setScenes: (scenes) =>
		set({ scenes: scenes.map((scene) => withSceneGridDefaults(scene)) }),
	setSceneFolders: (sceneFolders) => set({ sceneFolders }),
	upsertSceneFolder: (folder) =>
		set((state) => ({
			sceneFolders: createFolder(state.sceneFolders, folder),
		})),
	removeSceneFolder: (folderId) =>
		set((state) => {
			const next = deleteFolder(state.scenes, state.sceneFolders, folderId);
			return {
				sceneFolders: next.folders,
				scenes: next.scenes === state.scenes ? state.scenes : [...next.scenes],
			};
		}),
	setActiveSceneId: (sceneId) =>
		set((state) =>
			state.activeSceneId === sceneId
				? state
				: {
						activeSceneId: sceneId,
						...emptySceneContents(),
					},
		),
	followPublishedPassage: (campaignId, sourceId, destinationId, arrival) => {
		const state = get();
		if (state.activeSceneId !== sourceId || !state.isGM) return;
		const published = state.scenes.some(
			(scene) =>
				scene.id === destinationId &&
				scene.campaignId === campaignId &&
				scene.isActive,
		);
		if (!published) throw new Error("A mesa abriu outra cena.");
		set({
			...emptySceneContents(),
			activeSceneId: destinationId,
			passageArrival: arrival ?? null,
		});
	},
	addScene: (incoming) =>
		set((state) => {
			const scene = withSceneGridDefaults(incoming);
			if (!state.isGM && !scene.isActive) return state;
			const scenes = state.scenes.some((s) => s.id === scene.id)
				? state.scenes.map((s) => (s.id === scene.id ? scene : s))
				: [...state.scenes, scene];
			const nextId =
				!state.isGM && scene.isActive
					? scene.id
					: state.activeSceneId || scene.id;
			return {
				scenes: !state.isGM ? scenes.filter((s) => s.id === scene.id) : scenes,
				...(nextId !== state.activeSceneId ? emptySceneContents() : {}),
				activeSceneId: nextId,
			};
		}),
	updateScene: (sceneId, updates) =>
		set((state) => ({
			scenes: state.scenes.map((s) =>
				s.id === sceneId ? withSceneGridDefaults({ ...s, ...updates }) : s,
			),
		})),
	removeScene: (sceneId) =>
		set((state) => {
			const remaining = state.scenes.filter((s) => s.id !== sceneId);
			if (state.activeSceneId !== sceneId) return { scenes: remaining };
			return {
				scenes: remaining,
				...emptySceneContents(),
				activeSceneId:
					(state.isGM ? remaining[0] : remaining.find((s) => s.isActive))?.id ||
					null,
			};
		}),

	setViewport: (updates) =>
		set((state) => ({
			viewport: { ...state.viewport, ...updates },
		})),
	resetViewport: () =>
		set({
			viewport: { x: 0, y: 0, scale: 1 },
		}),

	setActiveTool: (tool) =>
		set((state) => ({
			activeTool: tool,
			showTemplateControls: tool === "template",
			showFogControls: tool === "fog",
			showGridSettings:
				tool === "fog" || tool === "template" ? false : state.showGridSettings,
			showRosterDrawer:
				tool === "fog" || tool === "template" ? false : state.showRosterDrawer,
			// Paredes só existem na camada do mestre: ao escolher a ferramenta, a
			// mesa vai para essa camada. Sair dela descarta o desenho e a seleção.
			...(tool === "wall"
				? { activeLayer: state.isGM ? ("gm" as const) : state.activeLayer }
				: { wallDraft: [], selectedWallIds: [] }),
			// Sair da ferramenta de luz descarta o polígono em desenho e a seleção.
			...(tool === "light"
				? {}
				: { lightDraft: [], selectedLightZoneId: null }),
			// Sair da Régua apaga a medição (inclusive a fixada).
			activeMeasurement: rulerMeasurementForTool(state.activeMeasurement, tool),
		})),
	setActiveLayer: (layer) =>
		set((state) => {
			const activeLayer = layer === "gm" && !state.isGM ? "token" : layer;
			// Sem a camada do mestre as paredes somem: a ferramenta Parede não faz
			// mais sentido, então volta para a seleção.
			if (activeLayer !== "gm" && state.activeTool === "wall") {
				return {
					activeLayer,
					activeTool: "select" as const,
					wallDraft: [],
					selectedWallIds: [],
				};
			}
			return { activeLayer };
		}),
	setDiagonalRule: (rule) => set({ diagonalRule: rule }),
	setActiveTemplateKind: (kind) => set({ activeTemplateKind: kind }),
	setTemplateSizeCells: (cells) => set({ templateSizeCells: cells }),
	setPreviewTemplate: (template) => set({ previewTemplate: template }),
	addPlacedTemplate: (template) =>
		set((state) => ({
			placedTemplates: [
				...state.placedTemplates.filter((t) => t.id !== template.id),
				template,
			],
			previewTemplate: null,
			...(state.isGM && { selectedTemplateId: template.id }),
		})),
	clearPlacedTemplates: () =>
		set((state) => ({
			placedTemplates: [],
			previewTemplate: null,
			selectedTemplateId: state.remoteTemplates[state.selectedTemplateId ?? ""]
				? state.selectedTemplateId
				: null,
		})),
	removeTemplatesByIds: (ids) =>
		set((state) => {
			if (ids.length === 0) return state;
			const drop = new Set(ids);
			let placedHit = false;
			const placedTemplates = state.placedTemplates.filter((template) => {
				if (!drop.has(template.id)) return true;
				placedHit = true;
				return false;
			});
			let remoteHit = false;
			const remoteTemplates: Record<string, VTTSpellTemplate> = {};
			for (const [id, template] of Object.entries(state.remoteTemplates)) {
				if (drop.has(id)) remoteHit = true;
				else remoteTemplates[id] = template;
			}
			if (!placedHit && !remoteHit) return state;
			return {
				placedTemplates: placedHit ? placedTemplates : state.placedTemplates,
				remoteTemplates: remoteHit ? remoteTemplates : state.remoteTemplates,
				selectedTemplateId:
					state.selectedTemplateId && drop.has(state.selectedTemplateId)
						? null
						: state.selectedTemplateId,
			};
		}),
	setSelectedTemplateId: (selectedTemplateId) => set({ selectedTemplateId }),
	setTemplateSpellName: (templateSpellName) => set({ templateSpellName }),
	setRemoteTemplate: (userId, template) =>
		set((state) => {
			if (!template) {
				const next = { ...state.remoteTemplates };
				for (const [id, placed] of Object.entries(next)) {
					if (placed.userId === userId) delete next[id];
				}
				return { remoteTemplates: next };
			}
			return {
				remoteTemplates: {
					...state.remoteTemplates,
					[template.id]: { ...template, userId },
				},
			};
		}),
	setRemoteTemplatePreview: (userId, template) =>
		set((state) => {
			const next = { ...state.remoteTemplatePreviews };
			if (template) next[userId] = { ...template, userId };
			else delete next[userId];
			return { remoteTemplatePreviews: next };
		}),
	removeRemoteTemplates: (userId, ids) =>
		set((state) => ({
			remoteTemplates: Object.fromEntries(
				Object.entries(state.remoteTemplates).filter(
					([id, template]) => template.userId !== userId || !ids.includes(id),
				),
			),
		})),
	setShowTemplateControls: (show) =>
		set(
			show
				? {
						showTemplateControls: true,
						showGridSettings: false,
						showFogControls: false,
						showRosterDrawer: false,
					}
				: { showTemplateControls: false },
		),

	setTokens: (tokens) =>
		set((state) => ({
			tokens: tokens.filter((t) => t.sceneId === state.activeSceneId),
		})),
	addToken: (token) =>
		set((state) =>
			token.sceneId !== state.activeSceneId
				? state
				: {
						tokens: state.tokens.some((t) => t.id === token.id)
							? state.tokens.map((t) => (t.id === token.id ? token : t))
							: [...state.tokens, token],
					},
		),
	updateToken: (tokenId, updates) =>
		set((state) => ({
			tokens: state.tokens.map((t) =>
				t.id === tokenId ? applyTokenUpdate(state, t, updates) : t,
			),
		})),
	updateTokens: (batch) =>
		set((state) => {
			if (batch.length === 0) return state;
			const byId = new Map<string, Partial<VTTToken>>();
			for (const item of batch) {
				byId.set(item.tokenId, {
					...byId.get(item.tokenId),
					...item.updates,
				});
			}
			return {
				tokens: state.tokens.map((t) => {
					const updates = byId.get(t.id);
					return updates ? applyTokenUpdate(state, t, updates) : t;
				}),
			};
		}),
	setTokenTargetPosition: (tokenId, targetX, targetY) =>
		set((state) => {
			// The pointer owns this token until pointerup. A drag broadcast
			// (including an echo) must not start a second position.
			if (isTokenDragged(state, tokenId)) return state;
			const current = state.tokens.find((t) => t.id === tokenId);
			if (
				!current ||
				(current.targetX === targetX && current.targetY === targetY)
			)
				return state;
			return {
				tokens: state.tokens.map((t) =>
					t.id === tokenId
						? { ...t, targetX, targetY, travelPath: undefined }
						: t,
				),
			};
		}),
	setTokenTargetPositions: (moves) =>
		set((state) => {
			const byId = new Map<string, DragMove>();
			for (const move of moves) {
				// O ponteiro manda nos tokens que ele está arrastando.
				if (isTokenDragged(state, move.tokenId)) continue;
				byId.set(move.tokenId, move);
			}
			let changed = false;
			const tokens = state.tokens.map((t) => {
				const target = byId.get(t.id);
				if (
					!target ||
					(t.targetX === target.x && t.targetY === target.y && !target.path)
				)
					return t;
				changed = true;
				return {
					...t,
					targetX: target.x,
					targetY: target.y,
					travelPath: target.path,
				};
			});
			return changed ? { tokens } : state;
		}),
	removeToken: (tokenId) =>
		set((state) => {
			const tokenSheets = { ...state.tokenSheets };
			delete tokenSheets[tokenId];
			return {
				tokenSheets,
				tokens: state.tokens.filter((t) => t.id !== tokenId),
				selectedTokenIds: state.selectedTokenIds.filter((id) => id !== tokenId),
				activeTokenIdForMenu:
					state.activeTokenIdForMenu === tokenId
						? null
						: state.activeTokenIdForMenu,
			};
		}),
	setSelectedTokenIds: (ids) => set({ selectedTokenIds: ids }),
	setTokenClipboard: (tokenClipboard) => set({ tokenClipboard }),
	toggleSelectTokenId: (id, multiSelect) =>
		set((state) => {
			if (multiSelect) {
				const isSelected = state.selectedTokenIds.includes(id);
				return {
					selectedTokenIds: isSelected
						? state.selectedTokenIds.filter((tId) => tId !== id)
						: [...state.selectedTokenIds, id],
				};
			}
			return { selectedTokenIds: [id] };
		}),
	// The token menu and the Biblioteca (roster) close each other.
	// No celular, menu e ficha nunca ficam abertos juntos.
	setActiveTokenIdForMenu: (id) =>
		set(
			id
				? {
						activeTokenIdForMenu: id,
						showRosterDrawer: false,
						...(isPhoneViewport()
							? { showCharacterSheetId: null, openSheetIds: [] }
							: {}),
					}
				: { activeTokenIdForMenu: null },
		),
	setHoveredStatusTokenId: (id) => set({ hoveredStatusTokenId: id }),
	setDraggedTokenId: (id) =>
		set({
			draggedTokenId: id,
			draggedTokenIds: id ? [id] : [],
		}),
	setDraggedTokenIds: (ids) =>
		set({
			draggedTokenIds: ids,
			draggedTokenId: ids[0] ?? null,
		}),

	setOnlineUsers: (users) => set({ onlineUsers: users }),
	setRemoteCursor: (cursor) =>
		set((state) =>
			// Com os cursores ocultos nada deles entra na store (nem processa).
			state.showRemoteCursors
				? {
						remoteCursors: {
							...state.remoteCursors,
							[cursor.userId]: cursor,
						},
					}
				: state,
		),
	removeRemoteCursor: (userId) =>
		set((state) => {
			const next = { ...state.remoteCursors };
			delete next[userId];
			return { remoteCursors: next };
		}),
	setRemoteMeasurement: (userId, measurement) =>
		set((state) => {
			if (!measurement) {
				const next = { ...state.remoteMeasurements };
				delete next[userId];
				return { remoteMeasurements: next };
			}
			return {
				remoteMeasurements: {
					...state.remoteMeasurements,
					[userId]: measurement,
				},
			};
		}),
	setUserColor: (color) => {
		const valid = normalizeCursorColor(color);
		if (valid) set({ userColor: valid });
	},
	initUserColor: (userId, others = []) => {
		const chosen = readChosenCursorColor(userId);
		if (chosen) {
			set({ userColor: chosen, userColorChosen: true });
			return;
		}
		set({
			userColor: pickCursorColor(
				userId,
				others.map((other) => other.color),
			),
			userColorChosen: false,
		});
	},
	chooseUserColor: (userId, color) => {
		const valid = normalizeCursorColor(color);
		if (!valid) return;
		writeChosenCursorColor(userId, valid);
		set({ userColor: valid, userColorChosen: true });
	},
	resetUserColor: (userId, others = []) => {
		writeChosenCursorColor(userId, null);
		set({
			userColor: pickCursorColor(
				userId,
				others.map((other) => other.color),
			),
			userColorChosen: false,
		});
	},
	reconcileUserColor: (me, others) =>
		set((state) => {
			if (state.userColorChosen) return state;
			const peers = others.filter((other) => other.userId !== me.userId);
			if (
				!mustYieldColor(
					{ userId: me.userId, color: state.userColor, onlineAt: me.onlineAt },
					peers.map((peer) => ({ ...peer, chosen: peer.colorChosen })),
				)
			)
				return state;
			return {
				userColor: pickCursorColor(
					me.userId,
					peers.map((peer) => peer.color),
				),
			};
		}),
	setShowRemoteCursors: (show) => {
		writeShowRemoteCursors(show);
		// Ao ocultar, os cursores já recebidos saem na hora.
		set(
			show
				? { showRemoteCursors: true }
				: { showRemoteCursors: false, remoteCursors: {} },
		);
	},

	setFogState: (fogState) =>
		set((state) =>
			fogState && fogState.sceneId !== state.activeSceneId
				? state
				: {
						fogState,
						fogPaths: fogState?.revealedPaths || [],
					},
		),
	setFogLoadStatus: (sceneId, status) =>
		set((state) =>
			state.activeSceneId === sceneId && state.fogLoadStatus !== status
				? { fogLoadStatus: status }
				: state,
		),
	setFogPaths: (paths) =>
		set((state) => ({
			fogPaths: paths,
			fogState: state.fogState
				? { ...state.fogState, revealedPaths: paths }
				: null,
		})),
	addFogPath: (path) =>
		set((state) => {
			const updated = [...state.fogPaths, path];
			return {
				fogPaths: updated,
				fogState: state.fogState
					? { ...state.fogState, revealedPaths: updated }
					: null,
			};
		}),
	clearFog: (mode) =>
		set((state) => {
			if (mode === "all_hidden") {
				return {
					fogPaths: [],
					fogState: state.fogState
						? { ...state.fogState, revealedPaths: [] }
						: null,
				};
			}
			// all_revealed: Single full rect reveal
			const activeScene = state.scenes.find(
				(s) => s.id === state.activeSceneId,
			);
			const fullRevealPath: VTTFogPath = {
				id: `reveal-all-${Date.now()}`,
				type: "rect",
				mode: "reveal",
				x: 0,
				y: 0,
				width: activeScene?.width || 4000,
				height: activeScene?.height || 4000,
			};
			return {
				fogPaths: [fullRevealPath],
				fogState: state.fogState
					? { ...state.fogState, revealedPaths: [fullRevealPath] }
					: null,
			};
		}),
	setActiveFogTool: (tool) => set({ activeFogTool: tool }),
	setActiveFogMode: (mode) => set({ activeFogMode: mode }),
	setFogBrushRadius: (radius) => set({ fogBrushRadius: radius }),
	setShowFogControls: (show) =>
		set(
			show
				? {
						showFogControls: true,
						showGridSettings: false,
						showTemplateControls: false,
						showRosterDrawer: false,
					}
				: { showFogControls: false },
		),

	setShowPlayerExploration: (show) => set({ showPlayerExploration: show }),
	setShowAllVisionCones: (show) => set({ showAllVisionCones: show }),

	setActiveMeasurement: (measurement) =>
		set({ activeMeasurement: measurement }),
	setPingKind: (pingKind) => set({ pingKind }),
	openPingWheel: (pingWheel) => set({ pingWheel }),
	setPingWheelHover: (hover) =>
		set((state) =>
			state.pingWheel && state.pingWheel.hover !== hover
				? { pingWheel: { ...state.pingWheel, hover } }
				: state,
		),
	openPingPicker: (pingPicker) => set({ pingPicker }),
	setPingPickerHover: (hover) =>
		set((state) =>
			state.pingPicker && state.pingPicker.hover !== hover
				? { pingPicker: { ...state.pingPicker, hover } }
				: state,
		),
	closePingPicker: () =>
		set((state) => (state.pingPicker ? { pingPicker: null } : state)),
	revealPingWheel: () =>
		set((state) =>
			state.pingWheel && !state.pingWheel.visible
				? { pingWheel: { ...state.pingWheel, visible: true } }
				: state,
		),
	closePingWheel: () =>
		set((state) => (state.pingWheel ? { pingWheel: null } : state)),
	showAreaImpact: (impact) =>
		set((state) =>
			impact.sceneId !== state.activeSceneId ||
			state.seenAreaImpacts.includes(impact.id)
				? state
				: {
						areaImpact: { ...impact, startedAt: performance.now() },
						seenAreaImpacts: [...state.seenAreaImpacts.slice(-31), impact.id],
					},
		),

	showAttackFeedback: (sceneId, feedback) =>
		set((state) =>
			state.activeSceneId === sceneId
				? { attackFeedback: { ...feedback, started: performance.now() } }
				: state,
		),
	clearAttackFeedback: (current) =>
		set((state) =>
			state.attackFeedback === current ? { attackFeedback: null } : state,
		),

	showTokenOutcomes: (sceneId, outcomes) =>
		set((state) =>
			admitTokenOutcomes(
				state,
				sceneId,
				outcomes,
				performance.now(),
				globalThis.document?.hidden === true,
			),
		),

	addPing: (ping, now = Date.now()) => {
		let accepted: ActivePing | null = null;
		set((state) => {
			const result = admitPing(
				{
					pings: state.activePings,
					lastAcceptedAt: state.pingAdmission.lastAcceptedAt,
					seq: state.pingAdmission.seq,
				},
				ping,
				now,
			);
			accepted = result.ping;
			if (
				result.state.pings === state.activePings &&
				result.state.lastAcceptedAt === state.pingAdmission.lastAcceptedAt &&
				result.state.seq === state.pingAdmission.seq
			) {
				return state;
			}
			const request = result.ping;
			return {
				activePings: result.state.pings,
				...(request?.kind === "passage" && state.isGM && state.activeSceneId
					? {
							passageRequests: [
								...state.passageRequests.filter(
									({ userId }) => userId !== request.userId,
								),
								request,
							].slice(-MAX_PASSAGE_REQUESTS),
						}
					: {}),
				pingAdmission: {
					lastAcceptedAt: result.state.lastAcceptedAt,
					seq: result.state.seq,
				},
			};
		});
		return accepted;
	},
	removePing: (id) =>
		set((state) => {
			if (!state.activePings.some((ping) => ping.id === id)) return state;
			return {
				activePings: state.activePings.filter((ping) => ping.id !== id),
			};
		}),

	acknowledgePassageRequest: (request) =>
		set((state) =>
			state.passageRequests.includes(request)
				? {
						passageRequests: state.passageRequests.filter(
							(entry) => entry !== request,
						),
					}
				: state,
		),

	setGridMoreOpen: (open) => set({ gridMoreOpen: open }),
	setShowGridSettings: (show) =>
		set(
			show
				? {
						showGridSettings: true,
						showFogControls: false,
						showTemplateControls: false,
						showRosterDrawer: false,
					}
				: { showGridSettings: false },
		),
	setShowSceneManager: (show) => set({ showSceneManager: show }),
	setShowRosterDrawer: (show) =>
		set(
			show
				? {
						showRosterDrawer: true,
						showGridSettings: false,
						showFogControls: false,
						showTemplateControls: false,
						showCharacterSheetId: null,
						openSheetIds: [],
						activeTokenIdForMenu: null,
					}
				: { showRosterDrawer: false },
		),
	setShowCharacterSheetId: (id) =>
		set((state) => {
			if (!id) return { showCharacterSheetId: null, openSheetIds: [] };
			// Sem limite: o mestre pode deixar todas as fichas abertas (ou minimizadas).
			const open = state.openSheetIds.includes(id)
				? state.openSheetIds
				: [...state.openSheetIds, id];
			return {
				showCharacterSheetId: id,
				openSheetIds: open,
				showRosterDrawer: false,
				activeTokenIdForMenu: null,
			};
		}),
	closeCharacterSheet: (id) =>
		set((state) => {
			const open = state.openSheetIds.filter((x) => x !== id);
			return {
				openSheetIds: open,
				showCharacterSheetId:
					state.showCharacterSheetId === id
						? (open.at(-1) ?? null)
						: state.showCharacterSheetId,
			};
		}),
	setIsGM: (isGM) =>
		set((state) => ({
			isGM,
			...(!isGM && state.isGM
				? {
						...emptySceneContents(),
						scenes: [],
						sceneFolders: [],
						activeSceneId: null,
						activeTool: "select" as const,
						showSceneManager: false,
						showFogControls: false,
						showPlayerExploration: false,
						showAllVisionCones: false,
						showGridSettings: false,
						showRosterDrawer: false,
						openSheetIds: [],
						showCharacterSheetId: null,
					}
				: {}),
			activeLayer:
				!isGM && state.activeLayer === "gm" ? "token" : state.activeLayer,
		})),
	setIsCoGM: (isCoGM) => set({ isCoGM }),

	setWalls: (walls) => set({ walls }),
	setWallKind: (wallKind) => set({ wallKind }),
	setWallSnapGrid: (wallSnapGrid) => {
		saveWallSnapPref(wallSnapGrid);
		set({ wallSnapGrid });
	},
	setWallsStatus: (wallsStatus) => set({ wallsStatus }),
	applyWallOpLocal: (op) =>
		set((state) => {
			const removed =
				op.kind === "delete" ? new Set(op.walls.map((w) => w.id)) : null;
			return {
				walls: applyWallOp(state.walls, op),
				selectedWallIds: removed
					? state.selectedWallIds.filter((id) => !removed.has(id))
					: state.selectedWallIds,
			};
		}),
	setSelectedWallIds: (selectedWallIds) => set({ selectedWallIds }),
	setWallDraft: (wallDraft) => set({ wallDraft }),
	setWallHistory: (wallUndo, wallRedo) => set({ wallUndo, wallRedo }),

	setLightZones: (lightZones) => set({ lightZones }),
	setLightZonesStatus: (lightZonesStatus) => set({ lightZonesStatus }),
	addLightZoneLocal: (zone) =>
		set((state) =>
			state.lightZones.some((z) => z.id === zone.id)
				? state
				: { lightZones: [...state.lightZones, zone] },
		),
	removeLightZoneLocal: (id) =>
		set((state) => ({
			lightZones: state.lightZones.filter((z) => z.id !== id),
			selectedLightZoneId:
				state.selectedLightZoneId === id ? null : state.selectedLightZoneId,
		})),
	setLightZoneLevelLocal: (id, level) =>
		set((state) => ({
			lightZones: state.lightZones.map((z) =>
				z.id === id ? { ...z, level } : z,
			),
		})),
	setSelectedLightZoneId: (selectedLightZoneId) => set({ selectedLightZoneId }),
	setLightDraft: (lightDraft) => set({ lightDraft }),
	setLightDrawLevel: (lightDrawLevel) => set({ lightDrawLevel }),
	setLightDrawShape: (lightDrawShape) => set({ lightDrawShape }),
}));
