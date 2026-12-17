import type { VTTAmbience } from "@/lib/vtt/ambience-audio";
import { diceTotal, parseDiceFormula } from "@/lib/vtt/dice";
import type { FallenKind } from "@/lib/vtt/fallen";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import { wallBlocksRay } from "@/lib/vtt/line-of-sight";
import {
	STUDIO_ENVIRONMENT_GRID,
	type StudioAuthoredEnvironment,
} from "@/lib/vtt/studio-environment";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import type { StudioSurfaceEffect } from "@/lib/vtt/studio-surface-effects";
import type { StudioWaterBand } from "@/lib/vtt/studio-water";
import type { TokenFigure } from "@/lib/vtt/token-figure";
import type { LightLevel } from "@/lib/vtt/vision";
import {
	distanceToSegment,
	movementBlockingWalls,
	type VTTWall,
	type WallPoint,
} from "@/lib/vtt/walls";
import cryptMap from "./crypt-table-map.webp";
import towerMap from "./night-blades-cc0.jpg";
import type { StudioCryptFloor } from "./studio-crypt-floor-layout";
import type { StudioDiscovery } from "./studio-discovery";
import tavern from "./studio-tavern-layout.json";
import type { StudioTokenVitals } from "./studio-token-vitals";
import tavernMap from "./tavern-table-map.webp";

export type StudioToken = {
	id: string;
	name: string;
	point: WallPoint;
	travelPath?: readonly WallPoint[];
	portrait?: string;
	/** Retrato da interface quando a miniatura 3D ocupa o tabuleiro. */
	identityPortrait?: string;
	/** Com 0 PV: a miniatura cai e leva o mesmo símbolo da planta. */
	fallen?: FallenKind;
	sizeCells?: number;
	viewerHidden?: boolean;
	vitals?: StudioTokenVitals;
	conditions?: readonly string[];
	elevation?: number;
	figure?: TokenFigure;
	facing?: number;
};
export type StudioTablePassage = {
	id: string;
	label: string;
	point: WallPoint;
};

export type StudioTableScene = {
	title: string;
	studioMapId?: string;
	passages?: StudioTablePassage[];
	theme?: StudioAuthoredEnvironment;
	discoveries?: readonly (StudioDiscovery & { id: string })[];
	preparedEnemies?: (StudioToken & { hp: number; armorClass: number })[];
	sampleCard?: true;
	rockWalls?: boolean;
	cryptFloor?: StudioCryptFloor;
	description?: string;
	image: string;
	planImage?: string;
	lights?: VTTLightSource[];
	/** Luzes que a mesa acende e apaga durante a partida. */
	lightSwitches?: { id: string; label: string }[];
	ambientLight?: LightLevel;
	ambiencePreset?: VTTAmbience;
	furniture?: StudioFurniture[];
	water?: StudioWaterBand[];
	surfaceEffects?: readonly StudioSurfaceEffect[];
	width: number;
	height: number;
	top: number;
	bottom: number;
	cell: number;
	elevationPxPerMeter?: number;
	walls: VTTWall[];
	tokens: StudioToken[];
};

export function createCryptTable(): StudioTableScene {
	const { columns, rows } = STUDIO_ENVIRONMENT_GRID.crypt;
	const cell = 40;
	const point = (x: number, y: number) => ({ x: x * cell, y: y * cell });
	const outline = [
		[8, 7],
		[8, 5],
		[2, 5],
		[2, 11],
		[8, 11],
		[8, 9],
		[12, 9],
		[12, 13],
		[22, 13],
		[22, 3],
		[12, 3],
		[12, 7],
		[8, 7],
	] as const;
	const walls = outline.slice(1).map(([x, y], index) => {
		const [previousX, previousY] = outline[index];
		return tableWall(
			`crypt-${index}`,
			"wall",
			point(previousX, previousY),
			point(x, y),
		);
	});
	return {
		title: "Cripta de Salmoura",
		description: "Vestíbulo, galeria e salão funerário",
		theme: "crypt",
		ambiencePreset: "crypt",
		image: cryptMap,
		width: columns * cell,
		height: rows * cell,
		top: 0,
		bottom: rows * cell,
		cell,
		walls: [
			...walls,
			{
				...tableWall("vestibule", "door", point(8, 7), point(8, 9)),
				isOpen: true,
			},
			tableWall("crypt-gate", "door", point(12, 7), point(12, 9)),
		],
		tokens: [
			{ id: "scout", name: "Batedora", figure: "scout", point: point(6.5, 8) },
			{
				id: "warden",
				name: "Guardião da cripta",
				figure: "guard",
				point: point(15, 8),
			},
			{
				id: "acolyte",
				name: "Acólita das marés",
				figure: "mystic",
				point: point(17, 7),
			},
		],
	};
}

export function createTavernTable(): StudioTableScene {
	const { columns, rows } = STUDIO_ENVIRONMENT_GRID.tavern;
	const cell = 48;
	const point = (x: number, y: number) => ({ x: x * cell, y: y * cell });
	return {
		title: "Estalagem da Lanterna Baixa",
		description: "Salão da lareira, despensa e quarto de hóspedes",
		theme: "tavern",
		ambiencePreset: "hearth",
		image: tavernMap,
		width: columns * cell,
		height: rows * cell,
		top: 0,
		bottom: rows * cell,
		cell,
		walls: [
			...tavern.walls.map(([x1, y1, x2, y2], index) =>
				tableWall(`tavern-wall-${index}`, "wall", point(x1, y1), point(x2, y2)),
			),
			...tavern.doors.map(({ id, line: [x1, y1, x2, y2], open }) => ({
				...tableWall(id, "door", point(x1, y1), point(x2, y2)),
				isOpen: open,
			})),
		],
		tokens: [
			{
				id: "scout",
				name: "Batedora",
				figure: "scout",
				point: point(8.5, 11.5),
			},
			{
				id: "warden",
				name: "Capanga do Cais",
				figure: "guard",
				point: point(10.5, 6.5),
			},
			{
				id: "acolyte",
				name: "Sentinela da Despensa",
				figure: "guard",
				point: point(14.5, 5.5),
			},
		],
	};
}

export function tableWall(
	id: string,
	kind: "wall" | "door",
	from: WallPoint,
	to: WallPoint,
): VTTWall {
	return {
		id,
		sceneId: "studio-table",
		kind,
		x1: from.x,
		y1: from.y,
		x2: to.x,
		y2: to.y,
	};
}

export function createTowerTable(): StudioTableScene {
	// Traçado manual do pavimento jogável, baseado na planta de Chris Wilson (CC0).
	const outlines = [
		[
			[165, 502],
			[178, 469],
			[205, 442],
			[237, 426],
			[275, 424],
			[311, 438],
			[335, 465],
			[352, 501],
			[353, 538],
			[338, 570],
			[308, 597],
			[274, 612],
			[234, 611],
			[200, 598],
			[177, 574],
			[165, 540],
		],
		[
			[378, 499],
			[459, 499],
			[459, 447],
			[485, 447],
			[468, 420],
			[451, 427],
			[421, 386],
			[469, 337],
			[518, 383],
			[508, 402],
			[533, 447],
			[572, 447],
			[572, 399],
			[557, 399],
			[557, 343],
			[729, 343],
			[729, 399],
			[712, 399],
			[712, 446],
			[747, 446],
			[747, 501],
			[843, 501],
			[843, 421],
			[1031, 421],
			[1031, 608],
			[843, 608],
			[843, 533],
			[747, 533],
			[747, 590],
			[666, 590],
		],
		[
			[623, 590],
			[459, 590],
			[459, 533],
			[378, 533],
		],
		[
			[652, 346],
			[652, 394],
			[678, 408],
			[678, 448],
			[631, 448],
			[631, 406],
			[650, 397],
		],
	];
	const walls = outlines.flatMap((outline, row) =>
		outline
			.slice(1)
			.map(([x, y], index) =>
				tableWall(
					`tower-${row}-${index}`,
					"wall",
					{ x: outline[index][0], y: outline[index][1] },
					{ x, y },
				),
			),
	);
	const doors = [
		tableWall("entrance", "door", { x: 165, y: 502 }, { x: 165, y: 540 }),
		tableWall("barracks", "door", { x: 459, y: 499 }, { x: 459, y: 533 }),
		tableWall("hall", "door", { x: 843, y: 501 }, { x: 843, y: 533 }),
	];
	return {
		title: "Torre da Tocha Solitária",
		sampleCard: true,
		description: "The Night Blade · Planta de Chris Wilson (CC0)",
		image: towerMap,
		width: 1150,
		height: 958,
		top: 290,
		bottom: 880,
		cell: 24,
		walls: [...walls, ...doors],
		tokens: [
			{
				id: "scout",
				name: "Batedora",
				figure: "scout",
				point: { x: 111, y: 521 },
			},
		],
	};
}

export function createImportedTable(
	image: string,
	name: string,
	imageWidth: number,
	imageHeight: number,
): StudioTableScene {
	const width = 1000;
	const height = (width * imageHeight) / imageWidth;
	return {
		title: name.replace(/\.[^.]+$/, "").trim() || "Mapa importado",
		image,
		width,
		height,
		top: 0,
		bottom: height,
		cell: width / 24,
		walls: [],
		tokens: [
			{
				id: "scout",
				name: "Batedora",
				point: { x: width * 0.5, y: height * 0.5 },
			},
		],
	};
}

export function tableMoveIssue(
	scene: StudioTableScene,
	from: WallPoint,
	to: WallPoint,
) {
	if (
		!Number.isFinite(to.x) ||
		!Number.isFinite(to.y) ||
		to.x < 0 ||
		to.x > scene.width ||
		to.y < scene.top ||
		to.y > scene.bottom
	)
		return "Posição fora do mapa.";
	const walls = movementBlockingWalls(scene.walls);
	const clearance = scene.cell * 0.13;
	const blocked = walls.some(
		(wall) =>
			distanceToSegment(to, wall) < clearance ||
			wallBlocksRay(from, to, wall) ||
			wallBlocksRay(
				{ x: from.x + clearance, y: from.y },
				{ x: to.x + clearance, y: to.y },
				wall,
			) ||
			wallBlocksRay(
				{ x: from.x, y: from.y + clearance },
				{ x: to.x, y: to.y + clearance },
				wall,
			),
	);
	return blocked ? "Parede ou porta fechada." : null;
}

function secureDie(faces: number) {
	const upperBound = 2 ** 32;
	const limit = upperBound - (upperBound % faces);
	const sample = new Uint32Array(1);
	do {
		crypto.getRandomValues(sample);
	} while (sample[0] >= limit);
	return (sample[0] % faces) + 1;
}

export function rollStudioDice(input: string, die = secureDie) {
	const parsed = parseDiceFormula(input);
	const { formula, pools, modifier } = parsed;
	const values = pools.flatMap(({ count, faces }) =>
		Array.from({ length: count }, () => die(faces)),
	);
	return {
		formula,
		values,
		modifier,
		total: diceTotal(parsed, values),
	};
}

export type StudioDiceRoll = ReturnType<typeof rollStudioDice>;

export function inspectStudioDiceDraft(formula: string) {
	try {
		return parseDiceFormula(formula);
	} catch {
		return null;
	}
}

export { changeDiceCount as changeStudioDiceCount } from "@/lib/vtt/dice";

export function studioRollGroups(roll: StudioDiceRoll) {
	const { pools } = parseDiceFormula(roll.formula);
	const groups = new Map<number, number[]>();
	let offset = 0;
	for (const { faces, count } of pools) {
		const group = groups.get(faces) ?? [];
		group.push(...roll.values.slice(offset, offset + count));
		groups.set(faces, group);
		offset += count;
	}
	return [...groups].map(([faces, values]) => ({
		label: `${values.length}d${faces}`,
		values,
	}));
}

export { studioDiceForTray, type TrayDie } from "./studio-dice-model";
