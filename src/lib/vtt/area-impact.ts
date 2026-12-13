export const AREA_IMPACT_COLOR = "hsl(267, 92%, 74%)";
export const AREA_IMPACT_MS = 420;

type AreaPoint = { x: number; y: number };
export type AreaFootprint = { origin: AreaPoint; points: AreaPoint[] };

export type AreaImpact = {
	id: string;
	sceneId: string;
	tokenIds: string[];
	footprint?: AreaFootprint;
};

function readPoint(value: unknown): AreaPoint | null {
	if (!value || typeof value !== "object") return null;
	const { x, y } = value as Partial<AreaPoint>;
	return typeof x === "number" &&
		typeof y === "number" &&
		Math.abs(x) <= 1_000_000 &&
		Math.abs(y) <= 1_000_000
		? { x, y }
		: null;
}

export function readAreaFootprint(value: unknown): AreaFootprint | null {
	if (!value || typeof value !== "object") return null;
	const { origin, points } = value as Partial<AreaFootprint>;
	const center = readPoint(origin);
	if (
		!center ||
		!Array.isArray(points) ||
		points.length < 3 ||
		points.length > 64
	)
		return null;
	const polygon: AreaPoint[] = [];
	for (const item of points) {
		const point = readPoint(item);
		if (!point) return null;
		polygon.push(point);
	}
	return { origin: center, points: polygon };
}

export function readAreaImpact(value: unknown): AreaImpact | null {
	if (!value || typeof value !== "object") return null;
	const { id, sceneId, tokenIds, footprint } = value as Partial<AreaImpact>;
	const validId = (key: unknown): key is string =>
		typeof key === "string" && key.length > 0 && key.length <= 80;
	if (
		!validId(id) ||
		!validId(sceneId) ||
		!Array.isArray(tokenIds) ||
		tokenIds.length === 0 ||
		tokenIds.length > 50 ||
		!tokenIds.every(validId)
	)
		return null;
	const area = readAreaFootprint(footprint);
	return {
		id,
		sceneId,
		tokenIds: [...new Set(tokenIds)],
		...(area && { footprint: area }),
	};
}
