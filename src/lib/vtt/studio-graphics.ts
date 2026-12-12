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
