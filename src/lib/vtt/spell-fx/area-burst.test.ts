import { describe, expect, it } from "vitest";
import { AREA_EFFECTS, type AreaEffect, areaWave } from "../area-impact";
import { areaBurstDuration, drawAreaBurst } from "./area-burst";
import { FX_LIMITS, fxCost } from "./budget";
import type { FxPen, FxPoint } from "./types";

const effects = Object.keys(AREA_EFFECTS) as AreaEffect[];

describe.each(effects)("explosão de área na planta: %s", (effect) => {
	const at = (time: number, radius = 4) =>
		fxCost((pen) => drawAreaBurst(pen, effect, [0, 0, 0], radius, time, 7));

	it("desenha durante a onda e nada depois de acabar", () => {
		expect(at(120).blobs).toBeGreaterThan(0);
		for (const time of [-1, areaBurstDuration(effect)])
			expect(at(time)).toEqual({
				blobs: 0,
				grounds: 0,
				strokeVertices: 0,
				faceVertices: 0,
			});
		expect(at(120, 0).blobs).toBe(0);
	});

	it("cabe no orçamento mesmo numa área enorme", () => {
		for (let time = 0; time < areaBurstDuration(effect); time += 40) {
			const cost = at(time, 40);
			expect(cost.blobs).toBeLessThan(FX_LIMITS.blobs / 4);
			expect(cost.strokeVertices).toBeLessThan(FX_LIMITS.strokeVertices);
		}
	});

	it("não acende quem a onda ainda não alcançou", () => {
		const wave = areaWave(
			{ origin: { x: 0, y: 0 }, points: [{ x: 4, y: 0 }] },
			effect,
		);
		const arrival = wave.delayAt({ x: 4, y: 0 });
		const reach = (time: number) => {
			let far = 0;
			const mark = (p: FxPoint) => {
				far = Math.max(far, Math.hypot(p[0], p[2]));
			};
			const pen: FxPen = {
				blob: mark,
				ground: () => {},
				stroke: () => {},
				face: (points) => points.forEach(mark),
			};
			drawAreaBurst(pen, effect, [0, 0, 0], 4, time, 7);
			return far;
		};
		expect(reach(arrival * 0.4)).toBeLessThan(4 * 0.4 + 0.5);
		expect(reach(arrival + 80)).toBeGreaterThan(3.5);
	});
});
