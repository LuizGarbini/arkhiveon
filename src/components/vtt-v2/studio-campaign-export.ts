import type { VTTLightSource } from "@/lib/vtt/light-zones";
import {
	rememberStudioDraft,
	type StudioDraft,
	type StudioDraftPassage,
	saveStudioDraft,
} from "@/lib/vtt/studio-draft";
import { readStudioFurniture } from "@/lib/vtt/studio-furniture";
import { cropStudioSurfaceEffects } from "@/lib/vtt/studio-surface-effects";
import { cropStudioWater } from "@/lib/vtt/studio-water";
import { renderStaticMap } from "./map-canvas";
import { createCatalogMap, MAP_CATALOG } from "./map-catalog";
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

async function prepareDraft(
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
	id: string = crypto.randomUUID(),
): Promise<StudioDraft> {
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
	return {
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
	};
}

async function publishDraft(draft: StudioDraft) {
	await saveStudioDraft(draft);
	rememberStudioDraft(draft.campaignId, draft.id);
	window.location.assign(
		`/campaigns/${encodeURIComponent(draft.campaignId)}/vtt?studio=${encodeURIComponent(draft.id)}`,
	);
}

export async function sendStudioMap(
	campaignId: string,
	root: StudioMap,
	maps: readonly StudioMap[] = [],
) {
	await publishLinkedDraft(campaignId, root, maps, (id) =>
		prepareMapDraft(campaignId, root, id),
	);
}

async function publishLinkedDraft(
	campaignId: string,
	root: StudioMap,
	maps: readonly StudioMap[],
	prepareRoot: (id: string) => Promise<StudioDraft>,
) {
	const available = new Map(maps.map((map) => [map.id, map]));
	available.set(root.id, root);
	const queue = [root];
	const rootId = crypto.randomUUID();
	const ids = new Map([[root.id, rootId]]);
	const passages: StudioDraftPassage[] = [];
	for (const map of queue) {
		const sceneId = ids.get(map.id);
		if (!sceneId) continue;
		const group = map.locationGroup ?? map.id;
		for (const { target, label, point } of map.doors ?? []) {
			let destination: StudioMap | undefined;
			if ("mapId" in target) {
				destination = available.get(target.mapId);
			} else {
				const template = target.template;
				destination = [...available.values()].find(
					(item) =>
						item.catalogId === template &&
						(item.locationGroup ?? item.id) === group,
				);
				if (!destination) {
					const entry = MAP_CATALOG.find(({ id }) => id === template);
					if (entry) {
						destination = createCatalogMap(entry, group);
						available.set(destination.id, destination);
					}
				}
			}
			if (!destination)
				throw new Error(
					`Abra ou corrija o destino de “${label}” antes de enviar.`,
				);
			if (destination.id === map.id) continue;
			let destinationId = ids.get(destination.id);
			if (!destinationId) {
				if (queue.length >= 10)
					throw new Error("Envie até 10 cenas conectadas por vez.");
				destinationId = crypto.randomUUID();
				ids.set(destination.id, destinationId);
				queue.push(destination);
			}
			passages.push({
				id: crypto.randomUUID(),
				scene_id: sceneId,
				destination_scene_id: destinationId,
				label: label.trim().slice(0, 80) || "Passagem",
				x_ratio: point.x,
				y_ratio: point.y,
			});
		}
	}
	const draft = await prepareRoot(rootId);
	if (queue.length > 1) {
		draft.linked = [];
		for (const map of queue.slice(1))
			draft.linked.push(
				await prepareMapDraft(campaignId, map, ids.get(map.id)),
			);
		draft.passages = passages;
	}
	await publishDraft(draft);
}

async function prepareMapDraft(
	campaignId: string,
	map: StudioMap,
	id: string | undefined,
) {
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
	return prepareDraft(
		campaignId,
		{
			name,
			environment: hasStudioRockWalls(map) ? "cavern" : undefined,
			canvas,
			grid,
			walls,
			furniture: readStudioFurniture(objects),
			water: studioMapWater(map),
			surfaceEffects: surfaces.effects,
			lights: studioMapLights(lanterns, walls, width, height, grid.size),
		},
		id,
	);
}

export async function sendStudioTable(
	campaignId: string,
	scene: StudioTableScene,
	source?: StudioMap,
	maps: readonly StudioMap[] = [],
) {
	if (source && scene.studioMapId === source.id) {
		await publishLinkedDraft(campaignId, source, maps, (id) =>
			prepareTableDraft(campaignId, scene, id),
		);
		return;
	}
	await publishDraft(await prepareTableDraft(campaignId, scene));
}

async function prepareTableDraft(
	campaignId: string,
	scene: StudioTableScene,
	id?: string,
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
	return prepareDraft(
		campaignId,
		{
			name: scene.title,
			environment: scene.rockWalls ? "cavern" : scene.theme,
			water: cropStudioWater(
				scene.water,
				scene.top,
				scene.bottom,
				scene.height,
			),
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
		},
		id,
	);
}
