import { buildTerrainFinish } from "./studio-finish";
import { type FloorInlay, studioFloorInlays } from "./studio-floor-inlays";
import { hasStudioInteriorFootprint, type StudioMap } from "./studio-model";

export type StudioCryptFloor = {
	columns: number;
	inlays?: FloorInlay[];
	rows: number;
	cells: {
		col: number;
		row: number;
		variant: number;
		shaded: boolean;
		wood?: true;
	}[];
};

export function studioCryptFloor(
	map: StudioMap,
	retainedArt: readonly StudioMap["props"][number][],
	inlays = studioFloorInlays(map),
): StudioCryptFloor | undefined {
	if (!map.finish || map.background || !map.layers.ground) return;
	const stone = map.finish.style === "crypt";
	const timber =
		hasStudioInteriorFootprint(map) &&
		!Object.values(map.tiles).includes("water");
	if (!stone && !timber) return;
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
				((stone && surface === "floor") || (timber && surface === "wood")) &&
				!art.has(`${col},${row}`),
		)
		.map(({ col, row, variant, surface }) => {
			const wood = surface === "wood";
			return {
				col,
				row,
				variant,
				shaded: wood
					? map.tiles[`${col - 1},${row}`] === "wall" ||
						map.tiles[`${col + 1},${row}`] === "wall"
					: shaded.has(`${col},${row}`),
				...(wood && { wood: true as const }),
			};
		});
	return cells.length && cells.length <= 2400
		? {
				columns: map.width,
				rows: map.height,
				cells,
				...(inlays.length && { inlays }),
			}
		: undefined;
}
