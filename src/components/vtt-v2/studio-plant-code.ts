import { readAmbiencePreset, type VTTAmbience } from "@/lib/vtt/ambience-audio";
import type { LightLevel } from "@/lib/vtt/vision";
import { CANAL_WEATHER, type CanalWeather } from "./studio-canal";
import {
	DUNGEON_ROOM_COUNTS,
	DUNGEON_THEMES,
	type DungeonRoomCount,
	type DungeonTheme,
} from "./studio-dungeon";
import type { DungeonLayout } from "./studio-dungeon-layout";

type Floors<T> = Partial<Record<"ground" | "lower", T>>;

export type StudioPlant = {
	theme: DungeonTheme;
	size: DungeonRoomCount;
	layout: DungeonLayout;
	weather: CanalWeather;
	seed: number;
	includeInteriors: boolean;
	twoLevels: boolean;
	withEncounter: boolean;
	groundDecor: number;
	lowerDecor: number;
	sceneLights: Floors<LightLevel>;
	sceneAmbiences: Floors<VTTAmbience | null>;
};

const prefix = "Arkhiveon1.";

export function encodeStudioPlant(plant: StudioPlant): string {
	return prefix + btoa(JSON.stringify(plant));
}

function uint32(value: unknown): value is number {
	return (
		typeof value === "number" &&
		Number.isInteger(value) &&
		value >= 0 &&
		value <= 0xffffffff
	);
}

function choice<K extends string>(
	value: unknown,
	choices: Record<K, unknown>,
): value is K {
	return typeof value === "string" && Object.hasOwn(choices, value);
}

function light(value: unknown): value is LightLevel {
	return value === "bright" || value === "dim" || value === "dark";
}

function ambience(value: unknown): value is VTTAmbience | null {
	return value === null || readAmbiencePreset(value) !== null;
}

function floors<T>(
	value: unknown,
	valid: (item: unknown) => item is T,
): Floors<T> | undefined {
	if (!value || typeof value !== "object" || Array.isArray(value)) return;
	const { ground, lower } = value as Floors<unknown>;
	if (ground !== undefined && !valid(ground)) return;
	if (lower !== undefined && !valid(lower)) return;
	return { ground, lower };
}

export function decodeStudioPlant(input: string): StudioPlant | undefined {
	const code = input.trim();
	if (!code.startsWith(prefix) || code.length > 512) return;
	try {
		const decoded: unknown = JSON.parse(atob(code.slice(prefix.length)));
		if (!decoded || typeof decoded !== "object" || Array.isArray(decoded))
			return;
		const raw = decoded as Record<string, unknown>;
		const {
			theme,
			size,
			layout,
			weather,
			seed,
			includeInteriors,
			twoLevels,
			withEncounter,
			groundDecor,
			lowerDecor,
		} = raw;
		const roomCount = DUNGEON_ROOM_COUNTS.find((option) => option === size);
		const sceneLights = floors(raw.sceneLights, light);
		const sceneAmbiences = floors(raw.sceneAmbiences, ambience);
		if (
			!choice(theme, DUNGEON_THEMES) ||
			!roomCount ||
			(layout !== "exploration" && layout !== "linear" && layout !== "loop") ||
			!choice(weather, CANAL_WEATHER) ||
			!uint32(seed) ||
			!uint32(groundDecor) ||
			!uint32(lowerDecor) ||
			typeof includeInteriors !== "boolean" ||
			typeof twoLevels !== "boolean" ||
			typeof withEncounter !== "boolean" ||
			!sceneLights ||
			!sceneAmbiences
		)
			return;
		return {
			theme,
			size: roomCount,
			layout,
			weather,
			seed,
			includeInteriors,
			twoLevels,
			withEncounter,
			groundDecor,
			lowerDecor,
			sceneLights,
			sceneAmbiences,
		};
	} catch {
		return undefined;
	}
}
