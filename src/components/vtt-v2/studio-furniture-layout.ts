import type { WallPoint } from "@/lib/vtt/walls";
import type { StudioMap } from "./studio-model";

export const STUDIO_FURNITURE = [
	"altar",
	"barrels",
	"chest",
	"pillar",
	"rocks",
	"sarcophagus",
	"weapon-rack",
	"workbench",
] as const;

export type StudioFurnitureKind = (typeof STUDIO_FURNITURE)[number];
export type StudioFurniture = {
	kind: StudioFurnitureKind;
	point: WallPoint;
	size: number;
	angle: number;
};

function hasModel(kind: string): kind is StudioFurnitureKind {
	return (STUDIO_FURNITURE as readonly string[]).includes(kind);
}

export function studioFurnitureItems(map: StudioMap) {
	if (!map.layers.objects) return [];
	return map.props.flatMap((prop) =>
		prop.visible &&
		prop.audience === "everyone" &&
		prop.layer === "objects" &&
		hasModel(prop.asset)
			? [{ ...prop, asset: prop.asset, kind: prop.asset }]
			: [],
	);
}
