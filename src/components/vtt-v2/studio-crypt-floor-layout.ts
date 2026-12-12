import { buildTerrainFinish } from "./studio-finish";
import type { StudioMap } from "./studio-model";

export type StudioCryptFloor = {
	columns: number;
	rows: number;
	cells: { col: number; row: number; variant: number; shaded: boolean }[];
};

export function studioCryptFloor(
	map: StudioMap,
	retainedArt: readonly StudioMap["props"][number][],
): StudioCryptFloor | undefined {
	if (map.finish?.style !== "crypt" || map.background || !map.layers.ground)
		return;
	const terrain = buildTerrainFinish(map, map.finish);
	const shaded = new Set(
		terrain.edges
			.filter(({ kind }) => kind === "masonry")
			.map(({ col, row }) => `${col},${row}`),
	);
	const art = new Set<string>();
	for (const prop of retainedArt) {
		if (
			!map.layers[prop.layer] ||
			!prop.visible ||
			prop.audience !== "everyone"
		)
			continue;
		// Preserve decals and flat objects baked into the image, including rotated art.
		const extent = (Math.SQRT2 * prop.size) / 2 + 0.14;
		const x = prop.point.x * map.width;
		const y = prop.point.y * map.height;
		for (
			let row = Math.max(0, Math.floor(y - extent));
			row <= Math.min(map.height - 1, y + extent);
			row++
		)
			for (
				let col = Math.max(0, Math.floor(x - extent));
				col <= Math.min(map.width - 1, x + extent);
				col++
			)
				art.add(`${col},${row}`);
	}
	const cells = terrain.cells
		.filter(
			({ col, row, surface }) =>
				surface === "floor" && !art.has(`${col},${row}`),
		)
		.map(({ col, row, variant }) => ({
			col,
			row,
			variant,
			shaded: shaded.has(`${col},${row}`),
		}));
	return cells.length && cells.length <= 2400
		? { columns: map.width, rows: map.height, cells }
		: undefined;
}
