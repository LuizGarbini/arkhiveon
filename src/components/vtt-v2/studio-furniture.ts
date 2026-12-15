import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type {
	StudioFurniture,
	StudioFurnitureKind,
} from "@/lib/vtt/studio-furniture";
import type { WallPoint } from "@/lib/vtt/walls";
import {
	studioContactShadow,
	studioInteriorGrain,
} from "./studio-interior-textures";
import { createStudioRunnerTexture } from "./studio-tavern-textiles";

type Form = "awning" | "slab" | "drum" | "rock" | "ring" | "glass-shape";
type Finish =
	| "stone"
	| "carved"
	| "slate"
	| "jade"
	| "ivory"
	| "oak"
	| "wood"
	| "iron"
	| "brass"
	| "cloth"
	| "embroidery"
	| "blue-cloth"
	| "linen"
	| "moss"
	| "blue-stone"
	| "marble"
	| "amethyst"
	| "teal-glass"
	| "amber-glass";
type Part = {
	form: Form;
	finish: Finish;
	at: readonly [number, number, number];
	size: readonly [number, number, number];
	roll: number;
	pitch: number;
};

function piece(
	finish: Finish,
	x: number,
	y: number,
	z: number,
	width: number,
	height: number,
	depth: number,
	form: Form = "slab",
	roll = 0,
	pitch = 0,
): Part {
	return {
		form,
		finish,
		at: [x, y, z],
		size: [width, height, depth],
		roll,
		pitch,
	};
}

const palette: Record<Finish, string> = {
	stone: "hsl(32, 12%, 36%)",
	carved: "hsl(37, 14%, 53%)",
	slate: "hsl(214, 14%, 33%)",
	jade: "hsl(168, 46%, 45%)",
	ivory: "hsl(40, 24%, 83%)",
	oak: "hsl(28, 33%, 30%)",
	wood: "hsl(27, 38%, 21%)",
	iron: "hsl(218, 12%, 32%)",
	brass: "hsl(38, 48%, 50%)",
	cloth: "hsl(354, 49%, 32%)",
	embroidery: "hsl(39, 71%, 65%)",
	"blue-cloth": "hsl(218, 33%, 32%)",
	linen: "hsl(40, 29%, 75%)",
	moss: "hsl(67, 26%, 30%)",
	"blue-stone": "hsl(196, 36%, 29%)",
	marble: "hsl(43, 19%, 69%)",
	amethyst: "hsl(275, 58%, 53%)",
	"teal-glass": "hsl(164, 57%, 37%)",
	"amber-glass": "hsl(28, 82%, 53%)",
};

const stoneFinishes = new Set<Finish>([
	"stone",
	"carved",
	"slate",
	"jade",
	"ivory",
	"marble",
]);

const barrel = (x: number, z: number, size: number) => [
	piece("oak", x, size * 0.38, z, size, size * 0.76, size, "drum"),
	piece(
		"wood",
		x,
		size * 0.78,
		z,
		size * 0.89,
		size * 0.05,
		size * 0.89,
		"drum",
	),
	...[0.18, 0.59].map((y) =>
		piece(
			"iron",
			x,
			size * y,
			z,
			size * 1.03,
			size * 0.06,
			size * 1.03,
			"drum",
		),
	),
];

export const TABLE_CANDLES = [
	{ x: 0, z: -0.123, base: 0.548, height: 0.062 },
] as const;

export const DINING_CANDLES = [
	{ x: -0.09, z: 0.04, base: 0.53, height: 0.075 },
	{ x: 0.06, z: -0.055, base: 0.53, height: 0.11 },
] as const;

export const ALTAR_CANDLES = [
	{ x: -0.31, z: -0.14, base: 0.5, height: 0.06 },
	{ x: 0.31, z: -0.14, base: 0.5, height: 0.06 },
] as const;

function diamondInlay(
	finish: Finish,
	x: number,
	y: number,
	z: number,
	side: number,
	thickness = 0.006,
) {
	return piece(
		finish,
		x,
		y,
		z,
		side,
		side,
		thickness,
		"slab",
		Math.PI / 4,
		Math.PI / 2,
	);
}

// A dobra fica na borda voltada para a sala (+Z). Os dois galões seguem
// o pano da mesa até a bainha, com o mesmo losango nas duas faces.
function altarCloth(top: number, front: number, depth: number, width: number) {
	const z = front - depth / 2;
	const drop = width * 0.9;
	const center = top - drop / 2;
	const thread = width * 0.058;
	const diamond = width * 0.36;
	return [
		piece("cloth", 0, top + 0.005, z, width, 0.012, depth),
		piece("cloth", 0, center + 0.005, front + 0.005, width, drop + 0.01, 0.012),
		...[-0.4, 0.4].flatMap((side) => [
			piece(
				"embroidery",
				side * width,
				top + 0.013,
				z + 0.008,
				thread,
				0.006,
				depth + 0.016,
			),
			piece(
				"embroidery",
				side * width,
				center + 0.0075,
				front + 0.013,
				thread,
				drop + 0.015,
				0.006,
			),
		]),
		piece(
			"embroidery",
			0,
			top - drop * 0.9,
			front + 0.014,
			width * 0.78,
			thread,
			0.006,
		),
		piece(
			"embroidery",
			0,
			top - drop * 0.46,
			front + 0.013,
			diamond,
			diamond,
			0.006,
			"slab",
			Math.PI / 4,
		),
		diamondInlay("embroidery", 0, top + 0.013, z, diamond),
	];
}

const models: Record<
	Exclude<
		StudioFurnitureKind,
		"boat" | "crypt-bell" | "slate-roof" | "stone-bridge"
	>,
	Part[]
> = {
	bookcase: [
		piece("wood", 0, 0.477, -0.146, 0.91, 0.87, 0.064),
		...[-0.449, 0.449].map((x) => piece("oak", x, 0.455, 0, 0.079, 0.91, 0.35)),
		piece("oak", 0, 0.052, 0, 0.99, 0.104, 0.37),
		piece("oak", 0, 0.908, 0, 0.99, 0.078, 0.37),
		...[0.18, 0.403, 0.627].flatMap((y, row) => [
			piece("oak", 0, y, 0, 0.89, 0.044, 0.34),
			...([-0.35, -0.252, -0.12, 0.045, 0.17, 0.31, 0.37] as const).map(
				(x, i) => {
					const finishes = [
						"cloth",
						"blue-stone",
						"moss",
						"wood",
						"linen",
					] as const;
					const height = 0.105 + ((i + row * 2) % 4) * 0.019;
					const width = i > 4 ? 0.042 : 0.064;
					return piece(
						finishes[(i + row * 3) % finishes.length],
						x,
						y + 0.022 + height / 2,
						0.018,
						width,
						height,
						0.197,
					);
				},
			),
		]),
	],
	anvil: [
		piece("wood", 0, 0.12, 0, 0.72, 0.24, 0.64, "drum"),
		piece("iron", 0, 0.27, 0, 0.48, 0.06, 0.4),
		piece("iron", -0.032, 0.367, 0, 0.31, 0.174, 0.28),
		piece("iron", -0.08, 0.492, 0, 0.56, 0.115, 0.34),
		piece("iron", 0.301, 0.48, 0, 0.3, 0.143, 0.235, "rock", -0.14),
	],
	"blacksmith-forge": [
		piece("stone", 0, 0.061, 0, 0.99, 0.122, 0.84),
		piece("stone", 0, 0.178, -0.034, 0.88, 0.134, 0.69),
		piece("iron", 0, 0.248, 0.048, 0.68, 0.035, 0.49),
		piece("carved", 0, 0.295, 0.306, 0.78, 0.106, 0.105),
		piece("stone", 0, 0.382, -0.311, 0.85, 0.41, 0.148),
		...[-0.394, 0.394].map((x) =>
			piece("carved", x, 0.41, -0.059, 0.131, 0.324, 0.58),
		),
		piece("iron", 0, 0.604, -0.123, 0.89, 0.108, 0.611),
		piece("stone", 0, 0.725, -0.241, 0.41, 0.196, 0.282),
		piece("carved", 0, 0.85, -0.241, 0.477, 0.062, 0.342),
		...[-0.231, -0.076, 0.065, 0.229].map((x, index) =>
			piece(
				"iron",
				x,
				0.277,
				index % 2 === 0 ? 0.018 : 0.141,
				0.145,
				0.096,
				0.143,
				"rock",
				index,
			),
		),
	],
	pew: [
		piece("oak", 0, 0.173, 0, 0.94, 0.054, 0.253),
		piece("oak", 0, 0.257, 0.113, 0.91, 0.13, 0.052),
		piece("wood", 0, 0.331, 0.118, 0.95, 0.036, 0.067),
		...[-0.425, 0.425].flatMap((x) => [
			piece("wood", x, 0.17, 0, 0.082, 0.31, 0.3),
			piece("oak", x, 0.033, 0, 0.105, 0.067, 0.33),
		]),
	],
	"holy-basin": [
		piece("marble", 0, 0.045, 0, 0.5, 0.09, 0.5, "drum"),
		piece("stone", 0, 0.22, 0, 0.27, 0.28, 0.27, "drum"),
		piece("marble", 0, 0.388, 0, 0.67, 0.16, 0.67, "drum"),
		piece("blue-stone", 0, 0.47, 0, 0.52, 0.008, 0.52, "drum"),
	],
	"marble-shrine": [
		piece("marble", 0, 0.035, 0, 0.99, 0.07, 0.86),
		piece("carved", 0, 0.105, 0, 0.87, 0.07, 0.72),
		piece("ivory", 0, 0.175, 0, 0.74, 0.07, 0.59),
		// Frontão sobre colunetas, com um óculo de jade no nicho.
		piece("slate", 0, 0.38, -0.214, 0.52, 0.35, 0.14),
		piece("slate", 0, 0.525, -0.214, 0.21, 0.21, 0.139, "slab", Math.PI / 4),
		piece(
			"brass",
			0,
			0.524,
			-0.141,
			0.202,
			0.026,
			0.202,
			"drum",
			0,
			Math.PI / 2,
		),
		piece("jade", 0, 0.524, -0.125, 0.135, 0.135, 0.072, "rock"),
		piece("brass", 0, 0.67, -0.21, 0.083, 0.234, 0.094, "drum", 0, Math.PI / 2),
		piece("marble", 0, 0.38, 0.072, 0.64, 0.076, 0.32),
		...[-1, 1].flatMap((side) => [
			piece(
				"ivory",
				side * 0.154,
				0.6,
				-0.21,
				0.366,
				0.066,
				0.208,
				"slab",
				-side * 0.395,
			),
			piece("marble", side * 0.24, 0.381, -0.142, 0.091, 0.348, 0.091, "drum"),
			piece("brass", side * 0.24, 0.54, -0.142, 0.116, 0.04, 0.116, "drum"),
			piece("carved", side * 0.22, 0.277, 0.07, 0.112, 0.136, 0.18),
			piece("brass", side * 0.22, 0.429, 0.07, 0.115, 0.025, 0.115, "drum"),
			piece("jade", side * 0.22, 0.443, 0.07, 0.079, 0.046, 0.079, "rock"),
		]),
		...altarCloth(0.418, 0.232, 0.312, 0.188),
	],
	altar: [
		piece("slate", 0, 0.04, 0, 0.98, 0.08, 0.64),
		piece("carved", 0, 0.1, 0, 0.87, 0.04, 0.54),
		piece("slate", 0, 0.23, 0, 0.72, 0.23, 0.408),
		piece("carved", 0, 0.355, 0, 0.84, 0.06, 0.51),
		piece("slate", 0, 0.39, 0, 0.91, 0.03, 0.55),
		piece("marble", 0, 0.44, 0, 0.97, 0.08, 0.604),
		...[-0.31, 0.31].flatMap((x) => [
			piece("marble", x, 0.224, 0.19, 0.101, 0.22, 0.101, "drum"),
			piece("brass", x, 0.309, 0.19, 0.126, 0.038, 0.126, "drum"),
			diamondInlay("slate", x, 0.483, 0.077, 0.153, 0.012),
			piece("brass", x, 0.495, 0.077, 0.123, 0.02, 0.123, "drum"),
			piece("jade", x, 0.505, 0.077, 0.076, 0.057, 0.096, "rock"),
		]),
		...altarCloth(0.48, 0.302, 0.596, 0.265),
		...[-0.158, 0.166].map((z) =>
			diamondInlay("embroidery", 0, 0.493, z, 0.052),
		),
		piece("jade", 0, 0.498, 0.004, 0.071, 0.052, 0.082, "rock"),
		...ALTAR_CANDLES.flatMap(({ x, z, base, height }) => [
			piece("brass", x, base - 0.01, z, 0.106, 0.022, 0.106, "drum"),
			piece("linen", x, base + height / 2, z, 0.047, height, 0.047, "drum"),
		]),
	],
	"stone-stair": [
		...Array.from({ length: 6 }, (_, index) => {
			const rise = (6 - index) * 0.056;
			return piece(
				"carved",
				0,
				rise / 2,
				(index - 2.5) * 0.158,
				0.43,
				rise,
				0.163,
			);
		}),
		...[-0.25, 0.25].flatMap((x) =>
			Array.from({ length: 6 }, (_, index) => {
				const rise = (7 - index) * 0.056;
				return piece(
					"stone",
					x,
					rise / 2,
					(index - 2.5) * 0.158,
					0.085,
					rise,
					0.157,
				);
			}),
		),
	],
	sarcophagus: [
		piece("slate", 0, 0.034, 0, 0.52, 0.068, 1),
		piece("carved", 0, 0.084, 0, 0.483, 0.036, 0.947),
		piece("slate", 0, 0.177, 0, 0.43, 0.158, 0.9),
		...[-0.355, 0.355].map((z) =>
			piece("carved", 0, 0.177, z, 0.468, 0.156, 0.086),
		),
		piece("marble", 0, 0.275, 0, 0.506, 0.052, 0.978),
		piece("jade", 0, 0.304, 0, 0.457, 0.015, 0.93),
		piece("slate", 0, 0.316, 0, 0.423, 0.016, 0.892),
		// Auréola, capuz e rosto. O fundo escuro recorta o perfil visto de cima.
		piece("brass", 0, 0.329, -0.303, 0.245, 0.018, 0.245, "drum"),
		piece("jade", 0, 0.339, -0.303, 0.204, 0.016, 0.204, "drum"),
		piece("carved", 0, 0.369, -0.29, 0.144, 0.108, 0.156, "rock"),
		piece("ivory", 0, 0.41, -0.29, 0.093, 0.079, 0.112, "rock"),
		piece("ivory", 0, 0.452, -0.282, 0.018, 0.012, 0.032, "rock"),
		piece("marble", 0, 0.367, -0.104, 0.198, 0.103, 0.257, "rock"),
		piece("carved", 0, 0.348, 0.167, 0.177, 0.091, 0.352, "rock"),
		piece("brass", 0, 0.351, 0.018, 0.18, 0.025, 0.114, "drum", 0, Math.PI / 2),
		// As mangas dobram dos cotovelos para as mãos unidas sobre o peito.
		...[-1, 1].flatMap((side) => [
			piece("marble", side * 0.103, 0.37, -0.173, 0.082, 0.092, 0.093, "rock"),
			piece(
				"marble",
				side * 0.118,
				0.37,
				-0.106,
				0.058,
				0.139,
				0.059,
				"drum",
				0,
				Math.PI / 2,
			),
			piece(
				"ivory",
				side * 0.066,
				0.401,
				-0.078,
				0.044,
				0.147,
				0.044,
				"drum",
				side * 0.858,
				-1.053,
			),
			piece("ivory", side * 0.014, 0.427, -0.115, 0.03, 0.043, 0.058, "rock"),
			piece("marble", side * 0.045, 0.371, 0.174, 0.071, 0.076, 0.285, "rock"),
			piece("ivory", side * 0.043, 0.368, 0.348, 0.064, 0.112, 0.078, "rock"),
		]),
	],
	pillar: [
		piece("stone", 0, 0.055, 0, 0.79, 0.11, 0.79),
		piece("carved", 0, 0.13, 0, 0.66, 0.075, 0.66, "drum"),
		piece("stone", 0, 0.342, 0, 0.48, 0.37, 0.48, "drum"),
		piece("carved", -0.035, 0.558, 0.018, 0.48, 0.19, 0.48, "rock", -0.22),
		piece("stone", 0.33, 0.07, -0.35, 0.22, 0.14, 0.21, "rock"),
	],
	chest: [
		piece("wood", 0, 0.04, 0, 0.96, 0.08, 0.61),
		...[-1, 1].flatMap((side) => [
			piece("oak", 0, 0.198, side * 0.276, 0.96, 0.25, 0.06),
			piece("wood", side * 0.442, 0.198, 0, 0.076, 0.25, 0.51),
		]),
		...[-0.31, 0.31].flatMap((x) => [
			piece("iron", x, 0.165, 0.312, 0.06, 0.33, 0.019),
			piece("iron", x, 0.165, -0.312, 0.06, 0.33, 0.019),
		]),
		piece("brass", 0, 0.258, 0.328, 0.14, 0.095, 0.031),
		piece("wood", 0, 0.249, 0.35, 0.033, 0.043, 0.016),
	],

	stall: [
		...[-0.44, 0.44].flatMap((x) => [
			piece("wood", x, 0.48, -0.31, 0.058, 0.96, 0.063),
			piece("wood", x, 0.43, 0.29, 0.056, 0.86, 0.063),
			piece("iron", x, 0.055, 0.29, 0.079, 0.09, 0.079),
		]),
		piece("oak", 0, 0.525, -0.05, 0.94, 0.063, 0.46),
		piece("wood", 0, 0.24, -0.359, 0.93, 0.048, 0.06),
		piece("oak", 0, 0.955, -0.32, 0.98, 0.04, 0.048),
		piece("oak", 0, 0.854, 0.31, 0.98, 0.037, 0.05),
		...Array.from({ length: 9 }, (_, index) => {
			const x = (index - 4) * 0.116;
			const textile = index % 2 === 0 ? "cloth" : "linen";
			return [
				piece(textile, x, 0.902, 0, 0.116, 0.19, 0.77, "awning"),
				piece(textile, x, 0.8 + (index % 2) * 0.014, 0.385, 0.116, 0.122, 0.02),
			];
		}).flat(),
		...[-0.27, 0.02, 0.26].flatMap((x, index) => [
			piece("wood", x, 0.576, -0.1, 0.225, 0.07, 0.245),
			...[-0.065, 0, 0.065].map((offset) =>
				piece(
					index % 2 ? "moss" : "cloth",
					x + offset,
					0.628,
					-0.12 + offset * 0.62,
					0.07,
					0.069,
					0.067,
					"rock",
				),
			),
		]),
	],
	"fish-crates": [
		...[-0.22, 0.22].flatMap((x, index) => [
			piece("oak", x, 0.065, 0.045, 0.43, 0.13, 0.63),
			...[-1, 1].flatMap((side) => [
				piece("wood", x + side * 0.201, 0.176, 0.045, 0.038, 0.17, 0.63),
				piece("oak", x, 0.174, 0.045 + side * 0.295, 0.42, 0.171, 0.053),
			]),
			...[-0.09, 0, 0.09].flatMap((offset) => [
				piece(
					index % 2 ? "carved" : "blue-stone",
					x + offset,
					0.187,
					0.07,
					0.088,
					0.054,
					0.38,
					"glass-shape",
				),
				piece("iron", x + offset, 0.183, -0.142, 0.085, 0.036, 0.084, "rock"),
			]),
		]),
	],
	barrels: [
		...barrel(-0.21, 0.04, 0.5),
		...barrel(0.246, -0.19, 0.43),
		piece("wood", 0.29, 0.135, 0.24, 0.36, 0.27, 0.35),
		piece("oak", 0.29, 0.278, 0.24, 0.38, 0.045, 0.37),
	],
	rocks: [
		piece("stone", -0.18, 0.22, 0.07, 0.63, 0.43, 0.57, "rock", -0.13),
		piece("moss", -0.22, 0.36, 0.06, 0.39, 0.17, 0.35, "rock"),
		piece("carved", 0.24, 0.13, -0.13, 0.38, 0.24, 0.33, "rock", 0.22),
		piece("stone", 0.3, 0.085, 0.24, 0.29, 0.17, 0.22, "rock"),
	],
	"weapon-rack": [
		...[-0.43, 0.43].flatMap((x) => [
			piece("wood", x, 0.04, 0, 0.12, 0.08, 0.43),
			piece("wood", x, 0.31, 0, 0.08, 0.62, 0.09),
		]),
		piece("oak", 0, 0.52, 0, 0.9, 0.105, 0.088),
		piece("oak", 0, 0.121, 0.04, 0.89, 0.14, 0.2),
		...[-0.25, 0, 0.25].flatMap((x, i) => [
			piece("iron", x, 0.29, 0.075, 0.039, 0.43, 0.022, "slab", (i - 1) * 0.14),
			piece("brass", x - (i - 1) * 0.032, 0.514, 0.08, 0.12, 0.035, 0.035),
			piece("wood", x - (i - 1) * 0.037, 0.566, 0.08, 0.035, 0.11, 0.04),
		]),
	],
	rug: [],
	table: [
		piece("wood", 0, 0.235, 0, 0.128, 0.42, 0.128, "drum"),
		piece("oak", 0, 0.031, 0, 0.419, 0.062, 0.419, "drum"),
		piece("wood", 0, 0.081, 0, 0.232, 0.052, 0.232, "drum"),
		piece("brass", 0, 0.115, 0, 0.151, 0.021, 0.151, "drum"),
		piece("wood", 0, 0.429, 0, 0.66, 0.072, 0.66, "drum"),
		piece("brass", 0, 0.458, 0, 0.721, 0.019, 0.721, "drum"),
		piece("oak", 0, 0.494, 0, 0.74, 0.071, 0.74, "drum"),
		...[-1, 1].flatMap((side) => {
			const x = side * 0.35;
			const z = side * 0.065;
			return [
				// Três pés de madeira sob cada banco, recolhidos sob a borda da mesa.
				piece("wood", x, 0.116, z - 0.065, 0.035, 0.232, 0.035, "drum"),
				...[-0.056, 0.056].map((offset) =>
					piece(
						"wood",
						x + offset,
						0.116,
						z + 0.038,
						0.035,
						0.232,
						0.035,
						"drum",
					),
				),
				piece("wood", x, 0.224, z, 0.181, 0.031, 0.181, "drum"),
				piece("oak", x, 0.253, z, 0.22, 0.041, 0.22, "drum"),
				piece("wood", 0, 0.529, side * 0.119, 0.638, 0.004, 0.006),
				piece("blue-cloth", side * 0.193, 0.533, z, 0.16, 0.012, 0.252),
				piece("brass", side * 0.193, 0.543, z, 0.149, 0.012, 0.149, "drum"),
				piece("linen", side * 0.193, 0.549, z, 0.129, 0.012, 0.129, "drum"),
				piece(
					"wood",
					side * 0.088,
					0.565,
					side * 0.172,
					0.074,
					0.072,
					0.074,
					"drum",
				),
				piece(
					"brass",
					side * 0.088,
					0.594,
					side * 0.172,
					0.076,
					0.01,
					0.076,
					"drum",
				),
			];
		}),
		...TABLE_CANDLES.flatMap(({ x, z, base, height }) => [
			piece("brass", x, base - 0.009, z, 0.092, 0.021, 0.092, "drum"),
			piece("linen", x, base + height / 2, z, 0.039, height, 0.039, "drum"),
		]),
	],
	dining: [
		...[-0.41, 0.41].flatMap((x) =>
			[-0.189, 0.189].map((z) => piece("wood", x, 0.22, z, 0.08, 0.44, 0.08)),
		),
		...[-0.19, 0.19].map((z) => piece("wood", 0, 0.4, z, 0.88, 0.09, 0.049)),
		// Dois bancos corridos, recolhidos até a borda de colisão da mesa.
		...[-0.292, 0.292].flatMap((z) => [
			...[-0.281, 0.281].map((x) =>
				piece("wood", x, 0.11, z, 0.052, 0.22, 0.12),
			),
			piece("wood", 0, 0.1, z, 0.56, 0.043, 0.035),
			piece("oak", 0, 0.239, z, 0.876, 0.046, 0.144),
			...[-0.281, 0.281].map((x) =>
				piece("brass", x, 0.262, z, 0.022, 0.004, 0.022, "drum"),
			),
		]),
		piece("oak", 0, 0.46, 0, 0.99, 0.088, 0.552),
		...[-0.31, 0.31].flatMap((x) => [
			piece("cloth", x, 0.507, 0, 0.124, 0.012, 0.554),
			...[-0.262, 0.262].map((z) =>
				piece("embroidery", x, 0.514, z, 0.125, 0.004, 0.01),
			),
			...[-0.177, 0.177].flatMap((z) => [
				piece("carved", x, 0.524, z, 0.16, 0.025, 0.16, "drum"),
				piece("linen", x, 0.539, z, 0.117, 0.01, 0.117, "drum"),
				piece("blue-stone", x * 0.61, 0.547, z, 0.069, 0.085, 0.069, "drum"),
			]),
		]),
		piece("blue-stone", 0.2, 0.548, 0.016, 0.13, 0.075, 0.13, "drum"),
		piece("brass", 0.2, 0.585, 0.016, 0.132, 0.015, 0.132, "drum"),
		...DINING_CANDLES.flatMap(({ x, z, base, height }) => [
			piece("brass", x, base - 0.013, z, 0.059, 0.026, 0.059, "drum"),
			piece("linen", x, base + height / 2, z, 0.031, height, 0.031, "drum"),
		]),
	],
	bed: [
		...[-0.268, 0.268].flatMap((x) => [
			piece("wood", x, 0.257, -0.449, 0.074, 0.514, 0.077),
			piece("oak", x, 0.535, -0.449, 0.094, 0.05, 0.092),
			piece("wood", x, 0.139, 0.445, 0.077, 0.278, 0.078),
			piece("oak", x, 0.282, 0.445, 0.092, 0.041, 0.094),
		]),
		piece("wood", 0, 0.185, 0, 0.603, 0.111, 0.944),
		piece("oak", 0, 0.329, -0.45, 0.515, 0.291, 0.069),
		piece("wood", 0, 0.392, -0.411, 0.426, 0.096, 0.017),
		piece("brass", 0, 0.393, -0.399, 0.05, 0.05, 0.01, "slab", Math.PI / 4),
		piece("oak", 0, 0.488, -0.45, 0.529, 0.04, 0.085),
		piece("oak", 0, 0.218, 0.446, 0.514, 0.159, 0.069),
		piece("linen", 0, 0.274, 0, 0.545, 0.094, 0.829),
		piece(
			"linen",
			0,
			0.345,
			-0.287,
			0.428,
			0.132,
			0.207,
			"glass-shape",
			0,
			0.14,
		),
		piece("cloth", 0, 0.335, 0.129, 0.582, 0.05, 0.578),
		piece("linen", 0, 0.365, -0.121, 0.584, 0.029, 0.096),
		...[-0.282, 0.282].map((x) =>
			piece("cloth", x, 0.292, 0.129, 0.026, 0.123, 0.572),
		),
		...[0.199, 0.359].map((z) =>
			piece("embroidery", 0, 0.361, z, 0.571, 0.007, 0.011),
		),
		...[-0.159, 0, 0.159].map((x) =>
			diamondInlay("embroidery", x, 0.362, 0.279, x === 0 ? 0.076 : 0.043),
		),
	],
	"double-bed": [
		...[-0.38, 0.38].flatMap((x) => [
			piece("wood", x, 0.255, -0.44, 0.082, 0.51, 0.09),
			piece("oak", x, 0.525, -0.44, 0.108, 0.052, 0.11),
			piece("wood", x, 0.134, 0.44, 0.082, 0.269, 0.09),
			piece("oak", x, 0.282, 0.44, 0.095, 0.046, 0.098),
		]),
		piece("oak", 0, 0.175, 0, 0.82, 0.138, 0.96),
		piece("oak", 0, 0.346, -0.447, 0.765, 0.312, 0.091),
		piece("wood", 0, 0.401, -0.395, 0.645, 0.102, 0.026),
		piece("brass", 0, 0.406, -0.377, 0.038, 0.038, 0.012, "slab", Math.PI / 4),
		piece("oak", 0, 0.219, 0.444, 0.765, 0.163, 0.068),
		piece("linen", 0, 0.272, 0.004, 0.775, 0.089, 0.87),
		...[-0.185, 0.185].map((x) =>
			piece("linen", x, 0.352, -0.277, 0.323, 0.082, 0.204, "slab", x * 0.12),
		),
		piece("blue-cloth", 0, 0.325, 0.128, 0.786, 0.04, 0.58),
		piece("linen", 0, 0.352, -0.12, 0.79, 0.034, 0.098),
		piece("brass", 0, 0.348, 0.368, 0.752, 0.008, 0.012),
		...[-0.376, 0.376].map((x) =>
			piece("brass", x, 0.348, 0.114, 0.01, 0.008, 0.518),
		),
	],
	hearth: [
		piece("stone", 0, 0.049, 0.05, 0.97, 0.098, 0.67),
		...[-1, 0, 1].map((i) =>
			piece("carved", i * 0.323, 0.102, 0.267, 0.317, 0.044, 0.23),
		),
		piece("stone", 0, 0.377, -0.235, 0.84, 0.646, 0.15),
		...[-1, 1].flatMap((side) => [
			piece("stone", side * 0.345, 0.302, -0.038, 0.157, 0.45, 0.363),
			...[0, 1, 2, 3].map((i) =>
				piece(
					i % 2 === 0 ? "stone" : "carved",
					side * 0.345,
					0.156 + i * 0.101,
					-0.039,
					i % 2 === 0 ? 0.185 : 0.169,
					0.097,
					0.39,
				),
			),
			piece("carved", side * 0.345, 0.127, -0.041, 0.216, 0.061, 0.44),
			piece("carved", side * 0.345, 0.498, -0.041, 0.211, 0.048, 0.42),
			piece("iron", side * 0.178, 0.192, 0.225, 0.018, 0.129, 0.025),
			piece("brass", side * 0.178, 0.264, 0.225, 0.032, 0.023, 0.032, "drum"),
		]),
		piece("stone", 0, 0.565, -0.066, 0.935, 0.112, 0.467),
		...[-2, -1, 0, 1, 2].map((i) =>
			piece("carved", i * 0.185, 0.567, 0.156, 0.181, 0.119, 0.052),
		),
		piece("wood", 0, 0.631, -0.053, 0.954, 0.041, 0.472),
		piece("oak", 0, 0.666, -0.046, 0.99, 0.065, 0.52),
		piece("iron", 0, 0.144, 0.054, 0.49, 0.048, 0.3),
		...[-0.13, 0, 0.13].map((x) =>
			piece(
				"wood",
				x,
				0.18,
				0.069,
				0.079,
				0.297,
				0.079,
				"drum",
				0,
				Math.PI / 2,
			),
		),
	],
	"spell-lectern": [
		piece("wood", 0, 0.042, 0, 0.74, 0.084, 0.49),
		piece("oak", 0, 0.295, -0.03, 0.23, 0.43, 0.23),
		piece("brass", 0, 0.475, -0.03, 0.25, 0.045, 0.25),
		piece("oak", 0, 0.567, 0, 0.8, 0.076, 0.53, "slab", 0, 0.35),
		piece("wood", 0, 0.519, 0.253, 0.79, 0.06, 0.06),
		piece("cloth", 0, 0.614, 0, 0.56, 0.036, 0.36, "slab", 0, 0.35),
		...[-1, 1].flatMap((side) => [
			piece(
				"linen",
				side * 0.133,
				0.638,
				0,
				0.257,
				0.035,
				0.335,
				"slab",
				-side * 0.05,
				0.35,
			),
			...[-0.099, -0.036, 0.028, 0.09].map((z) =>
				piece(
					"carved",
					side * 0.134,
					0.656 - z * 0.35,
					z,
					0.172,
					0.008,
					0.009,
					"slab",
					0,
					0.35,
				),
			),
		]),
	],
	"potion-jars": [
		piece("oak", 0, 0.038, 0, 0.97, 0.076, 0.58),
		...(
			[
				[-0.27, 0.045, "teal-glass", 1.02],
				[0.015, -0.072, "amethyst", 1.38],
				[0.27, 0.075, "amber-glass", 0.86],
			] as const
		).flatMap(([x, z, finish, scale]) => [
			piece(
				finish,
				x,
				0.078 + 0.098 * scale,
				z,
				0.225,
				0.2 * scale,
				0.225,
				"glass-shape",
			),
			piece(
				finish,
				x,
				0.076 + 0.191 * scale,
				z,
				0.093,
				0.093 * scale,
				0.093,
				"drum",
			),
			piece("brass", x, 0.076 + 0.243 * scale, z, 0.104, 0.021, 0.104, "drum"),
			piece("wood", x, 0.076 + 0.273 * scale, z, 0.075, 0.043, 0.075, "drum"),
		]),
	],
	"star-compass": [
		piece("stone", 0, 0.04, 0, 0.68, 0.08, 0.68, "drum"),
		piece("oak", 0, 0.218, 0, 0.28, 0.28, 0.28, "drum"),
		piece("iron", 0, 0.37, 0, 0.96, 0.08, 0.96, "drum"),
		piece("blue-stone", 0, 0.418, 0, 0.81, 0.029, 0.81, "drum"),
		piece("brass", 0, 0.446, 0, 0.96, 0.08, 0.96, "ring"),
		piece("brass", 0, 0.452, 0, 0.37, 0.035, 0.37, "ring"),
		piece("brass", 0, 0.453, 0, 0.065, 0.026, 0.68),
		piece("brass", 0, 0.453, 0, 0.68, 0.026, 0.065),
		piece("amethyst", 0, 0.48, 0, 0.095, 0.085, 0.095, "rock"),
	],
	"scrying-orb": [
		piece("marble", 0, 0.048, 0, 0.79, 0.096, 0.79, "drum"),
		piece("stone", 0, 0.22, 0, 0.42, 0.25, 0.42, "drum"),
		piece("brass", 0, 0.348, 0, 0.58, 0.065, 0.58, "drum"),
		piece("iron", 0, 0.428, 0, 0.75, 0.09, 0.75, "ring"),
		...[-0.25, 0.25].flatMap((x) => [
			piece(
				"brass",
				x,
				0.464,
				0,
				0.105,
				0.23,
				0.105,
				"drum",
				-Math.sign(x) * 0.22,
			),
			piece("brass", x * 0.85, 0.554, 0, 0.13, 0.08, 0.13, "glass-shape"),
		]),
	],
	"arcane-machine": [
		piece("stone", 0, 0.06, 0, 0.99, 0.12, 0.79),
		piece("iron", 0, 0.168, 0, 0.88, 0.08, 0.64, "drum"),
		piece("brass", 0, 0.236, 0, 0.72, 0.088, 0.59, "drum"),
		piece("iron", 0, 0.327, 0, 0.5, 0.15, 0.45, "drum"),
		piece("brass", 0, 0.608, 0, 0.79, 0.72, 0.79, "ring", 0.15, 1.32),
		piece("brass", 0, 0.61, 0, 0.65, 0.6, 0.52, "ring", 0.48, 0.43),
		...[-0.36, 0.36].flatMap((x) => [
			piece("iron", x, 0.386, 0, 0.105, 0.51, 0.13, "drum"),
			piece("brass", x, 0.601, 0, 0.141, 0.09, 0.14, "drum"),
			piece("amethyst", x, 0.677, 0, 0.105, 0.13, 0.105, "rock"),
		]),
	],
	workbench: [
		...[-0.37, 0.37].flatMap((x) =>
			[-0.2, 0.2].map((z) => piece("wood", x, 0.185, z, 0.105, 0.37, 0.115)),
		),
		piece("oak", 0, 0.397, 0, 0.99, 0.09, 0.57),
		piece("wood", 0, 0.164, 0.2, 0.76, 0.08, 0.09),
		piece("iron", -0.24, 0.461, 0.085, 0.19, 0.05, 0.065),
		piece("wood", -0.31, 0.459, 0, 0.045, 0.034, 0.21),
		piece("cloth", 0.23, 0.453, -0.06, 0.22, 0.023, 0.29),
	],
};

// Lid coordinates share the chest's local axes. The hinge sits along its back edge.
const chestHinge = new THREE.Matrix4().makeTranslation(0, 0.32, -0.3);
const inverseHinge = chestHinge.clone().invert();
const chestLid = [
	piece("oak", 0, 0.36, 0, 0.99, 0.107, 0.63),
	piece("oak", 0, 0.435, 0, 0.93, 0.078, 0.49),
	...[-0.31, 0.31].map((x) => piece("iron", x, 0.463, 0, 0.06, 0.045, 0.49)),
	piece("brass", 0, 0.35, 0.327, 0.12, 0.08, 0.028),
];

type FurnitureBatch = {
	geometry: THREE.BufferGeometry;
	material: THREE.Material;
	instances: { matrix: THREE.Matrix4; finish: Finish }[];
	dynamic: boolean;
	mesh?: THREE.InstancedMesh;
};

type LidPart = { batch: FurnitureBatch; index: number; local: THREE.Matrix4 };
type Chest = {
	key: string;
	anchor: THREE.Matrix4;
	lid: LidPart[];
	progress: number;
};

function furniturePointKey({ x, y }: WallPoint) {
	return `${x.toFixed(5)},${y.toFixed(5)}`;
}

function awningGeometry() {
	const geometry = new THREE.PlaneGeometry(1, 1, 1, 8).rotateX(-Math.PI / 2);
	const positions = geometry.getAttribute("position");
	for (let vertex = 0; vertex < positions.count; vertex++) {
		const depth = positions.getZ(vertex);
		positions.setY(vertex, -depth * 0.6 - 0.34 * (1 - depth * depth * 4));
	}
	geometry.computeVertexNormals();
	return geometry;
}

export function mountStudioFurniture(
	scene: THREE.Scene,
	items: readonly StudioFurniture[],
	project: (point: WallPoint) => THREE.Vector3,
	worldScale: number,
) {
	const staticItems = items.filter(
		(item): item is StudioFurniture & { kind: keyof typeof models } =>
			item.kind !== "boat" &&
			item.kind !== "crypt-bell" &&
			item.kind !== "slate-roof" &&
			item.kind !== "stone-bridge",
	);
	const geometries = {
		awning: awningGeometry(),
		slab: new RoundedBoxGeometry(1, 1, 1, 1, 0.04),
		drum: new THREE.CylinderGeometry(0.48, 0.5, 1, 12),
		rock: new THREE.DodecahedronGeometry(0.62),
		ring: new THREE.TorusGeometry(0.45, 0.045, 8, 24).rotateX(-Math.PI / 2),
		"glass-shape": new THREE.SphereGeometry(0.5, 14, 10),
	};
	const stoneGrain = studioInteriorGrain("stone");
	const woodGrain = studioInteriorGrain("wood");
	const materials = {
		stone: new THREE.MeshStandardMaterial({
			map: stoneGrain,
			bumpMap: stoneGrain,
			bumpScale: 0.035,
			roughness: 0.95,
		}),
		wood: new THREE.MeshStandardMaterial({
			map: woodGrain,
			bumpMap: woodGrain,
			bumpScale: 0.021,
			roughness: 0.83,
		}),
		soft: new THREE.MeshStandardMaterial({ roughness: 0.97 }),
		metal: new THREE.MeshStandardMaterial({ roughness: 0.46, metalness: 0.52 }),
		glass: new THREE.MeshStandardMaterial({ roughness: 0.23, metalness: 0.14 }),
	};
	const contact = new THREE.InstancedMesh(
		new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
		new THREE.MeshBasicMaterial({
			map: studioContactShadow("furniture"),
			color: "hsl(225, 22%, 7%)",
			opacity: 0.63,
			transparent: true,
			depthWrite: false,
			toneMapped: false,
		}),
		staticItems.length,
	);
	contact.name = "studio-furniture-contact";
	scene.add(contact);
	const rugCount = staticItems.filter(({ kind }) => kind === "rug").length;
	const rugs = rugCount
		? new THREE.InstancedMesh(
				new THREE.PlaneGeometry(0.5, 1).rotateX(-Math.PI / 2),
				new THREE.MeshStandardMaterial({
					map: createStudioRunnerTexture(),
					alphaTest: 0.45,
					roughness: 1,
				}),
				rugCount,
			)
		: undefined;
	if (rugs) {
		rugs.name = "studio-woven-rugs";
		rugs.receiveShadow = true;
		rugs.raycast = () => {};
		scene.add(rugs);
	}
	let rugIndex = 0;
	const batches = new Map<string, FurnitureBatch>();
	const chests: Chest[] = [];
	const movingLids = new Map<
		Chest,
		{ from: number; to: number; started: number }
	>();
	const anchor = new THREE.Object3D();
	const part = new THREE.Object3D();
	const rotation = new THREE.Matrix4();
	const world = new THREE.Matrix4();
	const scratch = new THREE.Matrix4();

	function addPart(
		{ form, finish, at, size, roll, pitch }: Part,
		dynamic: boolean,
	): LidPart {
		const material =
			finish === "iron" || finish === "brass"
				? "metal"
				: stoneFinishes.has(finish)
					? "stone"
					: finish === "oak" || finish === "wood"
						? "wood"
						: finish === "amethyst" ||
								finish === "teal-glass" ||
								finish === "amber-glass"
							? "glass"
							: "soft";
		const key = `${form}-${material}-${dynamic ? "lid" : "fixed"}`;
		let batch = batches.get(key);
		if (!batch) {
			batch = {
				geometry: geometries[form],
				material: materials[material],
				instances: [],
				dynamic,
			};
			batches.set(key, batch);
		}
		part.position.set(...at);
		part.scale.set(...size);
		part.rotation.set(pitch, 0, roll);
		part.updateMatrix();
		const index = batch.instances.length;
		batch.instances.push({
			matrix: new THREE.Matrix4().multiplyMatrices(anchor.matrix, part.matrix),
			finish,
		});
		return { batch, index, local: dynamic ? part.matrix.clone() : part.matrix };
	}

	for (const [index, item] of staticItems.entries()) {
		anchor.position.copy(project(item.point));
		anchor.rotation.y = -THREE.MathUtils.degToRad(item.angle);
		anchor.scale.setScalar(item.size * worldScale);
		anchor.updateMatrix();
		const footprint = item.size * worldScale;
		part.position.copy(anchor.position).setY(0.022);
		part.rotation.set(0, anchor.rotation.y, 0);
		part.scale.set(
			footprint *
				(item.kind === "rug"
					? 0.66
					: item.kind === "sarcophagus"
						? 0.85
						: 1.28),
			1,
			footprint * (item.kind === "sarcophagus" ? 1.34 : 1.02),
		);
		part.updateMatrix();
		contact.setMatrixAt(index, part.matrix);
		if (item.kind === "rug" && rugs) {
			part.position.y = 0.024;
			part.scale.setScalar(footprint);
			part.updateMatrix();
			rugs.setMatrixAt(rugIndex++, part.matrix);
			continue;
		}
		part.rotation.y = 0;
		for (const shape of models[item.kind]) addPart(shape, false);
		if (item.kind === "chest") {
			chests.push({
				key: furniturePointKey(item.point),
				anchor: anchor.matrix.clone(),
				lid: chestLid.map((shape) => addPart(shape, true)),
				progress: 0,
			});
		}
	}

	for (const batch of batches.values()) {
		const { geometry, material, instances, dynamic } = batch;
		const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
		const color = new THREE.Color();
		instances.forEach(({ matrix, finish }, index) => {
			mesh.setMatrixAt(index, matrix);
			mesh.setColorAt(index, color.set(palette[finish]));
		});
		mesh.castShadow = mesh.receiveShadow = true;
		if (geometry === geometries.awning) mesh.name = "studio-market-awnings";
		if (dynamic) {
			mesh.name = "studio-chest-lids";
			mesh.frustumCulled = false;
			mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		}
		scene.add(mesh);
		batch.mesh = mesh;
	}

	function pose(chest: Chest, progress: number) {
		chest.progress = progress;
		rotation.makeRotationX(-Math.PI * 0.55 * progress);
		world
			.copy(chest.anchor)
			.multiply(chestHinge)
			.multiply(rotation)
			.multiply(inverseHinge);
		for (const { batch, index, local } of chest.lid) {
			if (!batch.mesh) continue;
			batch.mesh.setMatrixAt(index, scratch.multiplyMatrices(world, local));
			batch.mesh.instanceMatrix.needsUpdate = true;
		}
	}

	return {
		setOpenChests(
			points: readonly WallPoint[],
			time: number,
			animate: boolean,
		) {
			const open = new Set(points.map(furniturePointKey));
			let moved = false;
			for (const chest of chests) {
				const target = open.has(chest.key) ? 1 : 0;
				if ((movingLids.get(chest)?.to ?? chest.progress) === target) continue;
				if (animate)
					movingLids.set(chest, {
						from: chest.progress,
						to: target,
						started: time,
					});
				else {
					movingLids.delete(chest);
					pose(chest, target);
					moved = true;
				}
			}
			return moved;
		},
		tick(time: number) {
			if (!movingLids.size) return false;
			for (const [chest, { from, to, started }] of movingLids) {
				const progress = THREE.MathUtils.clamp((time - started) / 190, 0, 1);
				pose(
					chest,
					THREE.MathUtils.lerp(
						from,
						to,
						THREE.MathUtils.smoothstep(progress, 0, 1),
					),
				);
				if (progress === 1) movingLids.delete(chest);
			}
			return true;
		},
		get animating() {
			return movingLids.size > 0;
		},
		dispose() {
			rugs?.removeFromParent();
			rugs?.material.map?.dispose();
			rugs?.material.dispose();
			rugs?.geometry.dispose();
			rugs?.dispose();
			contact.removeFromParent();
			contact.geometry.dispose();
			contact.material.map?.dispose();
			contact.material.dispose();
			contact.dispose();
			stoneGrain.dispose();
			woodGrain.dispose();
			for (const { mesh } of batches.values()) {
				mesh?.removeFromParent();
				mesh?.dispose();
			}
			for (const resource of [
				...Object.values(geometries),
				...Object.values(materials),
			]) {
				resource.dispose();
			}
		},
	};
}
