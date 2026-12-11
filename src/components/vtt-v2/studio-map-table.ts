import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import { renderStaticMap } from "./map-canvas";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { hasStudioInteriorFootprint, type StudioMap } from "./studio-model";
import type { StudioTableScene } from "./studio-table-model";

export async function prepareStudioMapTable(
	map: StudioMap,
): Promise<StudioTableScene> {
	const furnishings = studioFurnitureItems(map);
	const furnitureIds = new Set(furnishings.map(({ id }) => id));
	const lanterns = exportableLanterns(map);
	const lanternSet = new Set(lanterns);
	const tiles = Object.fromEntries(
		Object.entries(map.tiles).map(([key, tile]) => [
			key,
			tile === "door" ? ("floor" as const) : tile,
		]),
	);
	const source = { ...map, tiles, grid: false };
	const transparentBackground = hasStudioInteriorFootprint(map);
	const [plan, bare] = await Promise.all([
		renderStaticMap(source),
		furnishings.length || lanterns.length || transparentBackground
			? renderStaticMap(
					{
						...source,
						props: map.props.filter(({ id }) => !furnitureIds.has(id)),
						effects: map.effects.filter((effect) => !lanternSet.has(effect)),
					},
					{ transparentBackground },
				)
			: null,
	]);
	const { width, height } = plan;
	const cell = width / map.width;
	const walls = studioMapWalls(map, width, height).map((wall, index) => ({
		...wall,
		id: `studio-wall-${index}`,
		sceneId: map.id,
	}));
	const lights = studioMapLights(lanterns, walls, width, height, cell).map(
		(light, index) => ({
			...light,
			id: `studio-light-${index}`,
			sceneId: map.id,
		}),
	);
	const planImage = plan.toDataURL("image/webp", 0.93);
	return {
		title: map.name,
		image: bare?.toDataURL("image/webp", 0.93) ?? planImage,
		planImage,
		width,
		height,
		top: 0,
		bottom: height,
		cell,
		walls,
		lights,
		ambientLight: lights.length && !map.background ? "dim" : "bright",
		furniture: projectStudioFurniture(furnishings, width, height),
		tokens: [
			{
				id: "scout",
				name: "Batedora",
				point: { x: map.token.x * width, y: map.token.y * height },
			},
		],
	};
}
