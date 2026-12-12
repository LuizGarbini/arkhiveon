import type {
	StudioTableScene,
	StudioToken,
} from "@/components/vtt-v2/studio-table-model";
import { convertDistance, METERS_PER_SQUARE } from "@/core/rules/units";
import { readLinkedSheetHp, resolveTokenHp } from "./character-hp";
import { MAX_TOKEN_ROUTE_POINTS } from "./drag-broadcast";
import { snapToGrid } from "./grid-math";
import {
	isLightSource,
	type VTTLightSource,
	type VTTLightZone,
} from "./light-zones";
import { canControlVTTToken, type VTTCharacterOwner } from "./permissions";
import { rulerPathPoints } from "./ruler-path";
import { findSquareWalk } from "./square-walk";
import { STUDIO_ENVIRONMENT_GRID } from "./studio-environment";
import { projectStudioFurniture } from "./studio-furniture";
import { shownTokenAvatarUrl } from "./token-avatar";
import { visibleTokenIds } from "./token-motion";
import { moveBlocked } from "./token-step";
import type { VTTRulerMeasurement, VTTScene, VTTToken } from "./types";
import { facingFromMove } from "./vision";
import { movementBlockingWalls, type VTTWall, type WallPoint } from "./walls";

export function canViewCampaign3D(scene: VTTScene, isGM: boolean) {
	return !!scene.mapImageUrl && (isGM || scene.isActive);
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
	const authored = environment === "cavern" ? undefined : environment;
	const grid = authored ? STUDIO_ENVIRONMENT_GRID[authored] : undefined;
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
		theme: fittedGrid ? (authored ?? undefined) : undefined,
		rockWalls: environment === "cavern",
		image: scene.mapImageUrl,
		width,
		height,
		top: 0,
		bottom: height,
		cell: fittedGrid ? width / fittedGrid.columns : scene.gridSize,
		elevationPxPerMeter: scene.gridSize / meters,
		walls: walls.filter((wall) => wall.sceneId === scene.id),
		water: scene.studioWater,
		surfaceEffects: scene.studioSurfaceEffects,
		furniture: scene.studioFurniture?.length
			? projectStudioFurniture(scene.studioFurniture, width, height)
			: undefined,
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
	vision?: Parameters<typeof visibleTokenIds>[3],
	covered?: (point: WallPoint) => boolean,
): StudioToken[] {
	if (!canViewCampaign3D(scene, isGM)) return [];
	const visible = tokens.filter((token) => token.sceneId === scene.id);
	const ids = new Set(visibleTokenIds(visible, isGM, scene, vision).split("|"));
	return visible
		.filter(
			(token) =>
				ids.has(token.id) &&
				(!covered ||
					!covered(token) ||
					token.characterId ||
					token.controlledBy.length > 0),
		)
		.map((token) => {
			const linked = token.hasIndependentSheet
				? undefined
				: readLinkedSheetHp(linkedSheetHp, token.characterId);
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
							temporary: Math.max(0, linked?.tempHealth ?? token.tempHp ?? 0),
							...(hp.fromSheet ? { fromSheet: true as const } : {}),
						}
					: undefined;
			return {
				id: token.id,
				name: token.name,
				travelPath: token.travelPath,
				point: { x: token.targetX ?? token.x, y: token.targetY ?? token.y },
				portrait: token.figure
					? undefined
					: (shownTokenAvatarUrl(token, avatars) ?? undefined),
				figure: token.figure ?? undefined,
				sizeCells: token.sizeCells,
				viewerHidden: token.isHidden || token.layer === "gm",
				vitals,
				conditions: token.conditions,
				elevation: token.elevation,
				facing: token.rotation,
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

type Campaign3DMoveContext = {
	scene: VTTScene;
	token: VTTToken;
	walls: readonly VTTWall[];
	wallsReady: boolean;
	userId: string | undefined;
	isGM: boolean;
	isCoGM: boolean;
	characterOwners: readonly VTTCharacterOwner[];
};

function campaign3DMoveIssue({
	scene,
	token,
	wallsReady,
	userId,
	isGM,
	isCoGM,
	characterOwners,
}: Campaign3DMoveContext): string | null {
	if (
		!canViewCampaign3D(scene, isGM) ||
		token.sceneId !== scene.id ||
		token.isLocked ||
		(!isGM && (token.layer === "gm" || token.isHidden)) ||
		!canControlVTTToken(token, userId, isGM || isCoGM, characterOwners)
	)
		return "Você não controla este token.";
	if (!isGM && !wallsReady) return "Aguarde o carregamento das paredes.";
	return null;
}

function campaign3DBlockers(scene: VTTScene, walls: readonly VTTWall[]) {
	return movementBlockingWalls(
		walls.filter((wall) => wall.sceneId === scene.id),
	);
}

export type Campaign3DMovePlan = {
	position: WallPoint;
	rotation: number;
	path?: WallPoint[];
};

export function planCampaign3DMove(
	input: Campaign3DMoveContext & { point: WallPoint },
): Campaign3DMovePlan | string {
	const { scene, token, point, walls, isGM } = input;
	const issue = campaign3DMoveIssue(input);
	if (issue) return issue;
	const position = campaign3DMoveCell(scene, token, point);
	if (!position) return "Escolha um ponto dentro do mapa.";
	if (moveBlocked(token, position, campaign3DBlockers(scene, walls), isGM))
		return "Parede ou porta fechada bloqueia o movimento.";
	return {
		position,
		rotation: facingFromMove(token, position) ?? token.rotation,
	};
}

export function planCampaign3DWalk(
	input: Campaign3DMoveContext & {
		point: WallPoint;
		canSee: (point: WallPoint) => boolean;
	},
): Campaign3DMovePlan | string {
	const issue = campaign3DMoveIssue(input);
	if (issue) return issue;
	const { scene, token, point, canSee } = input;
	if (!input.wallsReady) return "Aguarde o carregamento das paredes.";
	const position = campaign3DMoveCell(scene, token, point);
	if (!position) return "Escolha um ponto dentro do mapa.";
	if (token.x === position.x && token.y === position.y)
		return { position, rotation: token.rotation };
	if (!canSee(position)) return "Marque um destino em uma área revelada.";
	const path = findSquareWalk({
		from: { x: token.x, y: token.y },
		to: position,
		cell: scene.gridSize,
		sizeCells: token.sizeCells,
		width: scene.width * scene.mapScale,
		height: scene.height * scene.mapScale,
		walls: campaign3DBlockers(scene, input.walls),
		canSee,
	});
	if (!path || path.length < 2)
		return "Sem rota livre até esse ponto. Tente um destino mais próximo ou abra a passagem.";
	return {
		path: path.length > 2 ? path : undefined,
		position,
		rotation: facingFromMove(path[path.length - 2], position) ?? token.rotation,
	};
}

export function planCampaign3DGroupMove(
	input: Omit<Campaign3DMoveContext, "token"> & {
		tokens: readonly VTTToken[];
		point: WallPoint;
	},
) {
	const [lead] = input.tokens;
	if (!lead) return "Selecione os tokens para mover.";
	const first = planCampaign3DMove({ ...input, token: lead });
	if (typeof first === "string") return first;
	const dx = first.position.x - lead.x;
	const dy = first.position.y - lead.y;
	const moves = [{ token: lead, ...first }];
	for (const token of input.tokens.slice(1)) {
		const plan = planCampaign3DMove({
			...input,
			token,
			point: { x: token.x + dx, y: token.y + dy },
		});
		if (typeof plan === "string") return `${token.name} · ${plan}`;
		moves.push({ token, ...plan });
	}
	return moves;
}

export function campaign3DRulerStartsAt(
	scene: VTTScene,
	token: VTTToken,
	ruler: VTTRulerMeasurement | null,
): boolean {
	if (
		!ruler?.pinned ||
		(token.targetX !== undefined && token.targetX !== token.x) ||
		(token.targetY !== undefined && token.targetY !== token.y)
	)
		return false;
	if (scene.gridType === "none") {
		return (
			Math.hypot(token.x - ruler.startX, token.y - ruler.startY) <=
			Math.max(2, (scene.gridSize * Math.max(1, token.sizeCells)) / 2)
		);
	}
	const origin = snapToGrid(token, scene.gridType, scene.gridSize, 1, {
		x: scene.gridOffsetX,
		y: scene.gridOffsetY,
	});
	return origin.x === ruler.startX && origin.y === ruler.startY;
}

export function planCampaign3DRulerMove(
	input: Campaign3DMoveContext & { ruler: VTTRulerMeasurement },
): { path: WallPoint[]; position: WallPoint; rotation: number } | string {
	const { scene, token, ruler, walls, isGM } = input;
	const issue = campaign3DMoveIssue(input);
	if (issue) return issue;
	if (!campaign3DRulerStartsAt(scene, token, ruler))
		return "A miniatura precisa estar na origem da régua.";
	const points = rulerPathPoints(ruler);
	if (points.length > MAX_TOKEN_ROUTE_POINTS)
		return "Divida o caminho em rotas com até 64 pontos.";

	const start = { x: token.x, y: token.y };
	const path = [start];
	const blockers = campaign3DBlockers(scene, walls);
	let last = start;
	const shiftX = scene.gridType === "none" ? 0 : start.x - ruler.startX;
	const shiftY = scene.gridType === "none" ? 0 : start.y - ruler.startY;
	for (const [index, point] of points.slice(1).entries()) {
		const next = campaign3DMoveCell(scene, token, {
			x: point.x + shiftX,
			y: point.y + shiftY,
		});
		if (!next) return "O caminho precisa ficar dentro do mapa.";
		if (next.x === last.x && next.y === last.y) continue;
		if (moveBlocked(last, next, blockers, isGM))
			return `Parede ou porta fechada bloqueia o trecho ${index + 1}.`;
		path.push(next);
		last = next;
	}
	if (last.x === start.x && last.y === start.y)
		return "Marque um destino diferente da origem.";
	return {
		path,
		position: last,
		rotation: facingFromMove(path[path.length - 2], last) ?? token.rotation,
	};
}
