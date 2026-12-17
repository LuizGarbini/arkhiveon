import { create } from "zustand";
import { getAudioContext } from "./audio";

export const useVTTOpeningAudio = create<{
	enabled: boolean;
	toggle: () => void;
}>((set, get) => ({
	enabled: false,
	toggle() {
		const enabled = !get().enabled;
		if (enabled && !getAudioContext()) return;
		set({ enabled });
	},
}));

let lastSound = Number.NEGATIVE_INFINITY;

export function playOpeningAudio(kind: "door" | "window", open: boolean) {
	if (!useVTTOpeningAudio.getState().enabled) return;
	const ctx = getAudioContext();
	if (!ctx || ctx.state !== "running") return;
	const time = ctx.currentTime;
	if (time - lastSound < 0.13) return;
	lastSound = time;

	try {
		const light = kind === "window";
		const creak = ctx.createOscillator();
		const filter = ctx.createBiquadFilter();
		const gain = ctx.createGain();
		const start = light ? 310 : 180;
		const end = time + (open ? 0.23 : 0.17);
		creak.type = "triangle";
		creak.frequency.setValueAtTime(start, time);
		creak.frequency.exponentialRampToValueAtTime(start * 1.4, time + 0.05);
		creak.frequency.exponentialRampToValueAtTime(start * 0.62, end);
		filter.type = "bandpass";
		filter.frequency.value = light ? 820 : 450;
		filter.Q.value = 1.8;
		gain.gain.setValueAtTime(0.0001, time);
		gain.gain.linearRampToValueAtTime(light ? 0.17 : 0.22, time + 0.05);
		gain.gain.exponentialRampToValueAtTime(0.0001, end);
		creak.connect(filter);
		filter.connect(gain);
		gain.connect(ctx.destination);
		creak.onended = () => {
			creak.disconnect();
			filter.disconnect();
			gain.disconnect();
		};
		creak.start(time);
		creak.stop(end);

		if (open) return;
		const latch = ctx.createOscillator();
		const strike = ctx.createGain();
		const settle = time + 0.13;
		latch.type = light ? "triangle" : "sine";
		latch.frequency.setValueAtTime(light ? 518 : 142, settle);
		latch.frequency.exponentialRampToValueAtTime(
			light ? 218 : 57,
			settle + 0.08,
		);
		strike.gain.setValueAtTime(light ? 0.075 : 0.15, settle);
		strike.gain.exponentialRampToValueAtTime(0.0001, settle + 0.11);
		latch.connect(strike);
		strike.connect(ctx.destination);
		latch.onended = () => {
			latch.disconnect();
			strike.disconnect();
		};
		latch.start(settle);
		latch.stop(settle + 0.12);
	} catch {
		// O tabuleiro deve continuar interativo se o navegador interromper o áudio.
	}
}
