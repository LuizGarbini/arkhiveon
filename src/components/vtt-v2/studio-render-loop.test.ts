import { expect, it, vi } from "vitest";
import {
	studioDrawingRatio,
	studioGraphicsProfile,
} from "@/lib/vtt/studio-graphics";
import {
	createStudioRenderLoop,
	type StudioCadence,
} from "./studio-render-loop";

function frameHarness(ambientInterval?: () => number) {
	const pending = new Map<number, FrameRequestCallback>();
	let sequence = 0;
	let mode: StudioCadence = "idle";
	const render = vi.fn();
	const loop = createStudioRenderLoop({
		request(callback) {
			const id = sequence++;
			pending.set(id, callback);
			return id;
		},
		cancel: (id) => pending.delete(id),
		cadence: () => mode,
		ambientInterval,
		render,
	});
	return {
		loop,
		pending,
		render,
		mode(next: StudioCadence) {
			mode = next;
		},
		frame(time: number) {
			const callbacks = [...pending.values()];
			pending.clear();
			for (const callback of callbacks) callback(time);
		},
	};
}

it("agrupa mudanças no mesmo quadro e não mantém o tabuleiro estático renderizando", () => {
	const { loop, pending, frame, render } = frameHarness();
	loop.invalidate();
	loop.invalidate();
	loop.invalidate();
	expect(pending.size).toBe(1);
	expect(render).not.toHaveBeenCalled();
	frame(16);
	expect(render.mock.calls).toEqual([[16]]);
	expect(pending.size).toBe(0);
});

it("mantém o ambiente a meia frequência e mostra o movimento responsivo a cada quadro", () => {
	const { loop, pending, frame, render, mode } = frameHarness();
	mode("ambient");
	loop.invalidate();
	frame(16);
	frame(32);
	frame(48);
	expect(render.mock.calls).toEqual([[16], [48]]);
	mode("interactive");
	frame(64);
	frame(80);
	expect(render.mock.calls).toEqual([[16], [48], [64], [80]]);
	mode("idle");
	frame(96);
	expect(render).toHaveBeenCalledTimes(4);
	expect(pending.size).toBe(0);
});

it("pausa fora da tela e renderiza o estado mais recente ao voltar", () => {
	const { loop, pending, frame, render } = frameHarness();
	loop.invalidate();
	loop.setVisible(false);
	expect(pending.size).toBe(0);
	loop.invalidate();
	frame(100);
	expect(render).not.toHaveBeenCalled();
	loop.setVisible(true);
	expect(pending.size).toBe(1);
	frame(116);
	expect(render.mock.calls).toEqual([[116]]);
	loop.invalidate();
	loop.dispose();
	frame(132);
	expect(pending.size).toBe(0);
	expect(render).toHaveBeenCalledTimes(1);
});

it("limita a resolução e as sombras de acordo com a tela e o perfil", () => {
	const phone = studioGraphicsProfile("auto", true);
	const desktop = studioGraphicsProfile("auto", false);
	const low = studioGraphicsProfile("light", false);
	const high = studioGraphicsProfile("high", false);
	expect(studioDrawingRatio(phone, 390, 844, 3)).toBe(1.25);
	expect(studioDrawingRatio(desktop, 800, 600, 3)).toBe(1.5);
	expect(studioDrawingRatio(high, 800, 600, 3)).toBe(2);
	expect(studioDrawingRatio(low, 800, 600, 3)).toBe(1);
	expect(low.shadowSize).toBeLessThan(desktop.shadowSize);
	const fullScreenPixels = 3840 * 2160;
	for (const profile of [phone, desktop, low, high]) {
		const ratio = studioDrawingRatio(profile, 3840, 2160, 2);
		expect(ratio ** 2 * fullScreenPixels).toBeCloseTo(profile.maxPixels);
	}
});

it("no perfil leve reduz os quadros do ambiente mas desenha a interação imediatamente", () => {
	const graphics = studioGraphicsProfile("light", false);
	const { loop, frame, render, mode } = frameHarness(
		() => graphics.ambientInterval,
	);
	mode("ambient");
	loop.invalidate();
	for (const time of [0, 16, 32, 48, 64]) frame(time);
	expect(render.mock.calls).toEqual([[0], [64]]);

	mode("interactive");
	frame(80);
	frame(96);
	mode("ambient");
	loop.invalidate();
	frame(112);
	expect(render.mock.calls).toEqual([[0], [64], [80], [96], [112]]);
});
