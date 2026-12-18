import type { DungeonTheme } from "./studio-dungeon";
import type { Cell, StudioMap } from "./studio-model";
import {
	findStudioSpace,
	furnishStudioRoom,
	type RoomFurnishing,
	type RoomFurnishingDensity,
	studioRoomLabel,
} from "./studio-room-furnishing";

export const STUDIO_DENSITIES = {
	sparse: "Pouca",
	normal: "Normal",
	rich: "Rica",
} as const;
export type StudioDensity = keyof typeof STUDIO_DENSITIES;

export const STUDIO_ARCHITECTURES = { elaborate: true } as const;
export type StudioArchitecture = keyof typeof STUDIO_ARCHITECTURES;

/**
 * Opções que só os códigos novos trazem. Sem densidade, cada tema monta o mapa
 * exatamente como antes dela existir, para os códigos já compartilhados.
 */
export type StudioGeneratorOptions = {
	density?: StudioDensity;
	architecture?: StudioArchitecture;
};

const ELABORATE_THEMES: readonly DungeonTheme[] = ["temple", "cavern", "fort"];
// Nestes temas a mobília normal corrige a original; nos outros é a mesma.
const REVISED_THEMES: readonly DungeonTheme[] = [
	"temple",
	"cavern",
	"volcano",
	"canal",
];

export function hasElaborateArchitecture(theme: DungeonTheme) {
	return ELABORATE_THEMES.includes(theme);
}

export function hasRevisedFurnishing(theme: DungeonTheme) {
	return REVISED_THEMES.includes(theme);
}

/** Só o que muda o mapa deste tema, para o código não pedir versão nova à toa. */
export function relevantGeneratorOptions(
	theme: DungeonTheme,
	{ density, architecture }: StudioGeneratorOptions,
): StudioGeneratorOptions {
	return {
		...(density &&
			(density !== "normal" || hasRevisedFurnishing(theme)) && { density }),
		...(architecture && hasElaborateArchitecture(theme) && { architecture }),
	};
}

const roomDensity: Record<StudioDensity, RoomFurnishingDensity> = {
	sparse: "essential",
	normal: "full",
	rich: "rich",
};

export function furnishingDensity(density: StudioDensity = "normal") {
	return roomDensity[density];
}

export type PlannedRoom = {
	center: Cell;
	theme: RoomFurnishing;
	name?: string;
	intensity?: number;
};

/** Dá nome, móveis e luz a cada sala de uma planta já desenhada. */
export function furnishPlannedRooms(
	map: StudioMap,
	rooms: readonly PlannedRoom[],
	seed: number,
	density: StudioDensity,
) {
	map.roomLabels ??= [];
	for (const [index, { center, theme, name, intensity }] of rooms.entries()) {
		const room = findStudioSpace(map, center);
		if (!room) continue;
		map.roomLabels.push(studioRoomLabel(map, center, theme, name));
		const { props, effects } = furnishStudioRoom(
			map,
			room,
			theme,
			(seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0,
			furnishingDensity(density),
		);
		map.props.push(...props);
		map.effects.push(
			...effects.map((effect) => ({
				...effect,
				intensity: intensity ?? effect.intensity,
			})),
		);
	}
}
