import { projectStudioFurniture } from "@/lib/vtt/studio-furniture";
import { renderStaticMap } from "./map-canvas";
import {
	exportableLanterns,
	studioMapAmbientLight,
	studioMapLights,
	studioMapWalls,
} from "./studio-campaign-geometry";
import { studioCryptFloor } from "./studio-crypt-floor-layout";
import { studioFloorInlays } from "./studio-floor-inlays";
import { studioFurnitureItems } from "./studio-furniture-layout";
import {
	studioGeneratedEnemies,
	studioMapCast,
	studioMapDiscoveries,
} from "./studio-generated-play";
import { studioMapWater } from "./studio-map-water";
import {
	hasStudioInteriorFootprint,
	hasStudioRockWalls,
	type StudioMap,
	studioMapFloorTiles,
} from "./studio-model";
import { studioSurfaceEffectLayout } from "./studio-surface-effect-layout";
import type { StudioTableScene } from "./studio-table-model";

export async function prepareStudioMapTable(
	map: StudioMap,
	{
		includePlan = true,
		signal,
	}: { includePlan?: boolean; signal?: AbortSignal } = {},
): Promise<StudioTableScene> {
	signal?.throwIfAborted();
	const furnishings = studioFurnitureItems(map);
	const furnitureIds = new Set(furnishings.map(({ id }) => id));
	const retainedArt = map.props.filter(({ id }) => !furnitureIds.has(id));
	const lanterns = exportableLanterns(map);
	const lanternSet = new Set(lanterns);
	const surfaces = studioSurfaceEffectLayout(map);
	const source = { ...map, grid: false };
	// Dimensione os desenhos antes de substituir portas e janelas por piso.
	const paint =
		map.finish?.style === "crypt" ? { inlays: studioFloorInlays(map) } : {};
	const tiles = studioMapFloorTiles(map.tiles);
	const hasWindows = Object.values(map.tiles).includes("window");
	const transparentBackground = hasStudioInteriorFootprint(map);
	const plan = includePlan
		? renderStaticMap(
				{
					...source,
					tiles: hasWindows ? studioMapFloorTiles(map.tiles, true) : tiles,
				},
				{ signal, ...paint },
			)
		: null;
	const bare =
		!plan ||
		furnishings.length ||
		lanterns.length ||
		surfaces.ids.size ||
		transparentBackground ||
		hasWindows
			? renderStaticMap(
					{
						...source,
						tiles,
						props: retainedArt,
						effects: map.effects.filter(
							(effect) =>
								!lanternSet.has(effect) && !surfaces.ids.has(effect.id),
						),
					},
					{ transparentBackground, ...paint, signal },
				)
			: plan;
	const [floorCanvas, planCanvas] = await Promise.all([bare, plan]);
	signal?.throwIfAborted();
	const { width, height } = floorCanvas;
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
	const lightSwitches = lanterns.flatMap(({ name, playerToggle }, index) =>
		playerToggle ? [{ id: lights[index].id, label: name }] : [],
	);
	const image = floorCanvas.toDataURL("image/webp", 0.93);
	const planImage =
		planCanvas === floorCanvas
			? image
			: planCanvas?.toDataURL("image/webp", 0.93);
	const preparedEnemies = studioGeneratedEnemies(map).map(
		({ id, name, point, figure, hp, combat }) => ({
			id,
			name,
			figure,
			hp,
			armorClass: combat.armorClass,
			point: { x: point.x * width, y: point.y * height },
		}),
	);
	return {
		title: map.name,
		studioMapId: map.id,
		preparedEnemies,
		discoveries: studioMapDiscoveries(map).map(
			({ id, fields: clue, point, spoken }) => ({
				id,
				at: [point.x * map.width, (point.y * height) / cell],
				label: clue.label,
				hint: clue.hint ?? "",
				skill: clue.skill,
				difficulty: clue.difficulty,
				reach: clue.radius_cells,
				reward:
					clue.kind === "treasure" && clue.reward_name
						? { name: clue.reward_name, quantity: clue.reward_quantity ?? 1 }
						: undefined,
				trapConsequence:
					clue.kind === "trap"
						? (clue.trap_consequence ?? undefined)
						: undefined,
				spoken,
				title: clue.title,
				body: clue.body,
				modifier: 3,
				trapDamage:
					clue.kind === "trap" ? (clue.trap_damage ?? undefined) : undefined,
			}),
		),
		passages: map.doors?.map(({ id, label, point }) => ({
			id,
			label,
			point: { x: point.x * width, y: point.y * height },
		})),
		rockWalls: hasStudioRockWalls(map),
		cryptFloor: studioCryptFloor(map, retainedArt, paint.inlays),
		image,
		planImage,
		width,
		height,
		top: 0,
		bottom: height,
		cell,
		walls,
		lights,
		lightSwitches,
		ambientLight: studioMapAmbientLight(
			map,
			lanterns.filter(({ lightLevel }) => lightLevel !== "dark").length,
		),
		ambiencePreset: map.ambiencePreset,
		water: studioMapWater(map),
		surfaceEffects: surfaces.effects,
		furniture: projectStudioFurniture(furnishings, width, height),
		tokens: [
			{
				id: "scout",
				name: "Batedora",
				figure: "scout",
				point: { x: map.token.x * width, y: map.token.y * height },
			},
			...studioMapCast(map, "npc").map(({ id, name, figure, point }) => ({
				id,
				name,
				figure,
				point: { x: point.x * width, y: point.y * height },
			})),
		],
	};
}
