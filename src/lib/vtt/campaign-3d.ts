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
import { findSquareWalk, findSquareWalkRange } from "./square-walk";
import { studioEnvironmentLayout } from "./studio-environment";
import { projectStudioFurniture } from "./studio-furniture";
import { studioFurnitureObstacles } from "./studio-furniture-obstacles";
import { shownTokenAvatarUrl } from "./token-avatar";
import { visibleTokenIds } from "./token-motion";
import { moveBlocked } from "./token-step";
import type {
	VTTDiagonalRule,
	VTTRulerMeasurement,
	VTTScene,
	VTTToken,
} from "./types";
import { facingFromMove } from "./vision";
import { movementBlockingWalls, type VTTWall, type WallPoint } from "./walls";

export function canViewCampaign3D(scene: VTTScene, isGM: boolean) {
	return !!scene.mapImageUrl && (isGM || scene.isActive);
}

function elevationScale(scene: VTTScene) {
	const scaleDistanceMeters =
		scene.gridScaleUnit === "sq"
			? scene.gridScaleDistance * METERS_PER_SQUARE
			: convertDistance(scene.gridScaleDistance, scene.gridScaleUnit, "m");
	const meters =
		scaleDistanceMeters && scaleDistanceMeters > 0
			? scaleDistanceMeters
			: METERS_PER_SQUARE;
	return scene.gridSize / meters;
}

export function campaign3DBoard(
	scene: VTTScene,
	walls: readonly VTTWall[],
	isGM: boolean,
): StudioTableScene | null {
	if (!canViewCampaign3D(scene, isGM) || !scene.mapImageUrl) return null;
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	const layout = studioEnvironmentLayout(scene);

	return {
		title: scene.name,
		theme: layout?.theme,
		rockWalls: scene.studioEnvironment === "cavern",
		cryptFloor: scene.studioCryptFloor,
		image: scene.mapImageUrl,
		width,
		height,
		top: 0,
		bottom: height,
		cell: layout ? width / layout.columns : scene.gridSize,
		elevationPxPerMeter: elevationScale(scene),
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

type WalkContext = Campaign3DMoveContext & {
	canSee: (point: WallPoint) => boolean;
};

function walkBoard(input: WalkContext) {
	const { scene, token, canSee } = input;
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	const obstacles = studioFurnitureObstacles(
		projectStudioFurniture(scene.studioFurniture ?? [], width, height),
		token.elevation * elevationScale(scene),
	);
	return {
		from: { x: token.x, y: token.y },
		cell: scene.gridSize,
		sizeCells: token.sizeCells,
		width,
		height,
		walls: campaign3DBlockers(scene, input.walls),
		obstacles,
		canSee,
	};
}

export function campaign3DWalkRange(
	input: WalkContext & {
		remaining: number;
		rule: VTTDiagonalRule;
		canHighlight?: (point: WallPoint) => boolean;
	},
) {
	const { scene, token, remaining, rule } = input;
	const scale = scene.gridScaleDistance;
	if (
		scene.gridType !== "square" ||
		!input.wallsReady ||
		campaign3DMoveIssue(input) ||
		!Number.isFinite(remaining) ||
		remaining <= 0 ||
		!Number.isFinite(scale) ||
		scale <= 0
	)
		return null;
	const origin = campaign3DMoveCell(scene, token, token);
	if (!origin) return null;
	const range = findSquareWalkRange({
		...walkBoard(input),
		canSee: input.canHighlight ?? input.canSee,
		origin,
		rule,
		withinBudget: (cells) =>
			Number((cells * scale).toFixed(1)) <= remaining + 0.001,
	});
	if (!range) return null;
	return {
		centers: range.centers,
		cell: range.cell,
		// Eventos Realtime podem trocar uma porta ou mover a miniatura
		// entre a prévia e a confirmação. Só reutilize o mesmo tabuleiro.
		route(context: WalkContext, to: WallPoint) {
			if (
				context.scene !== scene ||
				context.token !== token ||
				context.walls !== input.walls ||
				context.canSee !== input.canSee
			)
				return undefined;
			return range.pathTo(to);
		},
	};
}

export function planCampaign3DWalk(
	input: WalkContext & {
		point: WallPoint;
		range?: ReturnType<typeof campaign3DWalkRange>;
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
	const path =
		input.range?.route(input, position) ??
		findSquareWalk({ ...walkBoard(input), to: position });
	if (!path || path.length < 2)
		return "Sem rota livre até esse ponto. Escolha um espaço desocupado ou abra a passagem.";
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
