import type { VTTAmbience } from "@/lib/vtt/ambience-audio";
import type { SceneDiscoveryContent } from "@/lib/vtt/discovery-sync";
import type { StudioDraftEnemy } from "@/lib/vtt/studio-draft";
import type { CreatureFigure } from "@/lib/vtt/token-figure";
import type { LightLevel } from "@/lib/vtt/vision";
import type { Layer, Point, SceneEffect } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { MapFinish } from "./studio-finish";
import type { FloorMotif } from "./studio-floor-inlays";
import type { ClassicFurnishing } from "./studio-room-furnishing";
import type { ThemedFurnishing } from "./studio-themed-furnishing";

export const COLS = 30;
export const TERRAIN = {
	floor: "Piso de pedra",
	pavers: "Calçamento",
	wood: "Madeira",
	dirt: "Terra",
	grass: "Grama",
	water: "Água",
	wall: "Parede",
	door: "Porta",
	window: "Janela",
} as const;
export type Surface = keyof typeof TERRAIN;
export type Cell = { col: number; row: number };
export type Tiles = Record<string, Surface>;
export type StudioInitialOpenings = Record<string, "door" | "window">;
export type Brush = Surface | "erase" | "room";

const wallDirections = [
	[-1, 0],
	[1, 0],
	[0, -1],
	[0, 1],
] as const;

export function studioWallNeighbors(tiles: Tiles, col: number, row: number) {
	return wallDirections.filter(([dx, dy]) => {
		const tile = tiles[`${col + dx},${row + dy}`];
		return tile === "wall" || tile === "door" || tile === "window";
	});
}

export function studioOpeningIsHorizontal(
	neighbors: ReturnType<typeof studioWallNeighbors>,
) {
	return neighbors.filter(([dx]) => dx !== 0).length * 2 >= neighbors.length;
}

export function studioMapFloorTiles(tiles: Tiles, keepWindows = false): Tiles {
	return Object.fromEntries(
		Object.entries(tiles).map(([key, tile]) => [
			key,
			tile === "door" || (tile === "window" && !keepWindows) ? "floor" : tile,
		]),
	);
}

export type MapProp = {
	id: string;
	preserveFurnishing?: true;
	asset: AssetId;
	name: string;
	point: Point;
	size: number;
	angle: number;
	layer: "objects" | "overhead";
	audience: "everyone" | "gm";
	visible: boolean;
};
export type MapDoor = {
	id: string;
	label: string;
	point: Point;
	target: { template: string } | { mapId: string };
	playerVisible?: boolean;
	anchor?: { propId: string; offset: Point } | null;
};

type BuildingPlacement = {
	point: Point;
	width: number;
	depth: number;
	angle: number;
};

export type StudioGeneratedEncounter = {
	theme: "crypt" | "keep";
	cluePropId?: string;
	roomAnchor?: Point;
	enemyPoints: Point[];
	creatures?: Partial<Record<number, CreatureFigure>>;
};

/** Quem vive no mapa de uma aventura. Um personagem pode ter uma conversa, que
 * funciona como uma descoberta no lugar onde ele está. */
export type StudioCastMember = StudioDraftEnemy & {
	side: "enemy" | "npc";
	talk?: SceneDiscoveryContent;
};

export type StudioMap = {
	id: string;
	name: string;
	width: number;
	height: number;
	aspectRatio?: number;
	ambiencePreset?: VTTAmbience;
	/** Frase que a mesa lê ao chegar. Não pode entregar segredos. */
	arrivalText?: string;
	ambientLight?: LightLevel;
	catalogId?: string;
	generatedEncounter?: StudioGeneratedEncounter;
	cast?: StudioCastMember[];
	generatedClue?: { kind: "crypt-descent"; propId: string };
	generatedClueOverride?: { propId: string; content: SceneDiscoveryContent };
	objectDiscoveries?: Readonly<Record<string, SceneDiscoveryContent>>;
	roomLabels?: {
		name: string;
		point: Point;
		purpose?: ClassicFurnishing;
		/** A função das salas de templo, gruta e forja. Fica fora de `purpose`
		 * porque versões antigas do editor só conhecem as funções de lá. */
		chamber?: ThemedFurnishing;
		motif?: FloorMotif | "none";
	}[];
	locationGroup?: string;
	doors?: MapDoor[];
	roofs?: BuildingPlacement[];
	bridges?: BuildingPlacement[];
	background?: string;
	finish?: MapFinish;
	rockWalls?: boolean;
	initialOpenings?: StudioInitialOpenings;
	tiles: Tiles;
	effects: SceneEffect[];
	props: MapProp[];
	/** Peças geradas que a pessoa apagou. Versões antigas do editor ignoram e
	 * conservam o campo. */
	removedFurnishings?: {
		id: string;
		asset: AssetId | "lantern";
		point: Point;
	}[];
	layers: Record<Layer, boolean>;
	grid: boolean;
	token: Point;
	entryPoint?: Point;
};

export function isStudioRoomFloor(tile: Surface | undefined) {
	return tile === "floor" || tile === "wood" || tile === "pavers";
}

/** Plantas e ruas desenhadas no Studio podem recortar o fundo ao redor do mapa. */
export function hasStudioInteriorFootprint(map: StudioMap) {
	if (map.background || !map.layers.ground) return false;
	const surfaces = Object.values(map.tiles);
	return (
		surfaces.includes("wall") &&
		surfaces.some(isStudioRoomFloor) &&
		surfaces.every(
			(tile) =>
				isStudioRoomFloor(tile) ||
				tile === "wall" ||
				tile === "door" ||
				tile === "window" ||
				(tile === "water" && Boolean(map.finish)),
		)
	);
}

export function hasStudioRockWalls(map: StudioMap) {
	return (
		map.layers.ground &&
		(map.rockWalls === true ||
			(map.finish?.style === "cavern" &&
				Object.values(map.tiles).includes("water") &&
				hasStudioInteriorFootprint(map)))
	);
}

export const defaultLayers = { ground: true, objects: true, overhead: true };

export function makeMap(name: string, width = 30, height = 20): StudioMap {
	return {
		id: crypto.randomUUID(),
		name,
		width,
		height,
		tiles: {},
		effects: [],
		props: [],
		layers: defaultLayers,
		grid: true,
		token: { x: 0.5, y: 0.5 },
	};
}

export const MAX_STUDIO_GRID_SIZE = 120;

export function resizeStudioMap(
	map: StudioMap,
	width: number,
	height: number,
	{ col = 0, row = 0 }: Partial<Cell> = {},
): StudioMap | null {
	if (
		map.background ||
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width < map.width ||
		height < map.height ||
		width > MAX_STUDIO_GRID_SIZE ||
		height > MAX_STUDIO_GRID_SIZE ||
		!Number.isInteger(col) ||
		!Number.isInteger(row) ||
		col < 0 ||
		row < 0 ||
		col > width - map.width ||
		row > height - map.height
	)
		return null;
	const shifted = col !== 0 || row !== 0;
	const translate = <T>(cells: Record<string, T>) =>
		Object.fromEntries(
			Object.entries(cells).map(([key, value]) => {
				const [x, y] = key.split(",").map(Number);
				return [`${x + col},${y + row}`, value];
			}),
		);
	const project = ({ x, y }: Point) => ({
		x: (x * map.width + col) / width,
		y: (y * map.height + row) / height,
	});
	const finish = map.finish;
	return {
		...map,
		width,
		height,
		tiles: shifted ? translate(map.tiles) : map.tiles,
		...(shifted &&
			map.initialOpenings && {
				initialOpenings: translate(map.initialOpenings),
			}),
		finish:
			shifted && finish
				? {
						...finish,
						origin: {
							col: (finish.origin?.col ?? 0) + col,
							row: (finish.origin?.row ?? 0) + row,
						},
						localSeeds: finish.localSeeds
							? translate(finish.localSeeds)
							: undefined,
					}
				: finish,
		aspectRatio:
			((map.aspectRatio ?? map.width / map.height) * (width / map.width)) /
			(height / map.height),
		...(map.generatedEncounter && {
			generatedEncounter: {
				...map.generatedEncounter,
				...(map.generatedEncounter.roomAnchor && {
					roomAnchor: project(map.generatedEncounter.roomAnchor),
				}),
				enemyPoints: map.generatedEncounter.enemyPoints.map(project),
			},
		}),
		token: project(map.token),
		...(map.cast && {
			cast: map.cast.map((member) => ({
				...member,
				point: project(member.point),
			})),
		}),
		...(map.roomLabels && {
			roomLabels: map.roomLabels.map((room) => ({
				...room,
				point: project(room.point),
			})),
		}),
		...(map.entryPoint && { entryPoint: project(map.entryPoint) }),
		props: map.props.map((prop) => ({ ...prop, point: project(prop.point) })),
		...(map.removedFurnishings && {
			removedFurnishings: map.removedFurnishings.map((item) => ({
				...item,
				point: project(item.point),
			})),
		}),
		roofs: map.roofs?.map((roof) => ({ ...roof, point: project(roof.point) })),
		bridges: map.bridges?.map((bridge) => ({
			...bridge,
			point: project(bridge.point),
		})),
		effects: map.effects.map((effect) => ({
			...effect,
			points: effect.points.map(project),
		})),
		doors: map.doors?.map((door) => ({ ...door, point: project(door.point) })),
	};
}

export function makeProp(
	asset: (typeof ASSETS)[number],
	point: Point,
): MapProp {
	return {
		id: crypto.randomUUID(),
		asset: asset.id,
		name: asset.name,
		size: asset.size,
		point,
		angle: 0,
		layer: asset.id === "tree" ? "overhead" : "objects",
		audience: "everyone",
		visible: true,
	};
}

export function tileAt(
	p: Point,
	size: Pick<StudioMap, "width" | "height">,
): Cell {
	return {
		col: Math.max(0, Math.min(size.width - 1, Math.floor(p.x * size.width))),
		row: Math.max(0, Math.min(size.height - 1, Math.floor(p.y * size.height))),
	};
}

export function validStudioEntry(map: StudioMap, point: Point) {
	if (!(point.x >= 0 && point.x < 1 && point.y >= 0 && point.y < 1))
		return false;
	const { col, row } = tileAt(point, map);
	const tile = map.tiles[`${col},${row}`];
	return (
		isStudioRoomFloor(tile) ||
		tile === "dirt" ||
		tile === "grass" ||
		Boolean(map.background && !tile)
	);
}

export function strokeCells(a: Cell, b: Cell): Cell[] {
	const count = Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row), 1);
	return Array.from({ length: count + 1 }, (_, i) => ({
		col: Math.round(a.col + ((b.col - a.col) * i) / count),
		row: Math.round(a.row + ((b.row - a.row) * i) / count),
	}));
}

export function withStudioTiles(map: StudioMap, tiles: Tiles): StudioMap {
	if (!map.initialOpenings) return { ...map, tiles };
	const entries = Object.entries(map.initialOpenings).filter(
		([key, kind]) => tiles[key] === kind,
	);
	return {
		...map,
		tiles,
		initialOpenings: entries.length ? Object.fromEntries(entries) : undefined,
	};
}

export function paintTiles(
	tiles: Tiles,
	a: Cell,
	b: Cell,
	brush: Brush,
	size: Pick<StudioMap, "width" | "height">,
) {
	const next = { ...tiles };
	if (brush !== "room") {
		for (const { col, row } of strokeCells(a, b)) {
			const key = `${col},${row}`;
			if (brush === "erase") delete next[key];
			else next[key] = brush;
		}
		return next;
	}
	const clicked = a.col === b.col && a.row === b.row;
	const left = Math.max(0, Math.min(a.col, b.col, clicked ? a.col - 2 : a.col));
	const top = Math.max(0, Math.min(a.row, b.row, clicked ? a.row - 2 : a.row));
	const right = Math.min(
		size.width - 1,
		Math.max(a.col, b.col, clicked ? a.col + 2 : a.col),
	);
	const bottom = Math.min(
		size.height - 1,
		Math.max(a.row, b.row, clicked ? a.row + 2 : a.row),
	);
	for (let row = top; row <= bottom; row++) {
		for (let col = left; col <= right; col++) {
			const border =
				col === left || col === right || row === top || row === bottom;
			const door =
				row === bottom &&
				col === Math.floor((left + right) / 2) &&
				left !== right;
			next[`${col},${row}`] = door ? "door" : border ? "wall" : "floor";
		}
	}
	return next;
}

export function makeCrypt() {
	const map = makeMap("Cripta dos Ancestrais");
	map.tiles = paintTiles(
		{},
		{ col: 3, row: 3 },
		{ col: 12, row: 15 },
		"room",
		map,
	);
	map.tiles = paintTiles(
		map.tiles,
		{ col: 17, row: 5 },
		{ col: 26, row: 13 },
		"room",
		map,
	);
	for (let col = 12; col <= 17; col++) {
		map.tiles[`${col},9`] = col === 12 || col === 17 ? "door" : "floor";
		map.tiles[`${col},8`] = "wall";
		map.tiles[`${col},10`] = "wall";
	}
	map.props = [
		makeProp(ASSETS[4], { x: 0.22, y: 0.32 }),
		makeProp(ASSETS[5], { x: 0.36, y: 0.63 }),
		makeProp(ASSETS[6], { x: 0.75, y: 0.48 }),
		makeProp(ASSETS[1], { x: 0.84, y: 0.56 }),
	];
	map.token = { x: 0.26, y: 0.64 };
	return map;
}

export function makeTavern() {
	const map = makeMap("Taverna da Estrada");
	map.tiles = paintTiles(
		{},
		{ col: 5, row: 4 },
		{ col: 24, row: 15 },
		"room",
		map,
	);
	for (const [cell, tile] of Object.entries(map.tiles)) {
		if (tile === "floor") map.tiles[cell] = "wood";
	}
	for (let row = 16; row < 20; row++) {
		for (let col = 13; col <= 15; col++) map.tiles[`${col},${row}`] = "dirt";
	}
	map.props = [
		makeProp(ASSETS[0], { x: 0.29, y: 0.57 }),
		makeProp(ASSETS[0], { x: 0.46, y: 0.44 }),
		makeProp(ASSETS[0], { x: 0.64, y: 0.58 }),
		makeProp(ASSETS[2], { x: 0.73, y: 0.35 }),
		makeProp(ASSETS[3], { x: 0.29, y: 0.28 }),
	];
	map.token = { x: 0.48, y: 0.69 };
	return map;
}

let database: Promise<IDBDatabase> | undefined;

function openStore() {
	database ??= new Promise((resolve, reject) => {
		const request = indexedDB.open("arkhiveon-map-studio", 1);
		request.onupgradeneeded = () =>
			request.result.createObjectStore("maps", { keyPath: "id" });
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => {
			database = undefined;
			reject(request.error);
		};
	});
	return database;
}

export async function saveMaps(
	maps: StudioMap[],
	removed: readonly string[] = [],
) {
	const db = await openStore();
	await new Promise<void>((resolve, reject) => {
		const transaction = db.transaction("maps", "readwrite");
		const store = transaction.objectStore("maps");
		for (const id of removed) store.delete(id);
		for (const map of maps) store.put(map);
		transaction.oncomplete = () => resolve();
		transaction.onerror = () => reject(transaction.error);
		transaction.onabort = () => reject(transaction.error);
	});
}

export async function readMaps(): Promise<StudioMap[]> {
	const db = await openStore();
	return new Promise((resolve, reject) => {
		const request = db.transaction("maps").objectStore("maps").getAll();
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}
