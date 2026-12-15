import * as THREE from "three";
import type { HeroFigure, HeroPaint } from "./studio-hero-sculpt";
import type { Point, SculptTools } from "./studio-sculpt";

type Section = [
	x: number,
	y: number,
	z: number,
	halfWidth: number,
	radius: number,
];
// Medidas em milésimos da peça. O perfil começa e termina num ponto.
// As seções de Z desenham a abertura do capuz e a curva da crista.
export function sculptHeroHead(
	figure: HeroFigure,
	{ part, gem, limb }: SculptTools,
	{ cloth, folds, accent, trim, steel }: HeroPaint,
) {
	const dark = "hsl(234, 28%, 10%)";
	const pale = "hsl(42, 54%, 81%)";
	const unit = ([x, y, z]: Point): Point => [x / 1000, y / 1000, z / 1000];
	function facet(tint: string, center: Point, size: Point, rotation?: Point) {
		gem(tint, unit(center), unit(size), rotation);
	}
	function thread(tint: string, from: Point, to: Point, r: number, end = r) {
		limb(tint, unit(from), unit(to), r / 1000, end / 1000, 0, 5);
	}
	function profile(
		tint: string,
		axis: "y" | "z",
		sections: Section[],
		sides = 12,
		bend?: (x: number, y: number, z: number) => Point,
	) {
		const form = new THREE.SphereGeometry(1, sides, sections.length - 1);
		const points = form.getAttribute("position");
		sections.forEach(([cx, cy, cz, width, radius], row) => {
			for (let i = 0; i <= sides; i++) {
				const a = (2 * Math.PI * i) / sides;
				const x = cx + Math.sin(a) * width;
				const depth = Math.cos(a) * radius;
				const y = axis === "y" ? cy : cy - depth;
				const z = axis === "y" ? cz + depth : cz;
				const vertex = bend ? bend(x, y, z) : [x, y, z];
				points.setXYZ(row * (sides + 1) + i, vertex[0], vertex[1], vertex[2]);
			}
		});
		const facets = form.toNonIndexed();
		form.dispose();
		facets.computeVertexNormals();
		part(facets, tint, [0, 0, 0], [0.001, 0.001, 0.001]);
	}

	if (figure === "guard") {
		// A viseira escura fica entre a calota e as placas de proteção.
		profile(folds, "y", [
			[0, 715, 7, 0, 0],
			[0, 664, 9, 88, 83],
			[0, 617, 12, 93, 101],
			[0, 551, 8, 76, 83],
			[0, 523, 6, 56, 61],
			[0, 520, 6, 0, 0],
		]);
		profile(steel, "y", [
			[0, 730, 0, 0, 0],
			[0, 720, 0, 47, 50],
			[0, 692, 2, 81, 80],
			[0, 652, 7, 94, 94],
			[0, 638, 8, 97, 103],
			[0, 637, 7, 0, 0],
		]);
		const brow = (x: number, y: number, z: number): Point => [
			x,
			y - 0.18 * Math.max(0, z - 35),
			z,
		];
		profile(
			trim,
			"y",
			[
				[0, 660, 5, 0, 0],
				[0, 656, 7, 97, 101],
				[0, 646, 9, 102, 111],
				[0, 639, 10, 102, 114],
				[0, 637, 7, 0, 0],
			],
			16,
			brow,
		);
		profile(
			dark,
			"y",
			[
				[0, 645, 7, 0, 0],
				[0, 642, 11, 98, 106],
				[0, 606, 15, 94, 103],
				[0, 596, 7, 0, 0],
			],
			16,
			brow,
		);
		profile(
			steel,
			"y",
			[
				[0, 621, 5, 0, 0],
				[0, 614, 14, 99, 108],
				[0, 587, 24, 98, 107],
				[0, 550, 22, 84, 91],
				[0, 535, 10, 59, 68],
				[0, 532, 10, 0, 0],
			],
			16,
			brow,
		);
		facet(trim, [0, 619, 122], [12, 54, 12], [-0.09, 0, 0]);
		for (const side of [-1, 1]) {
			facet(
				pale,
				[side * 34, 620, 113],
				[20, 4, 6],
				[0, side * 0.36, side * 0.16],
			);
			for (const x of [25, 42, 57]) {
				facet(
					folds,
					[side * x, 580, 133 - (x * x) / 160],
					[4, 15, 5],
					[0, 0, side * 0.12],
				);
			}
			facet(trim, [side * 97, 638, 0], [12, 32, 27]);
			facet(accent, [side * 106, 638, 0], [7, 17, 16]);
		}
		profile(
			trim,
			"z",
			[
				[0, 658, 95, 0, 0],
				[0, 683, 75, 13, 20],
				[0, 720, 39, 19, 29],
				[0, 733, 0, 20, 20],
				[0, 719, -47, 17, 21],
				[0, 669, -86, 0, 0],
			],
			8,
		);
		const plume: Section[] = [
			[0, 734, 47, 0, 0],
			[0, 773, 28, 25, 36],
			[0, 785, -23, 40, 47],
			[0, 778, -76, 37, 39],
			[0, 747, -126, 32, 31],
			[-5, 698, -163, 25, 28],
			[-20, 626, -174, 14, 22],
			[-49, 567, -160, 0, 0],
		];
		profile(accent, "z", plume, 10);
		for (const side of [-1, 1]) {
			profile(
				side > 0 ? "hsl(12, 76%, 58%)" : "hsl(351, 68%, 32%)",
				"z",
				plume.map(([x, y, z, w, r]) => [
					x + side * w * 0.85,
					y + 0.24 * r,
					z,
					w * 0.27,
					r * 0.63,
				]),
				6,
			);
		}
		return;
	}

	const traveler = figure === "traveler";
	const archer = figure === "scout";
	const hair = traveler
		? "hsl(18, 42%, 21%)"
		: archer
			? "hsl(15, 48%, 25%)"
			: "hsl(259, 18%, 76%)";
	const skin = traveler
		? "hsl(22, 54%, 58%)"
		: archer
			? "hsl(26, 52%, 65%)"
			: "hsl(17, 45%, 49%)";
	// Maçãs do rosto, linha das órbitas e maxilar têm amplitudes distintas.
	profile(skin, "y", [
		[0, 701, 7, 0, 0],
		[0, 678, 11, 53, 56],
		[0, 640, 19, 63, 74],
		[0, 618, 18, 62, 72],
		[0, 603, 24, 59, 67],
		[0, 574, 30, 50, 57],
		[0, 556, 48, 29, 38],
		[0, 549, 60, 0, 0],
	]);
	facet(skin, [0, 606, 91], [13, 24, 15], [-0.34, 0, 0]);
	facet("hsl(5, 46%, 27%)", [0, 577, 88], [16, 3, 3]);
	for (const side of [-1, 1]) {
		const tilt: Point = [0, side * 0.46, side * 0.11];
		facet(dark, [side * 28, 619, 84], [21, 9, 7], tilt);
		facet(traveler ? pale : accent, [side * 26, 619, 90], [6, 4, 3], tilt);
		facet(
			traveler ? hair : dark,
			[side * 29, 633, 86],
			[25, 6, 6],
			[0, side * 0.44, side * 0.21],
		);
	}

	if (traveler) {
		profile(hair, "y", [
			[0, 704, 0, 0, 0],
			[0, 679, 1, 83, 78],
			[0, 630, -7, 78, 61],
			[0, 558, -19, 74, 63],
			[0, 531, -26, 0, 0],
		]);
		profile(
			hair,
			"y",
			[
				[0, 605, 23, 0, 0],
				[0, 593, 23, 62, 58],
				[0, 574, 42, 62, 58],
				[0, 548, 59, 44, 48],
				[-8, 520, 73, 0, 0],
			],
			10,
		);
		for (const side of [-1, 1]) {
			facet(hair, [side * 56, 600, 60], [16, 50, 18], [-0.22, side * 0.29, 0]);
			facet(
				"hsl(26, 49%, 29%)",
				[side * 22, 583, 98],
				[29, 9, 10],
				[0, side * 0.33, -side * 0.41],
			);
			facet(hair, [side * 71, 582, -13], [18, 57, 47], [0.36, 0, side * 0.21]);
		}
		// Uma aba levantada de um lado deixa a pena aparecer na vista de cima.
		const brim = (x: number, y: number, z: number): Point => [
			x,
			y + 0.13 * x + 0.00063 * x * x - 0.00024 * z * z,
			z,
		];
		profile(
			folds,
			"y",
			[
				[0, 688, 0, 0, 0],
				[0, 687, 0, 112, 104],
				[0, 676, -2, 191, 164],
				[0, 665, -2, 191, 164],
				[0, 678, 0, 104, 96],
				[0, 678, 0, 0, 0],
			],
			20,
			brim,
		);
		profile(
			cloth,
			"y",
			[
				[-18, 770, -11, 0, 0],
				[-14, 788, -12, 64, 64],
				[-9, 776, -8, 83, 80],
				[0, 697, 0, 99, 92],
				[0, 669, 0, 117, 107],
				[0, 665, 0, 0, 0],
			],
			14,
		);
		profile(
			accent,
			"y",
			[
				[0, 716, 0, 0, 0],
				[0, 714, 0, 102, 97],
				[0, 690, 0, 110, 104],
				[0, 688, 0, 0, 0],
			],
			14,
			(x, y, z) => [x, y + 0.12 * x, z],
		);
		profile(
			pale,
			"z",
			[
				[87, 718, 55, 0, 0],
				[117, 764, 20, 15, 32],
				[148, 797, -31, 17, 34],
				[162, 809, -87, 12, 26],
				[154, 805, -121, 7, 15],
				[143, 780, -153, 0, 0],
			],
			8,
		);
		thread(trim, [89, 710, 58], [148, 798, -27], 5, 3);
		thread(trim, [148, 798, -27], [154, 809, -116], 3, 1);
		facet(trim, [90, 719, 64], [20, 24, 16]);
		facet(folds, [94, 720, 73], [12, 17, 10]);
		return;
	}

	// O interior do capuz mantém a moldura do rosto mesmo sob luz direta.
	profile(dark, "z", [
		[0, 618, 42, 0, 0],
		[0, 618, 62, 79, 91],
		[0, 618, -20, 86, 86],
		[0, 618, -92, 0, 0],
	]);
	const peak: Section[] = archer
		? [
				[-4, 634, -61, 76, 93],
				[-14, 628, -102, 56, 73],
				[-48, 589, -143, 27, 37],
				[-71, 547, -155, 0, 0],
			]
		: [
				[0, 678, -66, 78, 98],
				[0, 737, -109, 47, 63],
				[0, 785, -126, 23, 30],
				[0, 837, -115, 0, 0],
			];
	const cowl = (x: number, y: number, z: number): Point => {
		const crest = Math.max(0, 1 - Math.abs(x) / 90) * Math.max(0, y - 635);
		const edge = Math.min(1, Math.max(0, z / 80));
		return [
			x,
			y + edge * crest * (archer ? 0.13 : 0.2),
			z + edge * (0.19 * (y - 622) + crest * 0.1),
		];
	};
	profile(
		cloth,
		"z",
		[
			[0, 621, 0, 0, 0],
			[0, 624, 62, 62, 73],
			[0, 624, 89, 75, 83],
			[0, 624, 87, 88, 97],
			[0, 625, 39, 100, 108],
			[0, 636, -8, 104, 112],
			...peak,
		],
		16,
		cowl,
	);
	profile(
		archer ? folds : trim,
		"z",
		[
			[0, 621, 46, 0, 0],
			[0, 624, 92, 74, 83],
			[0, 624, 91, 83, 91],
			[0, 624, 82, 85, 92],
			[0, 621, 8, 0, 0],
		],
		16,
		cowl,
	);
	for (const side of [-1, 1]) {
		facet(hair, [side * 56, 600, 69], [13, 62, 17], [-0.18, 0, side * 0.06]);
		facet(hair, [side * 44, 651, 79], [17, 40, 15], [-0.32, 0, side * 0.55]);
	}
	if (archer) {
		const wrap = (x: number, y: number, z: number): Point => [
			x,
			y + 0.18 * x + 0.31 * Math.max(z - 51, 0),
			z,
		];
		profile(
			folds,
			"y",
			[
				[0, 590, 0, 0, 0],
				[0, 584, 19, 76, 91],
				[0, 556, 22, 87, 95],
				[0, 536, 11, 83, 86],
				[0, 535, 11, 0, 0],
			],
			12,
			wrap,
		);
		profile(
			cloth,
			"y",
			[
				[0, 565, 23, 0, 0],
				[0, 555, 22, 94, 94],
				[0, 543, 17, 87, 102],
				[0, 537, 10, 0, 0],
			],
			12,
			(x, y, z) => [x, y - 0.17 * x + Math.max(z, 0) * 0.07, z],
		);
		facet(trim, [-78, 552, 75], [22, 28, 15], [-0.5, -0.26, -0.15]);
		facet(accent, [-81, 559, 85], [11, 18, 10]);
		facet(trim, [65, 676, 87], [13, 16, 12]);
		// A pena de cobre repousa sobre a curva do capuz.
		profile(
			accent,
			"z",
			[
				[67, 678, 85, 0, 0],
				[78, 701, 58, 10, 12],
				[89, 715, 10, 17, 17],
				[86, 714, -36, 12, 14],
				[69, 694, -96, 0, 0],
			],
			8,
		);
		thread(trim, [67, 677, 88], [94, 715, 2], 4, 3);
		thread(trim, [94, 715, 2], [71, 700, -88], 3, 1);
	} else {
		for (const side of [-1, 1]) {
			thread(trim, [0, 677, 114], [side * 54, 695, 111], 7, 5);
			thread(trim, [side * 54, 695, 111], [side * 92, 664, 59], 5, 4);
			facet(trim, [side * 56, 552, 78], [10, 24, 10]);
		}
		facet(trim, [0, 692, 115], [32, 42, 13]);
		facet(accent, [0, 692, 127], [22, 32, 11]);
		facet(pale, [5, 704, 135], [7, 10, 4]);
	}
}
