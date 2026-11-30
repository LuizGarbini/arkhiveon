import { type EffectKind, makeEffect } from "./scene-preview";

function area(
	kind: EffectKind,
	name: string,
	vertices: [x: number, y: number][],
	intensity: number,
) {
	return {
		...makeEffect(
			kind,
			vertices.map(([x, y]) => ({ x, y })),
		),
		name,
		intensity,
	};
}

const fullScene = [
	[0, 0],
	[1, 0],
	[1, 1],
	[0, 1],
] satisfies [number, number][];

export const sceneAmbience = {
	volcano: () => [
		area(
			"lava",
			"Corrente ao norte",
			[
				[0.35, 0],
				[0.65, 0],
				[0.642, 0.1],
				[0.65, 0.2],
				[0.628, 0.31],
				[0.624, 0.385],
				[0.326, 0.386],
				[0.348, 0.31],
				[0.36, 0.21],
				[0.344, 0.12],
			],
			85,
		),
		area(
			"lava",
			"Corrente ao sul",
			[
				[0.34, 0.615],
				[0.44, 0.64],
				[0.52, 0.635],
				[0.59, 0.61],
				[0.646, 0.625],
				[0.665, 0.71],
				[0.632, 0.83],
				[0.654, 1],
				[0.313, 1],
				[0.32, 0.89],
				[0.34, 0.78],
				[0.325, 0.71],
			],
			80,
		),
		area(
			"embers",
			"Brasas sobre a ponte",
			[
				[0.21, 0.18],
				[0.78, 0.18],
				[0.84, 1],
				[0.16, 1],
			],
			76,
		),
	],
	fall: () => [area("rain", "Chuva no bosque", fullScene, 66)],
	snow: () => [area("snow", "Neve no desfiladeiro", fullScene, 78)],
	reservoir: () => [
		area(
			"water",
			"Água sob as arcadas",
			[
				[0.324, 0.214],
				[0.73, 0.206],
				[0.791, 0.248],
				[0.795, 0.471],
				[0.752, 0.482],
				[0.325, 0.482],
			],
			54,
		),
	],
};
