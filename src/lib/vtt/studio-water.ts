/** Coordinates refer to the whole map image, in hundred-thousandths. */
export type StudioWaterBand = [
	left: number,
	top: number,
	right: number,
	bottom: number,
];

export const STUDIO_WATER_SCALE = 100_000;
const maxBands = 7_200;

export function readStudioWater(value: unknown): StudioWaterBand[] | undefined {
	if (!Array.isArray(value) || value.length > maxBands) return undefined;
	const bands: StudioWaterBand[] = [];
	for (const band of value) {
		if (!Array.isArray(band) || band.length !== 4) continue;
		const [left, top, right, bottom] = band;
		if (
			[...band].every(
				(n) => Number.isInteger(n) && n >= 0 && n <= STUDIO_WATER_SCALE,
			) &&
			left < right &&
			top < bottom
		)
			bands.push([left, top, right, bottom]);
	}
	return bands.length ? bands : undefined;
}

export function cropStudioWater(
	bands: readonly StudioWaterBand[] | undefined,
	top: number,
	bottom: number,
	height: number,
) {
	if (!bands?.length || top >= bottom || height <= 0) return undefined;
	const start = (top / height) * STUDIO_WATER_SCALE;
	const end = (bottom / height) * STUDIO_WATER_SCALE;
	const crop = (y: number) =>
		Math.round(((y - start) / (end - start)) * STUDIO_WATER_SCALE);
	const result: StudioWaterBand[] = [];
	for (const [left, y1, right, y2] of bands) {
		const low = crop(Math.max(y1, start));
		const high = crop(Math.min(y2, end));
		if (low < high) result.push([left, low, right, high]);
	}
	return result.length ? result : undefined;
}
