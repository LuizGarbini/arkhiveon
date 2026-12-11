import {
	hasStudioFurnitureModel,
	MAX_STUDIO_FURNITURE,
} from "@/lib/vtt/studio-furniture";
import type { StudioMap } from "./studio-model";

export function studioFurnitureItems(map: StudioMap) {
	if (!map.layers.objects) return [];
	return map.props
		.flatMap((prop) =>
			prop.visible &&
			prop.audience === "everyone" &&
			prop.layer === "objects" &&
			hasStudioFurnitureModel(prop.asset) &&
			Number.isFinite(prop.angle) &&
			prop.size > 0 &&
			prop.size / map.width <= 2 &&
			prop.point.x >= 0 &&
			prop.point.x <= 1 &&
			prop.point.y >= 0 &&
			prop.point.y <= 1
				? [
						{
							id: prop.id,
							kind: prop.asset,
							point: prop.point,
							size: prop.size / map.width,
							angle: prop.angle % 360,
						},
					]
				: [],
		)
		.slice(0, MAX_STUDIO_FURNITURE);
}
