import type {
	StudioTableScene,
	StudioToken,
} from "@/components/vtt-v2/studio-table-model";
import { convertDistance, METERS_PER_SQUARE } from "@/core/rules/units";
import { readLinkedSheetHp, resolveTokenHp } from "./character-hp";
import { snapToGrid } from "./grid-math";
import {
	isLightSource,
	type VTTLightSource,
	type VTTLightZone,
} from "./light-zones";
import { canControlVTTToken, type VTTCharacterOwner } from "./permissions";
import { STUDIO_ENVIRONMENT_GRID } from "./studio-environment";
import { shownTokenAvatarUrl } from "./token-avatar";
import { visibleTokenIds } from "./token-motion";
import { moveBlocked } from "./token-step";
import type { VTTScene, VTTToken } from "./types";
import { facingFromMove } from "./vision";
import { movementBlockingWalls, type VTTWall, type WallPoint } from "./walls";

export function canViewCampaign3D(scene: VTTScene, isGM: boolean) {
	return !!scene.mapImageUrl && (isGM || (scene.isActive && !scene.fogEnabled));
}

export function campaign3DBoard(
	scene: VTTScene,
	walls: readonly VTTWall[],
	isGM: boolean,
): StudioTableScene | null {
	if (!canViewCampaign3D(scene, isGM) || !scene.mapImageUrl) return null;
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	const environment = scene.studioEnvironment;
	const grid = environment ? STUDIO_ENVIRONMENT_GRID[environment] : undefined;
	// A imagem pode ganhar um pixel de diferença ao ser redimensionada no upload.
	const fittedGrid =
		grid &&
		Math.abs(scene.height - (scene.width * grid.rows) / grid.columns) < 4
			? grid
			: undefined;
	const scaleDistanceMeters =
		scene.gridScaleUnit === "sq"
			? scene.gridScaleDistance * METERS_PER_SQUARE
			: convertDistance(scene.gridScaleDistance, scene.gridScaleUnit, "m");
	const meters =
		scaleDistanceMeters && scaleDistanceMeters > 0
			? scaleDistanceMeters
			: METERS_PER_SQUARE;

	return {
		title: scene.name,
		theme: fittedGrid ? (environment ?? undefined) : undefined,
		image: scene.mapImageUrl,
		width,
		height,
		top: 0,
		bottom: height,
		cell: fittedGrid ? width / fittedGrid.columns : scene.gridSize,
		elevationPxPerMeter: scene.gridSize / meters,
		walls: walls.filter((wall) => wall.sceneId === scene.id),
		tokens: [],
	};
}

export function campaign3DLights(
	scene: VTTScene,
	zones: readonly VTTLightZone[],
): VTTLightSource[] {
	return zones.filter(
		(zone): zone is VTTLightSource =>
			zone.sceneId === scene.id &&
			isLightSource(zone) &&
			Number.isFinite(zone.x) &&
			Number.isFinite(zone.y) &&
			Number.isFinite(zone.radius) &&
			zone.radius > 0,
	);
}

export function campaign3DTokens(
	scene: VTTScene,
	tokens: readonly VTTToken[],
	isGM: boolean,
	avatars: ReadonlyMap<string, string | null>,
	linkedSheetHp = "",
): StudioToken[] {
	if (!canViewCampaign3D(scene, isGM)) return [];
	const visible = tokens.filter((token) => token.sceneId === scene.id);
	const ids = new Set(visibleTokenIds(visible, isGM, scene).split("|"));
	return visible
		.filter(({ id }) => ids.has(id))
		.map((token) => {
			const linked = readLinkedSheetHp(linkedSheetHp, token.characterId);
			const hp = resolveTokenHp({
				tokenHpCurrent: token.hpCurrent,
				tokenHpMax: token.hpMax,
				sheetHealth: linked?.health,
				sheetHealthMax: linked?.healthMax,
			});
			const vitals =
				hp.max > 0 && token.layer !== "gm"
					? {
							current: Math.max(0, hp.current),
							max: hp.max,
							temporary: Math.max(0, token.tempHp ?? 0),
						}
					: undefined;
			return {
				id: token.id,
				name: token.name,
				point: { x: token.targetX ?? token.x, y: token.targetY ?? token.y },
				portrait: shownTokenAvatarUrl(token, avatars) ?? undefined,
				sizeCells: token.sizeCells,
				viewerHidden: token.isHidden || token.layer === "gm",
				vitals,
				conditions: token.conditions,
				elevation: token.elevation,
			};
		});
}

export function campaign3DMoveCell(
	scene: VTTScene,
	token: Pick<VTTToken, "sizeCells">,
	point: WallPoint,
): WallPoint | null {
	const position = snapToGrid(
		point,
		scene.gridType,
		scene.gridSize,
		token.sizeCells,
		{ x: scene.gridOffsetX, y: scene.gridOffsetY },
	);
	if (
		!Number.isFinite(position.x) ||
		!Number.isFinite(position.y) ||
		position.x < 0 ||
		position.y < 0 ||
		position.x > scene.width * scene.mapScale ||
		position.y > scene.height * scene.mapScale
	)
		return null;
	return position;
}

export function planCampaign3DMove({
	scene,
	token,
	point,
	walls,
	wallsReady,
	userId,
	isGM,
	isCoGM,
	characterOwners,
}: {
	scene: VTTScene;
	token: VTTToken;
	point: WallPoint;
	walls: readonly VTTWall[];
	wallsReady: boolean;
	userId: string | undefined;
	isGM: boolean;
	isCoGM: boolean;
	characterOwners: readonly VTTCharacterOwner[];
}): { position: WallPoint; rotation: number } | string {
	if (
		!canViewCampaign3D(scene, isGM) ||
		token.sceneId !== scene.id ||
		token.isLocked ||
		(!isGM && (token.layer === "gm" || token.isHidden)) ||
		!canControlVTTToken(token, userId, isGM || isCoGM, characterOwners)
	)
		return "Você não controla este token.";
	if (!isGM && !wallsReady) return "Aguarde o carregamento das paredes.";
	const position = campaign3DMoveCell(scene, token, point);
	if (!position) return "Escolha um ponto dentro do mapa.";
	if (
		moveBlocked(
			token,
			position,
			movementBlockingWalls(walls.filter((wall) => wall.sceneId === scene.id)),
			isGM,
		)
	)
		return "Parede ou porta fechada bloqueia o movimento.";
	return {
		position,
		rotation: facingFromMove(token, position) ?? token.rotation,
	};
}
