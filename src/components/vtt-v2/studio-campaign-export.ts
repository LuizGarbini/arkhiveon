import { type AdventureHero, heroSheet } from "@/lib/adventures/heroes";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import {
	rememberStudioDraft,
	type StudioDraft,
	type StudioDraftEnemy,
	type StudioDraftPassage,
	type StudioDraftPlay,
	saveStudioDraft,
} from "@/lib/vtt/studio-draft";
import { readStudioFurniture } from "@/lib/vtt/studio-furniture";
import { cropStudioSurfaceEffects } from "@/lib/vtt/studio-surface-effects";
import { cropStudioWater } from "@/lib/vtt/studio-water";
import { renderStaticMap } from "./map-canvas";
import {
	createStudioAdventure,
	STUDIO_ADVENTURE_GUIDE,
	STUDIO_ADVENTURE_NAME,
} from "./studio-adventure";
import {
	exportableLanterns,
	studioMapAmbientLight,
	studioMapLights,
	studioMapWalls,
	studioSceneGrid,
} from "./studio-campaign-geometry";
import { studioCryptFloor } from "./studio-crypt-floor-layout";
import {
	discoveryPoint,
	STUDIO_DISCOVERIES,
	STUDIO_DISCOVERY_REACH,
} from "./studio-discovery";
import { createEncounter } from "./studio-encounter";
import { studioFloorInlays } from "./studio-floor-inlays";
import { studioFurnitureItems } from "./studio-furniture-layout";
import { prepareStudioGeneratedPlay } from "./studio-generated-play";
import { studioMapWater } from "./studio-map-water";
import {
	hasStudioInteriorFootprint,
	hasStudioRockWalls,
	type StudioMap,
	studioMapFloorTiles,
	validStudioEntry,
} from "./studio-model";
import { resolveStudioPassage } from "./studio-passage-destination";
import { studioSurfaceEffectLayout } from "./studio-surface-effect-layout";
import type { StudioTableScene } from "./studio-table-model";

type DraftContent = Pick<
	StudioDraft,
	| "name"
	| "grid"
	| "environment"
	| "cryptFloor"
	| "furniture"
	| "water"
	| "surfaceEffects"
	| "ambientLight"
	| "ambiencePreset"
	| "arrivalText"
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
		ambientLight,
		ambiencePreset,
		arrivalText,
		environment,
		cryptFloor,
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
		ambientLight,
		ambiencePreset,
		...(arrivalText && { arrivalText }),
		environment,
		cryptFloor,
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
	adventure?: {
		title: string;
		guide: readonly { title: string; text: string }[];
		heroes?: readonly AdventureHero[];
	},
) {
	await publishLinkedDraft(campaignId, root, maps, async (id) => ({
		...(await prepareMapDraft(campaignId, root, id)),
		...(adventure && {
			adventure: adventure.title,
			guide: adventureNote(adventure.title, adventure.guide),
			...(adventure.heroes?.length && {
				heroes: adventure.heroes.map((hero) => ({
					id: crypto.randomUUID(),
					sheet: heroSheet(hero),
				})),
			}),
		}),
	}));
}

function adventureNote(
	title: string,
	guide: readonly { title: string; text: string }[],
) {
	return {
		id: crypto.randomUUID(),
		title,
		body: guide.map(({ title, text }) => `${title}\n${text}`).join("\n\n"),
	};
}

async function publishLinkedDraft(
	campaignId: string,
	root: StudioMap,
	maps: readonly StudioMap[],
	prepareRoot: (id: string) => Promise<StudioDraft>,
) {
	const available = new Map(maps.map((map) => [map.id, map]));
	available.set(root.id, root);
	const rootId = crypto.randomUUID();
	const ids = new Map([[root.id, rootId]]);
	for (const mapId of ids.keys()) {
		const map = available.get(mapId);
		if (!map) continue;
		for (const door of map.doors ?? []) {
			if ("mapId" in door.target && door.target.mapId === map.id) continue;
			const connection = resolveStudioPassage(map, door, [
				...available.values(),
			]);
			if (!connection)
				throw new Error(
					`Abra ou corrija o destino de “${door.label}” antes de enviar.`,
				);
			const { destination } = connection;
			available.set(destination.id, destination);
			if (ids.has(destination.id)) continue;
			if (ids.size >= 10)
				throw new Error("Envie até 10 cenas conectadas por vez.");
			ids.set(destination.id, crypto.randomUUID());
		}
	}

	// Uma porta de volta pode ser acrescentada a uma planta já visitada.
	const passages: StudioDraftPassage[] = [];
	const finalized = [...available.values()];
	const draft = await prepareRoot(rootId);
	for (const [mapId, sceneId] of ids) {
		const map = available.get(mapId);
		if (!map) continue;
		for (const door of map.doors ?? []) {
			const destination = resolveStudioPassage(
				map,
				door,
				finalized,
			)?.destination;
			const destinationId = destination && ids.get(destination.id);
			if (!destinationId) continue;
			passages.push({
				id: crypto.randomUUID(),
				scene_id: sceneId,
				destination_scene_id: destinationId,
				label: door.label.trim().slice(0, 80) || "Passagem",
				...(door.playerVisible && { player_visible: true }),
				x_ratio: door.point.x,
				y_ratio: door.point.y,
			});
		}
		if (mapId !== root.id) {
			draft.linked ??= [];
			draft.linked.push(await prepareMapDraft(campaignId, map, sceneId));
		}
	}
	if (passages.length) draft.passages = passages;
	await publishDraft(draft);
}

export async function sendStudioAdventure(campaignId: string) {
	const [tavern, crypt] = createStudioAdventure();
	const [root, lower] = await Promise.all([
		prepareTableDraft(campaignId, tavern),
		prepareTableDraft(campaignId, crypt),
	]);
	const passage = (
		source: StudioTableScene,
		id: string,
		destinationId: string,
	) => {
		const entry = source.passages?.[0];
		if (!entry) throw new Error("A aventura está sem acesso entre as cenas.");
		return {
			id: crypto.randomUUID(),
			scene_id: id,
			destination_scene_id: destinationId,
			label: entry.label,
			x_ratio: entry.point.x / source.width,
			y_ratio: (entry.point.y - source.top) / (source.bottom - source.top),
		};
	};
	await publishDraft({
		...root,
		adventure: STUDIO_ADVENTURE_NAME,
		guide: adventureNote(STUDIO_ADVENTURE_NAME, STUDIO_ADVENTURE_GUIDE),
		linked: [{ ...lower, initialVisibility: "exploration" }],
		passages: [
			passage(tavern, root.id, lower.id),
			passage(crypt, lower.id, root.id),
		],
	});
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
	const retainedArt = map.props.filter(({ id }) => !furnitureIds.has(id));
	const inlays = studioFloorInlays(map);
	const canvas = await renderStaticMap(
		{
			...map,
			tiles: studioMapFloorTiles(map.tiles),
			grid: false,
			props: retainedArt,
			effects: map.effects.filter(
				(effect) => !imported.has(effect) && !surfaces.ids.has(effect.id),
			),
		},
		{
			transparentBackground: hasStudioInteriorFootprint(map),
			...(map.finish?.style === "crypt" && { inlays }),
		},
	);
	const { width, height } = canvas;
	const grid = studioSceneGrid(width, height, map.width, map.height);
	const walls = studioMapWalls(map, width, height);
	const draft = await prepareDraft(
		campaignId,
		{
			name,
			environment: hasStudioRockWalls(map) ? "cavern" : undefined,
			cryptFloor: studioCryptFloor(map, retainedArt, inlays),
			ambientLight: studioMapAmbientLight(
				map,
				lanterns.filter(({ lightLevel }) => lightLevel !== "dark").length,
			),
			ambiencePreset: map.ambiencePreset,
			arrivalText: map.arrivalText,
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
	const play = prepareStudioGeneratedPlay(map, draft.id);
	const entryPoint =
		map.entryPoint && validStudioEntry(map, map.entryPoint)
			? map.entryPoint
			: undefined;
	return {
		...draft,
		...(hasStudioInteriorFootprint(map) && {
			initialVisibility: "exploration" as const,
		}),
		...(play && { play }),
		...(entryPoint && { entryPoint }),
	};
}

export async function sendStudioTable(
	campaignId: string,
	scene: StudioTableScene,
	source?: StudioMap,
	maps: readonly StudioMap[] = [],
) {
	if (source && scene.studioMapId === source.id) {
		await publishLinkedDraft(campaignId, source, maps, async (id) => {
			const draft = await prepareTableDraft(campaignId, scene, id);
			const play = prepareStudioGeneratedPlay(source, draft.id);
			const entryPoint =
				source.entryPoint && validStudioEntry(source, source.entryPoint)
					? source.entryPoint
					: undefined;
			return {
				...draft,
				...(hasStudioInteriorFootprint(source) && {
					initialVisibility: "exploration" as const,
				}),
				...(play && { play }),
				...(entryPoint && { entryPoint }),
			};
		});
		return;
	}
	await publishDraft(await prepareTableDraft(campaignId, scene));
}

const starterWeapons = {
	crypt: {
		warden: { weaponName: "Lâmina enferrujada", damageType: "slashing" },
		acolyte: { weaponName: "Cajado das marés", damageType: "bludgeoning" },
	},
	tavern: {
		warden: { weaponName: "Porrete do cais", damageType: "bludgeoning" },
		acolyte: { weaponName: "Adaga da despensa", damageType: "piercing" },
	},
} satisfies Record<
	NonNullable<StudioTableScene["theme"]>,
	Record<string, Omit<NonNullable<StudioDraftEnemy["combat"]>, "armorClass">>
>;

function starterEncounter(
	scene: StudioTableScene,
	sceneId: string,
): StudioDraftPlay | undefined {
	if (!scene.theme) return undefined;
	const clue = STUDIO_DISCOVERIES[scene.theme];
	const weapons: Readonly<
		Record<string, Omit<NonNullable<StudioDraftEnemy["combat"]>, "armorClass">>
	> = starterWeapons[scene.theme];
	const position = ({ x, y }: { x: number; y: number }) => ({
		x: x / scene.width,
		y: (y - scene.top) / (scene.bottom - scene.top),
	});
	const onMap = ({ x, y }: { x: number; y: number }) =>
		x >= 0 && x <= 1 && y >= 0 && y <= 1;
	const point = position(discoveryPoint(clue, scene.cell));
	const enemies = createEncounter().actors.flatMap((actor) => {
		if (actor.side !== "enemy") return [];
		const token = scene.tokens.find(({ id }) => id === actor.id);
		const weapon = weapons[actor.id];
		if (!token || !weapon || !onMap(position(token.point))) return [];
		return [
			{
				id: crypto.randomUUID(),
				name: token.name,
				point: position(token.point),
				figure: token.figure,
				hp: actor.maxHp,
				combat: { ...weapon, armorClass: actor.armorClass },
			},
		];
	});
	return {
		enemies,
		discoveries: onMap(point)
			? [
					{
						id: crypto.randomUUID(),
						scene_id: sceneId,
						x_ratio: point.x,
						y_ratio: point.y,
						kind: "letter",
						label: clue.label,
						hint: clue.hint,
						skill: clue.skill,
						difficulty: clue.difficulty,
						radius_cells: STUDIO_DISCOVERY_REACH,
						title: clue.title,
						body: clue.body,
					},
				]
			: [],
	};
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
	const draft = await prepareDraft(
		campaignId,
		{
			name: scene.title,
			environment: scene.rockWalls ? "cavern" : scene.theme,
			cryptFloor:
				scene.top === 0 && scene.bottom === scene.height
					? scene.cryptFloor
					: undefined,
			ambientLight: scene.ambientLight,
			ambiencePreset: scene.ambiencePreset,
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
	const play = starterEncounter(scene, draft.id);
	return play ? { ...draft, play } : draft;
}
