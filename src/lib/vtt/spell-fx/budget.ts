/**
 * Orçamento de desenho. A pena 3D reserva estes buffers uma vez e nunca cresce:
 * o que passa do limite deixa de ser desenhado, sem erro.
 */
import type { FxPen, FxPoint, FxScene, SpellFx } from "./types";

export const FX_LIMITS = {
	blobs: 900,
	grounds: 160,
	strokeVertices: 12000,
	faceVertices: 9000,
} as const;
/** Magias ao mesmo tempo na mesa. A quinta tira a mais antiga. */
export const MAX_CASTS = 4;

export type FxCost = Record<keyof typeof FX_LIMITS, number>;

/** Conta o que um instante pede, na mesma medida dos buffers. */
export function fxCost(draw: (pen: FxPen) => void): FxCost {
	const cost = { blobs: 0, grounds: 0, strokeVertices: 0, faceVertices: 0 };
	draw({
		blob: () => void cost.blobs++,
		ground: () => void cost.grounds++,
		stroke: (points) => {
			cost.strokeVertices += points.length * 2;
		},
		face: (points) => {
			cost.faceVertices += points.length * 3;
		},
	});
	return cost;
}

/** Cena de medida: alvos numa roda a cinco casas, até onde o teste pedir. */
export function budgetScene(targets: number): FxScene {
	return {
		origin: [0, 0.8, 0],
		targets: Array.from({ length: targets }, (_, i): FxPoint => {
			const a = (i / targets) * Math.PI * 2;
			return [5 + Math.cos(a) * 2, 0.6, Math.sin(a) * 2];
		}),
		seed: 42,
		destination: [4, 0.8, 1],
	};
}

/** Pico de cada buffer ao longo da magia. */
export function fxPeak(fx: SpellFx, scene: FxScene, steps = 60): FxCost {
	const peak = { blobs: 0, grounds: 0, strokeVertices: 0, faceVertices: 0 };
	for (let i = 0; i < steps; i++) {
		const cost = fxCost((pen) =>
			fx.draw(pen, scene, (fx.duration(scene) * i) / steps),
		);
		for (const id of Object.keys(peak) as (keyof FxCost)[])
			peak[id] = Math.max(peak[id], cost[id]);
	}
	return peak;
}
