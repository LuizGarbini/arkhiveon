import type { VTTLightSource } from "@/lib/vtt/light-zones";
import {
	rememberStudioDraft,
	type StudioDraft,
	saveStudioDraft,
} from "@/lib/vtt/studio-draft";
import { readStudioFurniture } from "@/lib/vtt/studio-furniture";
import { cropStudioSurfaceEffects } from "@/lib/vtt/studio-surface-effects";
import { cropStudioWater } from "@/lib/vtt/studio-water";
import { renderStaticMap } from "./map-canvas";
import {
	exportableLanterns,
	studioMapLights,
	studioMapWalls,
	studioSceneGrid,
} from "./studio-campaign-geometry";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { studioMapWater } from "./studio-map-water";
import {
	hasStudioInteriorFootprint,
	hasStudioRockWalls,
	type StudioMap,
	studioMapFloorTiles,
} from "./studio-model";
import { studioSurfaceEffectLayout } from "./studio-surface-effect-layout";
import type { StudioTableScene } from "./studio-table-model";

type DraftContent = Pick<
	StudioDraft,
	"name" | "grid" | "environment" | "furniture" | "water" | "surfaceEffects"
> & {
	canvas: HTMLCanvasElement;
	walls: Omit<StudioDraft["walls"][number], "id" | "sceneId">[];
	lights?: Omit<VTTLightSource, "id" | "sceneId">[];
};

async function sendDraft(
	campaignId: string,
	{
		name,
		canvas,
		grid,
		walls,
		lights,
		environment,
		furniture,
		water,
		surfaceEffects,
	}: DraftContent,
) {
	const blob = await new Promise<Blob>((resolve, reject) => {
		canvas.toBlob(
			(value) => {
				if (value) resolve(value);
				else reject(new Error("Não foi possível preparar a imagem da cena."));
			},
			"image/webp",
			0.92,
		);
	});
	const id = crypto.randomUUID();
	await saveStudioDraft({
		id,
		campaignId,
		name,
		grid,
		environment,
		furniture,
		water,
		surfaceEffects,
		width: canvas.width,
		height: canvas.height,
		file: new File([blob], `${name}.webp`, { type: blob.type }),
		lights: lights?.map((light) => ({
			...light,
			id: crypto.randomUUID(),
			sceneId: id,
		})),
		walls: walls.map((wall) => ({
			...wall,
			id: crypto.randomUUID(),
			sceneId: id,
		})),
	});
	rememberStudioDraft(campaignId, id);
	window.location.assign(
		`/campaigns/${encodeURIComponent(campaignId)}/vtt?studio=${encodeURIComponent(id)}`,
	);
}

export async function sendStudioMap(campaignId: string, map: StudioMap) {
	const name = map.name.trim() || "Mapa do Studio";

	const lanterns = exportableLanterns(map);
	const imported = new Set(lanterns);
	const surfaces = studioSurfaceEffectLayout(map);
	const objects = studioFurnitureItems(map);
	const furnitureIds = new Set(objects.map(({ id }) => id));
	const canvas = await renderStaticMap(
		{
			...map,
			tiles: studioMapFloorTiles(map.tiles),
			grid: false,
			props: map.props.filter(({ id }) => !furnitureIds.has(id)),
			effects: map.effects.filter(
				(effect) => !imported.has(effect) && !surfaces.ids.has(effect.id),
			),
		},
		{ transparentBackground: hasStudioInteriorFootprint(map) },
	);
	const { width, height } = canvas;
	const grid = studioSceneGrid(width, height, map.width, map.height);
	const walls = studioMapWalls(map, width, height);
	await sendDraft(campaignId, {
		name,
		environment: hasStudioRockWalls(map) ? "cavern" : undefined,
		canvas,
		grid,
		walls,
		furniture: readStudioFurniture(objects),
		water: studioMapWater(map),
		surfaceEffects: surfaces.effects,
		lights: studioMapLights(lanterns, walls, width, height, grid.size),
	});
}

export async function sendStudioTable(
	campaignId: string,
	scene: StudioTableScene,
) {
	const image = new Image();
	image.src = scene.image;
	await image.decode();
	const sourceTop = (scene.top * image.naturalHeight) / scene.height;
	const sourceHeight =
		((scene.bottom - scene.top) * image.naturalHeight) / scene.height;
	const scale = Math.min(1, 4096 / Math.max(image.naturalWidth, sourceHeight));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
	canvas.height = Math.max(1, Math.round(sourceHeight * scale));
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Não foi possível preparar a imagem da cena.");
	ctx.drawImage(
		image,
		0,
		sourceTop,
		image.naturalWidth,
		sourceHeight,
		0,
		0,
		canvas.width,
		canvas.height,
	);
	const sx = canvas.width / scene.width;
	const sy = canvas.height / (scene.bottom - scene.top);
	await sendDraft(campaignId, {
		name: scene.title,
		environment: scene.rockWalls ? "cavern" : scene.theme,
		water: cropStudioWater(scene.water, scene.top, scene.bottom, scene.height),
		surfaceEffects: cropStudioSurfaceEffects(
			scene.surfaceEffects,
			scene.top,
			scene.bottom,
			scene.height,
		),
		canvas,
		furniture: readStudioFurniture(
			scene.furniture?.map(({ point, size, ...object }) => ({
				...object,
				point: {
					x: point.x / scene.width,
					y: (point.y - scene.top) / (scene.bottom - scene.top),
				},
				size: size / scene.width,
			})),
		),
		lights: scene.lights
			?.filter(({ y }) => y >= scene.top && y <= scene.bottom)
			.map((light) => ({
				...light,
				x: light.x * sx,
				y: (light.y - scene.top) * sy,
				radius: light.radius * sx,
			})),
		grid: studioSceneGrid(
			canvas.width,
			canvas.height,
			scene.width / scene.cell,
			(scene.bottom - scene.top) / scene.cell,
		),
		walls: scene.walls
			.filter(
				(wall) =>
					wall.y1 >= scene.top &&
					wall.y1 <= scene.bottom &&
					wall.y2 >= scene.top &&
					wall.y2 <= scene.bottom,
			)
			.map(({ x1, x2, y1, y2, kind, isOpen }) => ({
				x1: x1 * sx,
				x2: x2 * sx,
				y1: (y1 - scene.top) * sy,
				y2: (y2 - scene.top) * sy,
				kind,
				isOpen,
			})),
	});
}
