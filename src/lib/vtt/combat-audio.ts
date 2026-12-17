import { create } from "zustand";
import { getAudioContext } from "./audio";

type CombatSound = "hit" | "miss" | "critical";

export const useVTTCombatAudio = create<{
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

let noise: AudioBuffer | undefined;

export function playCombatAudio(outcome: CombatSound) {
	if (!useVTTCombatAudio.getState().enabled) return;
	const ctx = getAudioContext();
	if (!ctx || ctx.state !== "running") return;

	try {
		const time = ctx.currentTime;
		if (!noise) {
			noise = ctx.createBuffer(
				1,
				Math.ceil(ctx.sampleRate * 0.22),
				ctx.sampleRate,
			);
			const samples = noise.getChannelData(0);
			for (let index = 0; index < samples.length; index++)
				samples[index] = (Math.random() - 0.5) * 2;
		}

		const sound = ctx.createBufferSource();
		const filter = ctx.createBiquadFilter();
		const volume = ctx.createGain();
		const miss = outcome === "miss";
		const critical = outcome === "critical";
		const tail = miss ? 0.15 : 0.085;
		sound.buffer = noise;
		filter.type = miss ? "bandpass" : "lowpass";
		filter.frequency.setValueAtTime(miss ? 1500 : 4400, time);
		filter.frequency.exponentialRampToValueAtTime(
			miss ? 650 : 480,
			time + tail,
		);
		volume.gain.setValueAtTime(0.0001, time);
		volume.gain.linearRampToValueAtTime(miss ? 0.075 : 0.14, time + 0.01);
		volume.gain.exponentialRampToValueAtTime(0.0001, time + tail);
		sound.connect(filter);
		filter.connect(volume);
		volume.connect(ctx.destination);
		sound.start(time);
		sound.stop(time + tail);

		if (miss) return;
		const resonance = ctx.createOscillator();
		const ring = ctx.createGain();
		const decay = critical ? 0.19 : 0.09;
		resonance.type = critical ? "triangle" : "sine";
		resonance.frequency.setValueAtTime(critical ? 407 : 130, time);
		resonance.frequency.exponentialRampToValueAtTime(
			critical ? 253 : 62,
			time + decay,
		);
		ring.gain.setValueAtTime(critical ? 0.15 : 0.12, time);
		ring.gain.exponentialRampToValueAtTime(0.0001, time + decay);
		resonance.connect(ring);
		ring.connect(ctx.destination);
		resonance.start(time);
		resonance.stop(time + decay);
	} catch {
		// Som depende do suporte de áudio do navegador; o impacto continua na tela.
	}
}
