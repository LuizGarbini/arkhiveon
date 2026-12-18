import type { WallPoint } from "./walls";

const studioEffectKinds = ["lava", "mist", "rain", "snow", "embers"] as const;
export type StudioEffectKind = (typeof studioEffectKinds)[number];
export type StudioWeatherKind = Exclude<StudioEffectKind, "lava" | "mist">;

function isEffectKind(value: unknown): value is StudioEffectKind {
	return (
		typeof value === "string" &&
		(studioEffectKinds as readonly string[]).includes(value)
	);
}

export type StudioSurfaceEffect = {
	id: string;
	kind: StudioEffectKind;
	points: WallPoint[];
	intensity: number;
	speed: number;
};

const maxEffects = 64;
const maxPoints = 128;

function unit(value: unknown): value is number {
	return typeof value === "number" && value >= 0 && value <= 1;
}

function percentage(value: unknown): value is number {
	return typeof value === "number" && value >= 0 && value <= 100;
}

function isPoint(value: unknown): value is WallPoint {
	if (!value || typeof value !== "object") return false;
	const { x, y } = value as Partial<WallPoint>;
	return unit(x) && unit(y);
}

export function readStudioSurfaceEffects(value: unknown) {
	if (!Array.isArray(value)) return undefined;
	const effects: StudioSurfaceEffect[] = [];
	for (const entry of value) {
		if (effects.length === maxEffects) break;
		if (!entry || typeof entry !== "object") continue;
		const { id, kind, points, intensity, speed } = entry;
		if (
			typeof id !== "string" ||
			!id.length ||
			id.length > 80 ||
			!isEffectKind(kind) ||
			!Array.isArray(points) ||
			points.length < 3 ||
			points.length > maxPoints ||
			!points.every(isPoint) ||
			!percentage(intensity) ||
			!percentage(speed)
		)
			continue;
		effects.push({
			id,
			kind,
			points: points.map(({ x, y }) => ({ x, y })),
			intensity,
			speed,
		});
	}
	return effects.length ? effects : undefined;
}

function clipAtY(points: readonly WallPoint[], y: number, direction: 1 | -1) {
	const clipped: WallPoint[] = [];
	for (const [index, point] of points.entries()) {
		const prev = points[(index + points.length - 1) % points.length];
		const inside = (point.y - y) * direction >= 0;
		const previousInside = (prev.y - y) * direction >= 0;
		if (inside !== previousInside)
			clipped.push({
				x: prev.x + ((y - prev.y) / (point.y - prev.y)) * (point.x - prev.x),
				y,
			});
		if (inside) clipped.push(point);
	}
	return clipped;
}

export function cropStudioSurfaceEffects(
	effects: readonly StudioSurfaceEffect[] | undefined,
	top: number,
	bottom: number,
	height: number,
) {
	if (!effects?.length || top >= bottom || height <= 0) return undefined;
	if (top === 0 && bottom === height) return readStudioSurfaceEffects(effects);
	const first = top / height;
	const last = bottom / height;
	return readStudioSurfaceEffects(
		effects.map((effect) => ({
			...effect,
			points: clipAtY(clipAtY(effect.points, first, 1), last, -1).map(
				({ x, y }) => ({
					x,
					y: (y - first) / (last - first),
				}),
			),
		})),
	);
}
