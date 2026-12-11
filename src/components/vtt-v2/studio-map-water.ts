import {
	STUDIO_WATER_SCALE,
	type StudioWaterBand,
} from "@/lib/vtt/studio-water";
import type { StudioMap } from "./studio-model";

export function studioMapWater(map: StudioMap): StudioWaterBand[] | undefined {
	if (!map.layers.ground) return undefined;
	const bands: StudioWaterBand[] = [];
	for (let row = 0; row < map.height; row++) {
		let left = -1;
		for (let col = 0; col <= map.width; col++) {
			if (col < map.width && map.tiles[`${col},${row}`] === "water") {
				if (left === -1) left = col;
			} else if (left !== -1) {
				bands.push([
					Math.round((left / map.width) * STUDIO_WATER_SCALE),
					Math.round((row / map.height) * STUDIO_WATER_SCALE),
					Math.round((col / map.width) * STUDIO_WATER_SCALE),
					Math.round(((row + 1) / map.height) * STUDIO_WATER_SCALE),
				]);
				left = -1;
			}
		}
	}
	return bands.length ? bands : undefined;
}
