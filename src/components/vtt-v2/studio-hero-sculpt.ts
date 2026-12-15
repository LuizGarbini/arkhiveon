import * as THREE from "three";
import type { HERO_FIGURES } from "@/lib/vtt/token-figure";
import {
	BOOT_DEPTH,
	bootCenter,
	LEFT_ELBOW,
	LEFT_KNEE,
	RIGHT_ELBOW,
	RIGHT_KNEE,
	SOLE_HEIGHT,
} from "./studio-figure-rig";
import { tailor } from "./studio-hero-cloth";
import { equipHero } from "./studio-hero-gear";
import { sculptHeroHead } from "./studio-hero-head";
import type { SculptTools } from "./studio-sculpt";

export type HeroFigure = (typeof HERO_FIGURES)[number]["id"];
export type HeroPaint = Record<
	"cloth" | "folds" | "accent" | "trim" | "leather" | "steel" | "shade",
	string
>;
const leather = "hsl(22, 42%, 24%)";
const shade = "hsl(227, 22%, 14%)";
const steel = "hsl(205, 22%, 63%)";
const trim = "hsl(38, 63%, 59%)";

const dyes = {
	traveler: ["hsl(216, 56%, 42%)", "hsl(222, 44%, 23%)", "hsl(20, 72%, 49%)"],
	scout: ["hsl(165, 53%, 34%)", "hsl(178, 45%, 16%)", "hsl(39, 68%, 57%)"],
	guard: ["hsl(211, 24%, 42%)", "hsl(220, 30%, 19%)", "hsl(353, 66%, 39%)"],
	mystic: ["hsl(269, 49%, 43%)", "hsl(254, 52%, 22%)", "hsl(173, 77%, 63%)"],
} satisfies Record<HeroFigure, [string, string, string]>;

export function sculptHero(figure: HeroFigure, tools: SculptTools) {
	const { part, gem, limb } = tools;
	const { profile, cloak, strap } = tailor(tools);
	const [cloth, folds, accent] = dyes[figure];
	const guard = figure === "guard",
		mage = figure === "mystic",
		scout = figure === "scout";
	const colors = { cloth, folds, accent, steel, trim, leather, shade };

	// Uma perna de apoio e outra avançada, com a sola tocando a base.
	for (const sign of [-1, 1]) {
		const leg = sign < 0 ? 1 : 2;
		const knee = sign < 0 ? LEFT_KNEE : RIGHT_KNEE;
		const foot = sign * (guard ? 0.102 : 0.087);
		const x = sign * 0.073,
			z = bootCenter(figure, sign) - 0.03;
		if (mage) continue;
		profile(
			folds,
			[
				[0.11, 0.042, 0.043, foot, z],
				[0.183, 0.048, 0.052, sign * 0.084, z + 0.013],
				[0.253, 0.061, 0.06, x, z * 0.45],
				[0.327, 0.057, 0.059, x, 0],
			],
			leg,
			8,
		);
		profile(
			guard ? cloth : leather,
			[
				[SOLE_HEIGHT, 0.046, BOOT_DEPTH, foot, bootCenter(figure, sign)],
				[0.034, 0.05, 0.083, foot, z + 0.03],
				[0.058, 0.04, 0.06, foot, z + 0.009],
				[0.088, 0.038, 0.041, foot, z],
				[0.15, 0.055, 0.05, sign * 0.086, z + 0.005],
			],
			knee,
			8,
		);
		limb(
			guard ? trim : "hsl(23, 38%, 39%)",
			[sign * 0.086, 0.134, z],
			[sign * 0.086, 0.158, z],
			0.054,
			0.058,
			knee,
			8,
		);
		if (!guard)
			limb(
				"hsl(30, 27%, 22%)",
				[foot, 0.045, z],
				[foot, 0.058, z],
				0.046,
				0.045,
				knee,
				8,
			);
		if (guard)
			gem(
				steel,
				[sign * 0.086, 0.16, z + 0.038],
				[0.055, 0.068, 0.037],
				[0.22, 0.2, 0],
				knee,
			);
	}

	if (mage) {
		profile(
			folds,
			[
				[0.011, 0.193, 0.157, 0, -0.017],
				[0.077, 0.18, 0.152, 0, -0.012],
				[0.196, 0.139, 0.125],
				[0.295, 0.113, 0.093],
				[0.333, 0.086, 0.073],
			],
			0,
			24,
			0.091,
		);
		for (const sign of [-1, 1]) {
			strap(
				cloth,
				[
					[sign * 0.078, 0.032, 0.151],
					[sign * 0.061, 0.13, 0.146],
					[sign * 0.043, 0.23, 0.122],
					[sign * 0.029, 0.316, 0.1],
				],
				0.086,
			);
			strap(
				trim,
				[
					[sign * 0.045, 0.032, 0.154],
					[sign * 0.03, 0.13, 0.15],
					[sign * 0.018, 0.23, 0.128],
					[sign * 0.008, 0.316, 0.104],
				],
				0.009,
			);
		}
		gem(accent, [0, 0.19, 0.139], [0.025, 0.047, 0.017]);
	} else {
		profile(
			guard ? folds : cloth,
			[
				[0.214, 0.153, 0.124, 0, -0.009],
				[0.245, 0.148, 0.12],
				[0.311, 0.107, 0.091],
				[0.342, 0.1, 0.087],
			],
			0,
			18,
			0.06,
		);
		if (guard) {
			profile(
				accent,
				[
					[0.081, 0.01, 0.006, 0, 0.152],
					[0.124, 0.049, 0.009, 0, 0.153],
					[0.235, 0.065, 0.014, 0, 0.127],
					[0.31, 0.052, 0.014, 0, 0.098],
				],
				0,
				6,
			);
			gem(trim, [0, 0.148, 0.168], [0.026, 0.035, 0.008]);
		}
	}

	// Leve inclinação para frente, flancos estreitos e gola alta.
	profile(
		guard ? steel : cloth,
		[
			[0.292, 0.105, 0.085],
			[0.343, 0.094, 0.08],
			[0.401, guard ? 0.13 : 0.113, 0.088],
			[0.464, guard ? 0.151 : 0.128, guard ? 0.11 : 0.096, 0, 0.009],
			[0.5, 0.123, 0.085, 0, 0.012],
			[0.531, 0.055, 0.052, 0, 0.011],
		],
		0,
		12,
	);
	if (guard) {
		profile(
			cloth,
			[
				[0.333, 0.097, 0.086],
				[0.37, 0.116, 0.095],
				[0.397, 0.126, 0.095],
			],
			0,
			10,
		);
		for (const sign of [-1, 1]) {
			strap(
				trim,
				[
					[0, 0.386, 0.103],
					[sign * 0.041, 0.453, 0.125],
					[sign * 0.094, 0.498, 0.076],
				],
				0.014,
			);
		}
	} else if (!mage) {
		const sign = scout ? 1 : -1;
		strap(
			leather,
			[
				[-sign * 0.094, 0.301, 0.063],
				[-sign * 0.073, 0.357, 0.085],
				[0, 0.425, 0.108],
				[sign * 0.076, 0.492, 0.097],
				[sign * 0.093, 0.51, 0.048],
			],
			0.045,
		);
		gem(trim, [sign * 0.058, 0.483, 0.11], [0.024, 0.028, 0.01]);
	} else {
		for (const sign of [-1, 1])
			strap(
				trim,
				[
					[sign * 0.029, 0.302, 0.099],
					[sign * 0.041, 0.423, 0.109],
					[sign * 0.085, 0.508, 0.081],
				],
				0.011,
			);
	}
	profile(
		leather,
		[
			[0.291, 0.116, 0.102],
			[0.303, 0.122, 0.109],
			[0.334, 0.112, 0.097],
			[0.339, 0.104, 0.091],
		],
		0,
		12,
	);
	part(new THREE.BoxGeometry(), trim, [0, 0.314, 0.106], [0.058, 0.043, 0.017]);
	gem(guard ? accent : folds, [0, 0.315, 0.118], [0.018, 0.016, 0.008]);
	cloak(
		guard ? accent : cloth,
		guard ? trim : accent,
		mage ? 0.485 : scout ? 0.309 : 0.403,
		scout ? -0.065 : guard ? 0.018 : 0.047,
	);

	// O cotovelo recua para manter as mãos no ponto de lançamento.
	for (const side of [-1, 1]) {
		const arm = side < 0 ? 3 : 4;
		const elbow = side < 0 ? LEFT_ELBOW : RIGHT_ELBOW;
		const x = side * 0.151;
		const shoulder = guard ? 0.082 : mage ? 0.067 : 0.059;
		limb(
			folds,
			[x, 0.474, 0.014],
			[side * 0.178, 0.374, -0.02],
			0.055,
			0.039,
			arm,
		);
		limb(
			mage || guard ? cloth : leather,
			[side * 0.178, 0.374, -0.02],
			[side * 0.178, 0.332, 0.089],
			mage ? 0.039 : 0.05,
			mage ? 0.074 : 0.032,
			elbow,
			9,
		);
		limb(
			guard ? trim : mage ? accent : "hsl(32, 49%, 45%)",
			[side * 0.178, 0.343, 0.059],
			[side * 0.178, 0.338, 0.076],
			mage ? 0.068 : 0.041,
			mage ? 0.072 : 0.04,
			elbow,
		);
		profile(
			leather,
			[
				[0.3, 0.021, 0.021, side * 0.178, 0.096],
				[0.32, 0.039, 0.036, side * 0.178, 0.095],
				[0.35, 0.036, 0.037, side * 0.178, 0.095],
				[0.36, 0.022, 0.023, side * 0.178, 0.091],
			],
			elbow,
			7,
		);
		profile(
			guard ? steel : scout ? folds : cloth,
			[
				[0.426, shoulder, 0.071, side * 0.164, 0.008],
				[0.455, shoulder * 1.04, 0.081, side * 0.158, 0.008],
				[0.507, shoulder * 0.8, 0.063, x, 0.008],
				[0.524, shoulder * 0.31, 0.034, x, 0.008],
			],
			arm,
			9,
		);
		profile(
			guard || mage ? trim : accent,
			[
				[0.421, shoulder * 1.03, 0.073, side * 0.164, 0.008],
				[0.437, shoulder * 1.05, 0.079, side * 0.163, 0.008],
			],
			arm,
			9,
		);
		if (guard)
			gem(
				trim,
				[side * 0.163, 0.472, 0.089],
				[0.018, 0.021, 0.014],
				undefined,
				arm,
			);
	}

	profile(
		guard ? folds : scout ? cloth : mage ? folds : accent,
		[
			[0.481, 0.09, 0.099, 0, 0.025],
			[0.504, 0.143, 0.133, 0, 0.011],
			[0.536, 0.106, 0.087, 0, 0.01],
			[0.56, 0.067, 0.062, 0, 0.01],
		],
		0,
		14,
		0.055,
	);
	gem(trim, [0, 0.486, 0.136], [0.035, 0.042, 0.018]);
	gem(accent, [0, 0.486, 0.154], [0.019, 0.027, 0.009]);
	sculptHeroHead(figure, tools, colors);
	equipHero(figure, tools, colors);
}
