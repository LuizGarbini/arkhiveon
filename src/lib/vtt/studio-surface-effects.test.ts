import { expect, it } from "vitest";
import {
	cropStudioSurfaceEffects,
	readStudioSurfaceEffects,
	type StudioSurfaceEffect,
} from "./studio-surface-effects";

const effect: StudioSurfaceEffect = {
	id: "lava",
	kind: "lava",
	points: [
		{ x: 0.2, y: 0 },
		{ x: 0.8, y: 0 },
		{ x: 0.8, y: 1 },
		{ x: 0.2, y: 1 },
	],
	intensity: 70,
	speed: 44,
};

it("lê os efeitos válidos e ignora pontos fora da imagem e efeitos desconhecidos", () => {
	expect(
		readStudioSurfaceEffects([
			{ ...effect, audience: "everyone", arbitrary: true },
			{ ...effect, kind: "joke" },
			{ ...effect, intensity: -1 },
			{ ...effect, points: [{ x: 2, y: 0 }, ...effect.points] },
		]),
	).toEqual([effect]);
});

it("recorta as arestas do efeito e reposiciona na imagem exportada", () => {
	expect(cropStudioSurfaceEffects([effect], 0, 100, 100)).toEqual([effect]);
	expect(cropStudioSurfaceEffects([effect], 25, 75, 100)).toEqual([
		{
			...effect,
			points: [
				{ x: 0.2, y: 1 },
				{ x: 0.2, y: 0 },
				{ x: 0.8, y: 0 },
				{ x: 0.8, y: 1 },
			],
		},
	]);
});
