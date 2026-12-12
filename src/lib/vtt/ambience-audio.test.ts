import { expect, it, vi } from "vitest";
import {
	createAmbiencePlayer,
	renderAmbienceLoop,
	VTT_AMBIENCES,
} from "./ambience-audio";

import {
	CRYPT_BELL_PERIOD_SECONDS,
	CRYPT_BELL_STRIKE_SECONDS,
} from "./crypt-bell-cue";

it("gera sons reproduzíveis, distintos e sem saturação", () => {
	const loops = VTT_AMBIENCES.map(({ id }) => renderAmbienceLoop(id, 4_000));
	for (const [index, samples] of loops.entries()) {
		const seconds =
			VTT_AMBIENCES[index].id === "crypt" ? CRYPT_BELL_PERIOD_SECONDS : 13;
		expect(samples).toHaveLength(seconds * 4_000);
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
	expect(loops[3]).not.toEqual(loops[4]);
});

it("mantém o toque alinhado ao ciclo e deixa a ressonância desaparecer antes de repetir", () => {
	const rate = 8_000;
	const bell = renderAmbienceLoop("crypt", rate);
	const cave = renderAmbienceLoop("cave", rate);
	const difference = (start: number, end: number) => {
		let squares = 0;
		const from = Math.round(start * rate);
		const until = Math.round(end * rate);
		for (let i = from; i < until; i++) squares += (bell[i] - cave[i]) ** 2;
		return Math.sqrt(squares / (until - from));
	};
	expect(difference(0.16, CRYPT_BELL_STRIKE_SECONDS)).toBe(0);
	const hit = difference(0.35, 0.65);
	const tail = difference(3.2, 3.7);
	expect(hit).toBeGreaterThan(0.05);
	expect(tail).toBeGreaterThan(0.001);
	expect(tail).toBeLessThan(hit * 0.12);
	expect(difference(6, 7)).toBe(0);
});

it("começa no ponto do ciclo compartilhado mesmo ao ligar o áudio no meio da cena", async () => {
	const now = vi.spyOn(Date, "now").mockReturnValue(37_750);
	const gain = {
		gain: { value: 0, setTargetAtTime: vi.fn() },
		connect: vi.fn(),
		disconnect: vi.fn(),
	};
	const source = {
		start: vi.fn(),
		stop: vi.fn(),
		connect: vi.fn(),
		disconnect: vi.fn(),
	};
	const context = {
		resume: vi.fn(),
		close: vi.fn(async () => {}),
		state: "running",
		createGain: () => ({ ...gain, gain: { ...gain.gain } }),
		createBuffer: (_channels: number, size: number) => ({
			getChannelData: () => new Float32Array(size),
		}),
		createBufferSource: () => source,
		currentTime: 4,
		destination: {},
	};
	const engine = createAmbiencePlayer(context as unknown as AudioContext);
	try {
		expect(await engine.play("crypt")).toBe(true);
		expect(source.start).toHaveBeenCalledExactlyOnceWith(0, 1.75);
		engine.stop();
		expect(source.stop).toHaveBeenCalledExactlyOnceWith(4.6);
	} finally {
		engine.dispose();
		now.mockRestore();
	}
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
