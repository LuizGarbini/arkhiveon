import type { StudioCryptFloor } from "@/components/vtt-v2/studio-crypt-floor-layout";
import type { VTTAmbience } from "./ambience-audio";
import type { PingKind } from "./ping-kinds";
import type { StudioEnvironment } from "./studio-environment";
import type { StudioFurniture } from "./studio-furniture";
import type { StudioSurfaceEffect } from "./studio-surface-effects";
import type { StudioWaterBand } from "./studio-water";
import type { TokenFigure } from "./token-figure";
export type VTTGridType = "square" | "hex_pointy" | "hex_flat" | "none";
export type VTTGridScaleUnit = "m" | "ft" | "sq";
export type VTTLayer = "map" | "token" | "gm";
/** `chebyshev`: diagonal custa 1 casa (D&D 5e); `5105`: alterna 1 e 2 casas. */
export type VTTDiagonalRule = "euclidean" | "5105" | "chebyshev";

export interface VTTScene {
	id: string;
	campaignId: string;
	name: string;
	/** Frase curta que todos leem ao chegar à cena. */
	arrivalText?: string | null;
	mapImageUrl?: string | null;
	ambiencePreset?: VTTAmbience | null;
	combatAmbiencePreset?: VTTAmbience | null;
	combatActive?: boolean;
	publicationArrival?: { x: number; y: number };
	studioEntryPoint?: { x: number; y: number };
	studioEnvironment?: StudioEnvironment | null;
	studioCryptFloor?: StudioCryptFloor;
	studioFurniture?: StudioFurniture[];
	studioWater?: StudioWaterBand[];
	studioSurfaceEffects?: StudioSurfaceEffect[];
	gridType: VTTGridType;
	gridSize: number;
	gridColor: string;
	gridOpacity: number;
	gridScaleDistance: number;
	gridScaleUnit: VTTGridScaleUnit;
	/** Offset do grid em px (0 ≤ offset < gridSize). Migration 0058. */
	gridOffsetX: number;
	gridOffsetY: number;
	/** Escala do sprite do mapa (1 = tamanho original). UI só na F3. */
	mapScale: number;
	width: number;
	height: number;
	fogEnabled: boolean;
	fogExploration: boolean;
	/**
	 * Luz da cena (migration 0072). Escura: o jogador só enxerga até o alcance da
	 * visão no escuro. Ausente: cena clara.
	 */
	lightLevel?: "bright" | "dim" | "dark";
	isActive: boolean;
	orderIndex: number;
	/**
	 * Pasta na barra da mesa. Nulo ou ausente: a cena fica na raiz, como todas
	 * as cenas de antes das pastas.
	 */
	folderId?: string | null;
	createdAt?: string;
	updatedAt?: string;
}

/** Agrupamento da barra de cenas. Não guarda cenas; só o nome e a ordem. */
export interface VTTSceneFolder {
	id: string;
	campaignId: string;
	name: string;
	orderIndex: number;
	createdAt?: string;
}

/** Campos do grid que o painel de ajuste pode gravar; patch parcial. */
export type VTTSceneSettingsPatch = Partial<
	Pick<
		VTTScene,
		| "gridType"
		| "gridSize"
		| "gridColor"
		| "gridOpacity"
		| "gridScaleDistance"
		| "gridScaleUnit"
		| "gridOffsetX"
		| "gridOffsetY"
	>
>;

export interface VTTAura {
	radius: number;
	color: string;
	opacity?: number;
}

export interface VTTToken {
	hasIndependentSheet?: boolean;
	id: string;
	sceneId: string;
	characterId?: string | null;
	npcId?: string | null;
	name: string;
	avatarUrl?: string | null;
	figure?: TokenFigure | null;
	layer: VTTLayer;
	x: number;
	y: number;
	targetX?: number;
	targetY?: number;
	/** Pontos da animação da última rota. Não são persistidos na ficha. */
	travelPath?: readonly { x: number; y: number }[];
	sizeCells: number;
	rotation: number;
	hpCurrent?: number | null;
	hpMax?: number | null;
	tempHp?: number | null;
	elevation: number;
	conditions: string[];
	auras: VTTAura[];
	visionRange: number;
	isLocked: boolean;
	isHidden: boolean;
	controlledBy: string[];
	createdAt?: string;
	updatedAt?: string;
}

export type VTTFogShapeType = "brush" | "rect" | "circle" | "polygon";
export type VTTFogMode = "reveal" | "hide";

export interface VTTFogPath {
	id: string;
	type: VTTFogShapeType;
	mode: VTTFogMode;
	points?: { x: number; y: number }[];
	brushRadius?: number;
	x?: number;
	y?: number;
	width?: number;
	height?: number;
	radius?: number;
}

export type VTTRevealedPath = VTTFogPath;

export interface VTTFogState {
	id: string;
	sceneId: string;
	revealedPaths: VTTFogPath[];
	createdAt?: string;
	updatedAt?: string;
}

export interface VTTPingEvent {
	/** Único na mesa local. Broadcast antigo pode omitir; o receptor gera. */
	id?: string;
	x: number;
	y: number;
	userId: string;
	userName: string;
	color: string;
	timestamp: number;
	/** Tipo do ping. Broadcast antigo pode omitir: vale o ping comum. */
	kind?: PingKind;
	/** Destaque de personagem: o token que ganha as setas em volta. */
	tokenId?: string;
	/** Entrada escolhida ao pedir passagem pelo marcador do mapa. */
	passageId?: string;
}

export interface VTTRulerMeasurement {
	startX: number;
	startY: number;
	currentX: number;
	currentY: number;
	distance: number;
	unit: string;
	/** Pontos fixados, a origem inclusive. Sem eles, a régua é start → current. */
	waypoints?: { x: number; y: number }[];
	/** Distância de cada trecho, na ordem do caminho. */
	segments?: number[];
	/** Casas do caminho inteiro pela regra de diagonal. */
	cells?: number;
	/** Fixada com duplo clique ou Enter: não segue mais o cursor. */
	pinned?: boolean;
	userName?: string;
	color?: string;
}

export interface VTTPresenceUser {
	userId: string;
	userName: string;
	avatarUrl?: string | null;
	color: string;
	/** Escolheu a cor à mão (a automática cede a ela). */
	colorChosen?: boolean;
	isGM: boolean;
	/** Declarado pelo cliente na presença. O receptor não lê papel do payload. */
	isCoGM?: boolean;
	onlineAt: number;
	lastActiveAt?: number;
	cursor?: { x: number; y: number } | null;
}

export interface VTTRemoteCursor {
	userId: string;
	userName: string;
	color: string;
	x: number;
	y: number;
	timestamp: number;
}

export interface VTTRemoteMeasurement extends VTTRulerMeasurement {
	userId?: string;
}
