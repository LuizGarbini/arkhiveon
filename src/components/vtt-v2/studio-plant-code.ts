import { readAmbiencePreset, type VTTAmbience } from "@/lib/vtt/ambience-audio";
import type { LightLevel } from "@/lib/vtt/vision";
import {
	CANAL_COURSES,
	CANAL_WEATHER,
	type CanalCourse,
	type CanalWeather,
} from "./studio-canal";
import {
	DUNGEON_ROOM_COUNTS,
	DUNGEON_ROOM_DECORATIONS,
	DUNGEON_THEMES,
	type DungeonRoomCount,
	type DungeonRoomDecorations,
	type DungeonTheme,
} from "./studio-dungeon";
import {
	type DungeonLayout,
	dungeonSketchLayout,
	sketchPassageKey,
} from "./studio-dungeon-layout";

import {
	relevantGeneratorOptions,
	STUDIO_ARCHITECTURES,
	STUDIO_DENSITIES,
	type StudioGeneratorOptions,
} from "./studio-generator-options";

type Floors<T> = Partial<Record<"ground" | "lower", T>>;

export type StudioPlant = StudioGeneratorOptions & {
	theme: DungeonTheme;
	size: DungeonRoomCount;
	layout: DungeonLayout;
	sketch?: readonly number[];
	lowerSketch?: readonly number[];
	closedPassages?: readonly number[];
	lowerClosedPassages?: readonly number[];
	destinationCell?: number;
	lowerDestinationCell?: number;
	roomDecorations?: DungeonRoomDecorations;
	lowerRoomDecorations?: DungeonRoomDecorations;
	weather: CanalWeather;
	canalCourse?: CanalCourse;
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
const decorationPrefix = "Arkhiveon6.";
const canalCoursePrefix = "Arkhiveon7.";
const optionsPrefix = "Arkhiveon8.";
const legacyCodeLimit = 768;
export const STUDIO_PLANT_CODE_LIMIT = 1280;

type VersionFields = Partial<
	Record<
		| "theme"
		| "canalCourse"
		| "roomDecorations"
		| "lowerRoomDecorations"
		| "destinationCell"
		| "lowerDestinationCell"
		| "closedPassages"
		| "lowerClosedPassages"
		| "lowerSketch"
		| "sketch",
		unknown
	>
>;

function planVersion(plant: VersionFields) {
	if (
		plant.theme === "canal" &&
		plant.canalCourse !== undefined &&
		plant.canalCourse !== "straight"
	)
		return canalCoursePrefix;
	if (plant.roomDecorations || plant.lowerRoomDecorations)
		return decorationPrefix;
	if (
		plant.destinationCell !== undefined ||
		plant.lowerDestinationCell !== undefined
	)
		return destinationPrefix;
	if (
		plant.closedPassages !== undefined ||
		plant.lowerClosedPassages !== undefined
	)
		return passagesPrefix;
	if (plant.lowerSketch) return levelsPrefix;
	return plant.sketch ? sketchPrefix : prefix;
}

export function encodeStudioPlant({
	canalCourse,
	density,
	architecture,
	...plant
}: StudioPlant): string {
	const curvedCourse =
		plant.theme === "canal" && canalCourse !== "straight"
			? canalCourse
			: undefined;
	const options = relevantGeneratorOptions(plant.theme, {
		density,
		architecture,
	});
	const saved = {
		...plant,
		...(curvedCourse && { canalCourse: curvedCourse }),
		...options,
	};
	return (
		(Object.keys(options).length ? optionsPrefix : planVersion(saved)) +
		btoa(JSON.stringify(saved))
	);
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

function validDecorations(
	value: unknown,
	sketch: unknown,
): value is DungeonRoomDecorations {
	if (
		!value ||
		typeof value !== "object" ||
		Array.isArray(value) ||
		!validSketch(sketch)
	)
		return false;
	const entries = Object.entries(value);
	return (
		entries.length > 0 &&
		entries.every(
			([cell, purpose]) =>
				sketch.slice(1).some((room) => String(room) === cell) &&
				DUNGEON_ROOM_DECORATIONS.some((decoration) => decoration === purpose),
		)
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
	const written = [
		optionsPrefix,
		canalCoursePrefix,
		decorationPrefix,
		destinationPrefix,
		passagesPrefix,
		levelsPrefix,
		sketchPrefix,
		prefix,
	].find((candidate) => code.startsWith(candidate));
	if (
		!written ||
		code.length >
			(written === decorationPrefix || written === optionsPrefix
				? STUDIO_PLANT_CODE_LIMIT
				: legacyCodeLimit)
	)
		return;
	try {
		const decoded: unknown = JSON.parse(atob(code.slice(written.length)));
		if (!decoded || typeof decoded !== "object" || Array.isArray(decoded))
			return;
		const raw = decoded as Record<string, unknown>;
		const { density, architecture } = raw;
		if (
			(written === optionsPrefix) !==
				(density !== undefined || architecture !== undefined) ||
			(density !== undefined && !choice(density, STUDIO_DENSITIES)) ||
			(architecture !== undefined &&
				!choice(architecture, STUDIO_ARCHITECTURES))
		)
			return;
		// As opções novas somam a qualquer planta: o resto segue a regra dela.
		const version = written === optionsPrefix ? planVersion(raw) : written;
		const {
			theme,
			size,
			layout,
			weather,
			canalCourse,
			seed,
			includeInteriors,
			twoLevels,
			withEncounter,
			groundDecor,
			lowerDecor,
		} = raw;
		const roomCount = DUNGEON_ROOM_COUNTS.find((option) => option === size);
		if (
			(version === canalCoursePrefix) !== (canalCourse !== undefined) ||
			(canalCourse !== undefined &&
				(theme !== "canal" || !choice(canalCourse, CANAL_COURSES)))
		)
			return;
		const {
			sketch,
			lowerSketch,
			closedPassages,
			lowerClosedPassages,
			destinationCell,
			lowerDestinationCell,
			roomDecorations,
			lowerRoomDecorations,
		} = raw;
		const hasDecorations =
			roomDecorations !== undefined || lowerRoomDecorations !== undefined;
		if (
			(version === decorationPrefix) !== hasDecorations ||
			(roomDecorations !== undefined &&
				!validDecorations(roomDecorations, sketch)) ||
			(lowerRoomDecorations !== undefined &&
				!validDecorations(lowerRoomDecorations, lowerSketch))
		)
			return;
		const hasDestinations =
			destinationCell !== undefined || lowerDestinationCell !== undefined;
		const hasClosed =
			closedPassages !== undefined || lowerClosedPassages !== undefined;
		if (
			(version !== decorationPrefix &&
				(version === destinationPrefix) !== hasDestinations) ||
			(destinationCell !== undefined &&
				!validDestination(destinationCell, sketch)) ||
			(lowerDestinationCell !== undefined &&
				!validDestination(lowerDestinationCell, lowerSketch))
		)
			return;
		if (
			(version !== passagesPrefix &&
				version !== destinationPrefix &&
				version !== decorationPrefix &&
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
				version !== decorationPrefix &&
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
			...(roomDecorations !== undefined && { roomDecorations }),
			...(lowerRoomDecorations !== undefined && { lowerRoomDecorations }),
			weather,
			...(choice(canalCourse, CANAL_COURSES) && { canalCourse }),
			seed,
			includeInteriors,
			twoLevels,
			withEncounter,
			groundDecor,
			lowerDecor,
			sceneLights,
			sceneAmbiences,
			...(choice(density, STUDIO_DENSITIES) && { density }),
			...(choice(architecture, STUDIO_ARCHITECTURES) && { architecture }),
		};
	} catch {
		return undefined;
	}
}
