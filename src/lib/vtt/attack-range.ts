import { convertDistance, METERS_PER_SQUARE } from "@/core/rules/units";
import { measureRulerPath } from "./ruler-path";
import type { VTTDiagonalRule, VTTGridScaleUnit, VTTScene } from "./types";
import type { WallPoint } from "./walls";

type Combatant = {
	point: WallPoint;
	sizeCells?: number;
	elevation?: number;
};

export type AttackDistance = {
	distance: number;
	unit: VTTGridScaleUnit;
	elevated: boolean;
};

export function measureAttackDistance(
	from: Combatant,
	to: Combatant,
	scene: Pick<
		VTTScene,
		"gridSize" | "gridScaleDistance" | "gridScaleUnit" | "gridType"
	>,
	diagonalRule: VTTDiagonalRule,
): AttackDistance | undefined {
	const { gridSize, gridType, gridScaleDistance, gridScaleUnit } = scene;
	if (!(gridSize > 0 && gridScaleDistance > 0)) return undefined;
	const sizeOffset =
		gridType === "square"
			? ((Math.max(1, from.sizeCells ?? 1) +
					Math.max(1, to.sizeCells ?? 1) -
					2) *
					gridSize) /
				2
			: 0;
	const nearest = {
		x: Math.max(0, Math.abs(to.point.x - from.point.x) - sizeOffset),
		y: Math.max(0, Math.abs(to.point.y - from.point.y) - sizeOffset),
	};
	const planar = measureRulerPath(
		[{ x: 0, y: 0 }, nearest],
		gridSize,
		gridScaleDistance,
		gridType === "square" ? diagonalRule : "euclidean",
	).distance;
	const height = Math.abs((from.elevation ?? 0) - (to.elevation ?? 0));
	const vertical = convertDistance(height, "m", gridScaleUnit) ?? 0;
	return {
		distance: Math.round(Math.hypot(planar, vertical) * 10) / 10,
		unit: gridScaleUnit,
		elevated: vertical > 0,
	};
}

const rangePart =
	/^(\d+(?:[.,]\d+)?)\s*(m|metros?|ft\.?|p[eé]s?|sq|casas?|quadrados?)?$/i;

function rangeInMeters(value: string, unit: string | undefined) {
	const amount = Number(value.replace(",", "."));
	if (!Number.isFinite(amount) || amount <= 0 || !unit) return null;
	if (/^(sq|casa|quadrado)/i.test(unit)) return amount * METERS_PER_SQUARE;
	return convertDistance(amount, /^(ft|p)/i.test(unit) ? "ft" : "m", "m");
}

export function parseAttackRange(label: string) {
	const [first, second, ...extra] = label.split("/");
	if (extra.length) return null;
	const normal = rangePart.exec(first.trim());
	const long = second === undefined ? undefined : rangePart.exec(second.trim());
	if (!normal || long === null) return null;
	const normalMeters = rangeInMeters(normal[1], normal[2] ?? long?.[2]);
	const longMeters = long
		? rangeInMeters(long[1], long[2] ?? normal[2])
		: normalMeters;
	if (normalMeters === null || longMeters === null || longMeters < normalMeters)
		return null;
	return { normalMeters, longMeters };
}

export function weaponRangeStatus(label: string, target: AttackDistance) {
	const range = parseAttackRange(label);
	if (!range) return null;
	const distance =
		target.unit === "sq"
			? target.distance * METERS_PER_SQUARE
			: convertDistance(target.distance, target.unit, "m");
	if (distance === null) return null;
	if (distance - range.longMeters > 1e-6) return "outside";
	if (distance - range.normalMeters > 1e-6) return "long";
	return "normal";
}
