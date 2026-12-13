import { readAmbiencePreset, type VTTAmbience } from "@/lib/vtt/ambience-audio";
import type { LightLevel } from "@/lib/vtt/vision";
import { CANAL_WEATHER, type CanalWeather } from "./studio-canal";
import {
	DUNGEON_ROOM_COUNTS,
	DUNGEON_THEMES,
	type DungeonRoomCount,
	type DungeonTheme,
} from "./studio-dungeon";
import {
	type DungeonLayout,
	dungeonSketchLayout,
	sketchPassageKey,
} from "./studio-dungeon-layout";

type Floors<T> = Partial<Record<"ground" | "lower", T>>;

export type StudioPlant = {
	theme: DungeonTheme;
	size: DungeonRoomCount;
	layout: DungeonLayout;
	sketch?: readonly number[];
	lowerSketch?: readonly number[];
	closedPassages?: readonly number[];
	lowerClosedPassages?: readonly number[];
	destinationCell?: number;
	lowerDestinationCell?: number;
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
const sketchPrefix = "Arkhiveon2.";
const levelsPrefix = "Arkhiveon3.";
const passagesPrefix = "Arkhiveon4.";
const destinationPrefix = "Arkhiveon5.";
export const STUDIO_PLANT_CODE_LIMIT = 768;

export function encodeStudioPlant(plant: StudioPlant): string {
	const version =
		plant.destinationCell !== undefined ||
		plant.lowerDestinationCell !== undefined
			? destinationPrefix
			: plant.closedPassages !== undefined ||
					plant.lowerClosedPassages !== undefined
				? passagesPrefix
				: plant.lowerSketch
					? levelsPrefix
					: plant.sketch
						? sketchPrefix
						: prefix;
	return version + btoa(JSON.stringify(plant));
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

function validSketch(value: unknown): value is readonly number[] {
	return (
		Array.isArray(value) &&
		value.length >= 2 &&
		Boolean(dungeonSketchLayout(value))
	);
}

function validDestination(value: unknown, sketch: unknown): value is number {
	return (
		typeof value === "number" &&
		validSketch(sketch) &&
		sketch.indexOf(value) > 0
	);
}

function validClosedPassages(
	value: unknown,
	sketch: unknown,
): value is readonly number[] {
	if (!Array.isArray(value) || !validSketch(sketch)) return false;
	const layout = dungeonSketchLayout(sketch);
	const possible = new Set(
		layout?.connections.map(([a, b]) => sketchPassageKey(sketch[a], sketch[b])),
	);
	return (
		new Set(value).size === value.length &&
		value.every((key) => possible.has(key)) &&
		Boolean(dungeonSketchLayout(sketch, value))
	);
}

export function decodeStudioPlant(input: string): StudioPlant | undefined {
	const code = input.trim();
	const version = [
		destinationPrefix,
		passagesPrefix,
		levelsPrefix,
		sketchPrefix,
		prefix,
	].find((candidate) => code.startsWith(candidate));
	if (!version || code.length > STUDIO_PLANT_CODE_LIMIT) return;
	try {
		const decoded: unknown = JSON.parse(atob(code.slice(version.length)));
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
		const {
			sketch,
			lowerSketch,
			closedPassages,
			lowerClosedPassages,
			destinationCell,
			lowerDestinationCell,
		} = raw;
		const hasDestinations =
			destinationCell !== undefined || lowerDestinationCell !== undefined;
		const hasClosed =
			closedPassages !== undefined || lowerClosedPassages !== undefined;
		if (
			(version === destinationPrefix) !== hasDestinations ||
			(destinationCell !== undefined &&
				!validDestination(destinationCell, sketch)) ||
			(lowerDestinationCell !== undefined &&
				!validDestination(lowerDestinationCell, lowerSketch))
		)
			return;
		if (
			(version !== passagesPrefix &&
				version !== destinationPrefix &&
				(version === levelsPrefix) !== (lowerSketch !== undefined)) ||
			(version === sketchPrefix && sketch === undefined) ||
			(version === prefix && sketch !== undefined)
		)
			return;
		if (
			sketch !== undefined &&
			((theme !== "crypt" && theme !== "keep") || !validSketch(sketch))
		)
			return;
		if (
			lowerSketch !== undefined &&
			(theme !== "crypt" || twoLevels !== true || !validSketch(lowerSketch))
		)
			return;
		if (
			(version !== destinationPrefix &&
				(version === passagesPrefix) !== hasClosed) ||
			(closedPassages !== undefined &&
				!validClosedPassages(closedPassages, sketch)) ||
			(lowerClosedPassages !== undefined &&
				!validClosedPassages(lowerClosedPassages, lowerSketch))
		)
			return;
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
			...(sketch !== undefined && { sketch }),
			...(lowerSketch !== undefined && { lowerSketch }),
			...(closedPassages !== undefined && { closedPassages }),
			...(lowerClosedPassages !== undefined && { lowerClosedPassages }),
			...(destinationCell !== undefined && { destinationCell }),
			...(lowerDestinationCell !== undefined && { lowerDestinationCell }),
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
