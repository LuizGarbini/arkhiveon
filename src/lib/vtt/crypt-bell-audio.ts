import { CRYPT_BELL_STRIKE_SECONDS } from "./crypt-bell-cue";

const resonance = [
	{ frequency: 146, gain: 0.108, decay: 1.09 },
	{ frequency: 301, gain: 0.081, decay: 1.6 },
	{ frequency: 364, gain: 0.053, decay: 1.35 },
	{ frequency: 472, gain: 0.036, decay: 2.2 },
	{ frequency: 631, gain: 0.027, decay: 3.6 },
	{ frequency: 935, gain: 0.016, decay: 6.8 },
	{ frequency: 1_407, gain: 0.012, decay: 14 },
];
const reverb = [
	{ delay: 0.089, gain: 0.27 },
	{ delay: 0.166, gain: 0.16 },
	{ delay: 0.293, gain: 0.115 },
	{ delay: 0.421, gain: 0.07 },
];

export function mixCryptBell(samples: Float32Array, rate: number) {
	const strike = Math.round(CRYPT_BELL_STRIKE_SECONDS * rate);
	const tail = Math.round(4.9 * rate);
	const sound = new Float32Array(tail);
	for (const { frequency, gain, decay } of resonance) {
		// A batida excita modos independentes do sino, com as frequências altas
		// desaparecendo primeiro e o grave permanecendo na pedra.
		const angle = (2 * Math.PI * frequency) / rate;
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		const damping = Math.exp(-decay / rate);
		let phaseX = gain;
		let phaseY = 0;
		for (let i = 0; i < tail; i++) {
			sound[i] += phaseY;
			const nextX = (phaseX * cos - phaseY * sin) * damping;
			phaseY = (phaseY * cos + phaseX * sin) * damping;
			phaseX = nextX;
		}
	}

	for (let i = 0; i < sound.length; i++) {
		const attack = Math.min(i / (rate * 0.013), 1);
		const release = Math.min((sound.length - i) / (rate * 0.48), 1);
		sound[i] *= attack * release;
	}
	for (const { delay, gain } of [{ delay: 0, gain: 1 }, ...reverb]) {
		const at = strike + Math.round(delay * rate);
		for (let i = 0; i < sound.length && at + i < samples.length; i++)
			samples[at + i] += sound[i] * gain;
	}
}
