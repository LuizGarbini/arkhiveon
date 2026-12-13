import { create } from "zustand";

export const STUDIO_GRAPHICS_LABELS = {
	auto: "Automático",
	light: "Leve",
	high: "Alta qualidade",
} as const;
export type StudioGraphicsMode = keyof typeof STUDIO_GRAPHICS_LABELS;

const key = "arkhiveon:vtt-3d-graphics";

function isMode(value: unknown): value is StudioGraphicsMode {
	return (
		typeof value === "string" && Object.hasOwn(STUDIO_GRAPHICS_LABELS, value)
	);
}

function readMode(): StudioGraphicsMode {
	try {
		const saved = globalThis.localStorage?.getItem(key);
		if (isMode(saved)) return saved;
	} catch {
		// Use the default if local storage is unavailable.
	}
	return "auto";
}

export const useStudioGraphics = create<{
	mode: StudioGraphicsMode;
	setMode: (value: string) => void;
}>((set) => ({
	mode: readMode(),
	setMode(value) {
		if (!isMode(value)) return;
		set({ mode: value });
		try {
			globalThis.localStorage?.setItem(key, value);
		} catch {
			// The current session can still use the selected mode.
		}
	},
}));

const profiles = {
	light: {
		floorRelief: false,
		maxRatio: 1,
		maxPixels: 1_100_000,
		shadowSize: 512,
		ambientInterval: 64,
	},
	mobile: {
		floorRelief: false,
		maxRatio: 1.25,
		maxPixels: 1_450_000,
		shadowSize: 768,
		ambientInterval: 42,
	},
	desktop: {
		floorRelief: true,
		maxRatio: 1.5,
		maxPixels: 2_500_000,
		shadowSize: 1024,
		ambientInterval: 31,
	},
	high: {
		floorRelief: true,
		maxRatio: 2,
		maxPixels: 4_000_000,
		shadowSize: 1536,
		ambientInterval: 31,
	},
};

export function studioGraphicsProfile(
	mode: StudioGraphicsMode,
	touch: boolean,
) {
	return profiles[mode === "auto" ? (touch ? "mobile" : "desktop") : mode];
}

export function studioDrawingRatio(
	profile: ReturnType<typeof studioGraphicsProfile>,
	width: number,
	height: number,
	deviceRatio: number,
) {
	return Math.min(
		deviceRatio,
		profile.maxRatio,
		Math.sqrt(profile.maxPixels / (width * height)),
	);
}

const adaptiveScales = [1, 0.85, 0.7] as const;
const slowFrameMs = 35;
const maxFrameGapMs = 250;
const fastFrameMs = 20;
const slowFramesToReduce = 8;
const fastFramesToRestore = 90;

export function createStudioAdaptiveResolution() {
	let tier = 0;
	let previousFrame: number | undefined;
	let slowFrames = 0;
	let fastFrames = 0;

	function pause() {
		previousFrame = undefined;
		slowFrames = 0;
		fastFrames = 0;
	}

	return {
		get scale() {
			return adaptiveScales[tier];
		},
		pause,
		reset() {
			pause();
			tier = 0;
		},
		sample(time: number) {
			const duration = previousFrame === undefined ? 0 : time - previousFrame;
			if (duration > maxFrameGapMs) pause();
			previousFrame = time;
			slowFrames =
				duration > slowFrameMs && duration <= maxFrameGapMs
					? slowFrames + 1
					: 0;
			fastFrames = duration > 0 && duration <= fastFrameMs ? fastFrames + 1 : 0;
			const next =
				slowFrames >= slowFramesToReduce
					? Math.min(tier + 1, adaptiveScales.length - 1)
					: fastFrames >= fastFramesToRestore
						? Math.max(tier - 1, 0)
						: tier;
			if (tier === next) return false;
			tier = next;
			pause();
			return true;
		},
	};
}
