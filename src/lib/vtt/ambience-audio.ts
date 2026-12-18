import { mixCryptBell } from "./crypt-bell-audio";
import { CRYPT_BELL_PERIOD_SECONDS, cryptBellPhase } from "./crypt-bell-cue";

export const VTT_AMBIENCES = [
	{
		id: "rain",
		label: "Chuva",
		description: "Gotas sobre a pedra e chuva ao longe.",
	},
	{
		id: "hearth",
		label: "Lareira",
		description: "Brasas baixas e estalos de madeira.",
	},
	{
		id: "cave",
		label: "Gruta",
		description: "Vento abafado e goteiras com eco.",
	},
	{
		id: "crypt",
		label: "Cripta com sino",
		description: "Goteiras e um sino grave que reverbera na pedra.",
	},
	{
		id: "shore",
		label: "Cais",
		description: "Água sob o cais e ondas contra a margem.",
	},
	{
		id: "tension",
		label: "Tensão de combate",
		description: "Percussão abafada e um bordão grave.",
	},
] as const;

export type VTTAmbience = (typeof VTT_AMBIENCES)[number]["id"];

export function readAmbiencePreset(value: unknown): VTTAmbience | null {
	return VTT_AMBIENCES.find(({ id }) => id === value)?.id ?? null;
}

const sampleRate = 22_050;
const duration = 13;
const overlap = 0.12;

function noiseSource(seed: number) {
	let state = seed;
	return () => {
		state ^= state << 13;
		state ^= state >>> 17;
		state ^= state << 5;
		return (state >>> 0) / 0x80000000 - 1;
	};
}

function renderCombatAmbience(rate: number) {
	const noise = noiseSource(8963);
	const beat = 0.5;
	const count = Math.round(rate * duration);
	const data = new Float32Array(count);
	const pattern = [1, 0, 0.36, 0.7, 0, 0.34, 0.77, 0, 0.44, 0.9, 0.31, 0.65, 0];
	let grain = 0;
	for (let index = 0; index < count; index++) {
		const time = index / rate;
		const beatIndex = Math.floor(time / beat);
		const age = time - beatIndex * beat;
		grain += (noise() - grain) * 0.036;
		const swell = 0.67 + 0.33 * Math.sin((Math.PI * 2 * time) / duration) ** 2;
		const drone =
			(Math.sin(time * Math.PI * 2 * 52) * 0.55 +
				Math.sin(time * Math.PI * 2 * 73) * 0.23 +
				Math.sin(time * Math.PI * 2 * 104) * 0.12) *
			swell *
			0.095;
		const attack = Math.min(1, age * 145);
		const drum = Math.sin(
			Math.PI * 2 * (48 * age + 1.4 * (1 - Math.exp(-16 * age))),
		);
		data[index] =
			drone +
			(drum * 0.22 + grain * 0.21) *
				pattern[beatIndex % pattern.length] *
				attack *
				Math.exp(-age * 13);
	}
	return data;
}

export function renderAmbienceLoop(preset: VTTAmbience, rate = sampleRate) {
	if (preset === "tension") return renderCombatAmbience(rate);
	const base = preset === "crypt" ? "cave" : preset;
	const noise = noiseSource(
		{ rain: 117, hearth: 311, cave: 719, shore: 1091 }[base],
	);
	const spacingSeconds = { rain: 0.021, hearth: 0.11, cave: 0.83, shore: 0.18 }[
		base
	];
	const count = Math.round(
		rate * (preset === "crypt" ? CRYPT_BELL_PERIOD_SECONDS : duration),
	);
	const fade = Math.round(rate * overlap);
	const data = new Float32Array(count + fade);
	let breeze = 0;
	let body = 0;
	let eventAt = 0;
	let eventLife = 0;
	let eventPitch = 0;
	let eventLevel = 0;

	for (let i = 0; i < data.length; i++) {
		const t = i / rate;
		const grain = noise();
		breeze += (grain - breeze) * 0.012;
		body += (grain - body) * 0.16;
		if (t >= eventAt) {
			const spacing = (noise() + 1) / 2;
			eventAt = t + spacingSeconds * (1 + spacing * 3);
			eventLife = t;
			eventPitch = base === "cave" ? 350 + spacing * 290 : 770 + spacing * 1300;
			eventLevel = 0.035 + spacing * 0.15;
		}
		const age = t - eventLife;
		const ripple = Math.sin(2 * Math.PI * (eventPitch * age - 260 * age ** 2));
		const gust = 0.65 + 0.35 * Math.sin(t * 0.83) ** 2;
		if (preset === "rain") {
			data[i] =
				(grain - body) * 0.065 * gust +
				body * 0.23 +
				ripple * eventLevel * 0.34 * Math.exp(-age * 170);
		} else if (preset === "hearth") {
			data[i] =
				breeze * 0.6 + body * 0.09 + grain * eventLevel * Math.exp(-age * 105);
		} else if (preset === "shore") {
			const wash = 0.18 + 0.82 * Math.sin(t * 0.97 + Math.sin(t * 0.46)) ** 4;
			data[i] =
				breeze * (0.4 + wash * 0.67) +
				body * (0.1 + wash * 0.21) +
				(grain - body) * wash * 0.039 +
				ripple * eventLevel * wash * 0.16 * Math.exp(-age * 82);
		} else {
			const tail = age - 0.17;
			const echo =
				tail > 0
					? Math.sin(2 * Math.PI * eventPitch * tail) *
						Math.exp(-tail * 23) *
						0.26
					: 0;
			data[i] =
				breeze * 0.57 * gust +
				(ripple * Math.exp(-age * 31) + echo) * eventLevel;
		}
	}
	// Usa a continuação da gravação para cruzar a emenda do loop.
	for (let i = 0; i < fade; i++) {
		const amount = i / fade;
		data[i] = data[count + i] * (1 - amount) + data[i] * amount;
	}
	const loop = data.subarray(0, count);
	if (preset === "crypt") mixCryptBell(loop, rate);
	return loop;
}

export function createAmbiencePlayer(ctx: AudioContext) {
	const output = ctx.createGain();
	output.gain.value = 0;
	output.connect(ctx.destination);
	const buffers = new Map<VTTAmbience, AudioBuffer>();
	let active: {
		preset: VTTAmbience;
		source: AudioBufferSourceNode;
		gain: GainNode;
	} | null = null;
	let closed = false;
	let operation = 0;

	function fadeOut() {
		if (!active) return;
		const { source, gain } = active;
		active = null;
		gain.gain.setTargetAtTime(0, ctx.currentTime, 0.11);
		source.stop(ctx.currentTime + 0.6);
	}

	function stop() {
		operation++;
		fadeOut();
	}

	return {
		async unlock() {
			await ctx.resume();
			if (!closed && ctx.state !== "running")
				throw new Error("AudioContext indisponível.");
		},
		async play(preset: VTTAmbience) {
			const request = ++operation;
			await ctx.resume();
			if (closed || request !== operation) return false;
			if (ctx.state !== "running")
				throw new Error("AudioContext indisponível.");
			if (active?.preset === preset) return true;
			let buffer = buffers.get(preset);
			if (!buffer) {
				const samples = renderAmbienceLoop(preset);
				buffer = ctx.createBuffer(1, samples.length, sampleRate);
				buffer.getChannelData(0).set(samples);
				buffers.set(preset, buffer);
			}
			const source = ctx.createBufferSource();
			source.buffer = buffer;
			source.loop = true;
			const gain = ctx.createGain();
			gain.gain.value = 0;
			source.connect(gain);
			gain.connect(output);
			source.onended = () => {
				source.disconnect();
				gain.disconnect();
			};
			if (preset === "crypt")
				source.start(0, cryptBellPhase(Date.now() / 1000));
			else source.start();
			fadeOut();
			active = { preset, source, gain };
			gain.gain.setTargetAtTime(1, ctx.currentTime, 0.12);
			return true;
		},
		setVolume(value: number) {
			output.gain.setTargetAtTime(
				(value / 100) ** 2 * 0.85,
				ctx.currentTime,
				0.045,
			);
		},
		stop,
		dispose() {
			closed = true;
			stop();
			buffers.clear();
			output.disconnect();
			void ctx.close().catch(() => {});
		},
	};
}
