export const AREA_IMPACT_COLOR = "hsl(267, 92%, 74%)";
export const AREA_IMPACT_MS = 420;

export type AreaImpact = {
	id: string;
	sceneId: string;
	tokenIds: string[];
};

export function readAreaImpact(value: unknown): AreaImpact | null {
	if (!value || typeof value !== "object") return null;
	const { id, sceneId, tokenIds } = value as Partial<AreaImpact>;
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
	return { id, sceneId, tokenIds: [...new Set(tokenIds)] };
}
