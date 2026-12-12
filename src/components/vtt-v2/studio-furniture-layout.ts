import {
	hasStudioFurnitureModel,
	MAX_STUDIO_FURNITURE,
	type StudioFurniture,
} from "@/lib/vtt/studio-furniture";
import type { StudioMap } from "./studio-model";

export function studioFurnitureItems(
	map: StudioMap,
): (StudioFurniture & { id: string })[] {
	const objects = (map.layers.objects ? map.props : []).flatMap((prop) =>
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
	);
	const roofs = map.layers.overhead ? (map.roofs ?? []) : [];
	return [
		...(map.layers.ground ? (map.bridges ?? []) : []).map(
			({ point, width, depth, angle }, index) => ({
				id: ["studio-bridge", index].join("-"),
				kind: "stone-bridge" as const,
				point,
				size: width / map.width,
				aspect: depth / width,
				angle,
			}),
		),
		...roofs.map(({ point, width, depth, angle }, index) => ({
			id: ["studio-roof", index].join("-"),
			kind: "slate-roof" as const,
			point,
			size: width / map.width,
			aspect: depth / width,
			angle,
		})),
		...objects,
	].slice(0, MAX_STUDIO_FURNITURE);
}
