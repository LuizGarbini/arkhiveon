import { expect, it, vi } from "vitest";
import {
	createAmbiencePlayer,
	renderAmbienceLoop,
	VTT_AMBIENCES,
} from "./ambience-audio";

it("gera sons reproduzíveis, distintos e sem saturação", () => {
	const loops = VTT_AMBIENCES.map(({ id }) => renderAmbienceLoop(id, 4_000));
	for (const [index, samples] of loops.entries()) {
		expect(samples).toHaveLength(52_000);
		expect(
			samples.every(
				(sample) => Number.isFinite(sample) && Math.abs(sample) < 1,
			),
		).toBe(true);
		expect(samples.some((sample) => Math.abs(sample) > 0.04)).toBe(true);
		expect(Math.abs(samples[0] - samples[samples.length - 1])).toBeLessThan(
			0.22,
		);
		expect(samples).toEqual(renderAmbienceLoop(VTT_AMBIENCES[index].id, 4_000));
	}
	expect(loops[0]).not.toEqual(loops[1]);
	expect(loops[1]).not.toEqual(loops[2]);
	expect(loops[2]).not.toEqual(loops[3]);
});

it("ignora uma reprodução cancelada enquanto o navegador libera o áudio", async () => {
	let resume = () => {};
	const context = {
		resume: () =>
			new Promise<void>((resolve) => {
				resume = resolve;
			}),
		createGain: () => ({
			gain: { value: 0 },
			connect: vi.fn(),
			disconnect: vi.fn(),
		}),
		createBufferSource: vi.fn(),
		destination: {},
	};
	const engine = createAmbiencePlayer(context as unknown as AudioContext);
	const pending = engine.play("rain");
	engine.stop();
	resume();
	expect(await pending).toBe(false);
	expect(context.createBufferSource).not.toHaveBeenCalled();
});
