import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import { renderStaticMap } from "./map-canvas";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { studioMapWater } from "./studio-map-water";
import {
	hasStudioInteriorFootprint,
	hasStudioRockWalls,
	type StudioMap,
	studioMapFloorTiles,
} from "./studio-model";
import type {
	StudioSurfaceEffect,
	StudioTableScene,
} from "./studio-table-model";

export async function prepareStudioMapTable(
	map: StudioMap,
): Promise<StudioTableScene> {
	const furnishings = studioFurnitureItems(map);
	const furnitureIds = new Set(furnishings.map(({ id }) => id));
	const lanterns = exportableLanterns(map);
	const lanternSet = new Set(lanterns);
	const surfaces = map.effects.filter(
		(effect): effect is typeof effect & StudioSurfaceEffect =>
			effect.visible &&
			effect.audience === "everyone" &&
			map.layers[effect.layer] &&
			effect.points.length >= 3 &&
			(effect.kind === "lava" || effect.kind === "mist"),
	);
	const surfaceSet = new Set(surfaces);
	const source = { ...map, grid: false };
	const tiles = studioMapFloorTiles(map.tiles);
	const hasWindows = Object.values(map.tiles).includes("window");
	const transparentBackground = hasStudioInteriorFootprint(map);
	const [plan, bare] = await Promise.all([
		renderStaticMap({
			...source,
			tiles: hasWindows ? studioMapFloorTiles(map.tiles, true) : tiles,
		}),
		furnishings.length ||
		lanterns.length ||
		surfaces.length ||
		transparentBackground ||
		hasWindows
			? renderStaticMap(
					{
						...source,
						tiles,
						props: map.props.filter(({ id }) => !furnitureIds.has(id)),
						effects: map.effects.filter(
							(effect) => !lanternSet.has(effect) && !surfaceSet.has(effect),
						),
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
		rockWalls: hasStudioRockWalls(map),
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
		water: studioMapWater(map),
		surfaceEffects: surfaces.map(({ id, points, kind, intensity, speed }) => ({
			id,
			points,
			kind,
			intensity,
			speed,
		})),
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
