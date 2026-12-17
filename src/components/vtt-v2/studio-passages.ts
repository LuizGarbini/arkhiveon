import type { Point } from "./scene-preview";
import type { MapDoor, MapProp, StudioMap } from "./studio-model";

function rotate({ x, y }: Point, degrees: number): Point {
	const radians = (degrees * Math.PI) / 180;
	const sin = Math.sin(radians);
	const cos = Math.cos(radians);
	return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export function attachStudioPassage(
	map: Pick<StudioMap, "width" | "height">,
	door: MapDoor,
	prop: MapProp,
): MapDoor {
	const offset = rotate(
		{
			x: ((door.point.x - prop.point.x) * map.width) / prop.size,
			y: ((door.point.y - prop.point.y) * map.height) / prop.size,
		},
		-prop.angle,
	);
	return { ...door, anchor: { propId: prop.id, offset } };
}

export function positionStudioPassage(
	map: StudioMap,
	id: string,
	point: Point,
): StudioMap {
	return {
		...map,
		doors: map.doors?.map((door) =>
			door.id === id ? { ...door, point, anchor: null } : door,
		),
	};
}

export function studioPassagesWithProp(
	map: StudioMap,
	before: MapProp,
	after: MapProp | null,
): StudioMap["doors"] {
	return map.doors?.map((door) => {
		const legacyStair =
			door.anchor === undefined &&
			before.id === "crypt-level-stair" &&
			before.asset === "stone-stair" &&
			(door.id === `${map.id}-descent` || door.id === `${map.id}-ascent`);
		const anchor = legacyStair
			? attachStudioPassage(map, door, before).anchor
			: door.anchor;
		if (anchor?.propId !== before.id) return door;
		if (!after) return { ...door, anchor: null };
		const offset = rotate(anchor.offset, after.angle);
		return {
			...door,
			anchor,
			point: {
				x: Math.min(
					1,
					Math.max(0, after.point.x + (offset.x * after.size) / map.width),
				),
				y: Math.min(
					1,
					Math.max(0, after.point.y + (offset.y * after.size) / map.height),
				),
			},
		};
	});
}
