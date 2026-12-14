import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import {
	measureAttackDistance,
	parseAttackRange,
	weaponRangeStatus,
} from "./attack-range";
import { campaign3DWalkRange } from "./campaign-3d";
import { hasLineOfSight } from "./line-of-sight";
import { measureTokenMove } from "./move-history";
import { facingFromMove } from "./vision";
import { blocksSight, type WallPoint } from "./walls";

type ApproachInput = Parameters<typeof campaign3DWalkRange>[0] & {
	target: StudioToken;
	/** Candidatos visíveis da mira, sem os objetos de cenário. */
	visibleTokens: readonly StudioToken[];
};

export type ApproachPlan = {
	position: WallPoint;
	path: WallPoint[];
	cost: number;
	rotation: number;
};

/** Uma só busca de movimento para todos os alcances da ficha. */
export function planCampaignApproaches(
	input: ApproachInput,
	attacks: readonly { id: string; range: string }[],
) {
	const plans = new Map<string, ApproachPlan>();
	const { scene, token, rule, remaining, canHighlight } = input;
	if (
		!canHighlight ||
		token.layer === "map" ||
		token.id === input.target.id ||
		(token.targetX !== undefined && token.targetX !== token.x) ||
		(token.targetY !== undefined && token.targetY !== token.y)
	)
		return plans;

	// Um evento pode ter movido ou ocultado o alvo após a seleção.
	const others = input.visibleTokens.filter(
		(other) =>
			other.id !== token.id &&
			(input.isGM || !other.viewerHidden) &&
			canHighlight(other.point),
	);
	const target = others.find(({ id }) => id === input.target.id);
	if (!target) return plans;
	const blockers = input.walls.filter(
		(wall) => wall.sceneId === scene.id && blocksSight(wall),
	);
	const distanceToTarget = (point: WallPoint) =>
		measureAttackDistance(
			{ point, sizeCells: token.sizeCells, elevation: token.elevation },
			target,
			scene,
			rule,
		);
	const current = distanceToTarget(token);
	if (!current) return plans;
	const clear = hasLineOfSight(token, target.point, blockers);
	const pending = attacks
		.flatMap(({ id, range }) => {
			const parsed = parseAttackRange(range);
			if (!parsed || (clear && weaponRangeStatus(range, current) === "normal"))
				return [];
			return [{ id, range, reach: parsed.normalMeters }];
		})
		.sort((a, b) => a.reach - b.reach);
	if (!pending.length) return plans;

	// A busca por alcance verifica a visão atual em cada casa e no meio
	// de cada passo. Evite recalcular o caminho usando áreas da memória.
	const range = campaign3DWalkRange(input);
	if (!range) return plans;
	const occupied = (position: WallPoint) =>
		others.some(({ point, sizeCells = 1 }) => {
			const reach = ((token.sizeCells + sizeCells) / 2 - 0.01) * range.cell;
			return (
				Math.abs(position.x - point.x) < reach &&
				Math.abs(position.y - point.y) < reach
			);
		});

	// Ordene pelo custo registrado no histórico. Em empate, prefira a
	// casa mais próxima do alvo. Pare assim que cada ação tiver um destino.
	const paths = [];
	for (const position of range.centers) {
		const path = range.route(input, position);
		if (!path || path.length < 2) continue;
		const cost = measureTokenMove(token, position, scene, rule, path);
		if (cost > 0 && cost <= remaining + 0.001)
			paths.push({
				position,
				path,
				cost,
				gap: Math.hypot(
					position.x - target.point.x,
					position.y - target.point.y,
				),
			});
	}
	paths.sort((a, b) => a.cost - b.cost || a.gap - b.gap);
	for (const { position, path, cost } of paths) {
		const distance = distanceToTarget(position);
		if (
			!distance ||
			weaponRangeStatus(pending[pending.length - 1].range, distance) !==
				"normal" ||
			occupied(position) ||
			!hasLineOfSight(position, target.point, blockers)
		)
			continue;
		const plan = {
			position,
			path,
			cost,
			rotation:
				facingFromMove(path[path.length - 2], position) ?? token.rotation,
		};
		for (let i = pending.length - 1; i >= 0; i--) {
			const attack = pending[i];
			if (weaponRangeStatus(attack.range, distance) !== "normal") break;
			plans.set(attack.id, plan);
			pending.pop();
		}
		if (!pending.length) break;
	}
	return plans;
}
