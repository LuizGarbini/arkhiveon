import type { Cell, StudioMap, Surface, Tiles } from "./studio-model";

export const FINISH_STYLES = {
	harbor: {
		label: "Porto de pedra",
		description: "Cais úmido, terra batida e correnteza azul.",
	},
	stonework: {
		label: "Alvenaria de fortaleza",
		description: "Pedra seca, madeira escura e sombras junto às paredes.",
	},
	crypt: {
		label: "Lajes de cripta",
		description:
			"Ardósia em fiadas desencontradas e pedra escura junto às paredes.",
	},
	cavern: {
		label: "Caverna inundada",
		description: "Rocha escura, musgo e água esverdeada.",
	},
} as const;

export type FinishStyle = keyof typeof FINISH_STYLES;
export type MapFinish = {
	style: FinishStyle;
	seed: number;
	origin?: Cell;
	localSeeds?: Record<string, number>;
	/** Exclusive upper bounds, relative to the finish origin. */
	wetArea?: { left: number; top: number; right: number; bottom: number };
};

const sides = [
	{ side: "west", dx: -1, dy: 0 },
	{ side: "east", dx: 1, dy: 0 },
	{ side: "north", dx: 0, dy: -1 },
	{ side: "south", dx: 0, dy: 1 },
] as const;

type TerrainCell = Cell & {
	surface: Surface;
	variant: number;
	wetness?: number;
};
type TerrainEdge = TerrainCell & {
	side: (typeof sides)[number]["side"];
	kind: "shore" | "bridge" | "path" | "masonry" | "cliff";
};

export type TerrainFinish = {
	style: FinishStyle;
	cells: TerrainCell[];
	edges: TerrainEdge[];
	water: Cell[];
};

export function buildTerrainFinish(
	map: Pick<StudioMap, "width" | "height" | "tiles">,
	finish: MapFinish,
): TerrainFinish {
	const cells: TerrainCell[] = [];
	const edges: TerrainEdge[] = [];
	const water: Cell[] = [];

	for (const [key, surface] of Object.entries(map.tiles)) {
		const [col, row] = key.split(",").map(Number);
		if (
			!Number.isInteger(col) ||
			!Number.isInteger(row) ||
			col < 0 ||
			row < 0 ||
			col >= map.width ||
			row >= map.height
		)
			continue;

		const localCol = col - (finish.origin?.col ?? 0);
		const localRow = row - (finish.origin?.row ?? 0);
		const hash =
			Math.imul(localCol + 1, 374761393) ^
			Math.imul(localRow + 1, 668265263) ^
			Math.imul(finish.localSeeds?.[key] ?? finish.seed, 1597334677);
		const variant = ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
		const area = finish.wetArea;
		const wet =
			area &&
			(surface === "pavers" || surface === "wood") &&
			localCol >= area.left &&
			localCol < area.right &&
			localRow >= area.top &&
			localRow < area.bottom;
		const patch = wet
			? 0.53 +
				Math.sin(localCol * 0.69 + localRow * 0.36 + (finish.seed % 127)) *
					0.18 +
				Math.cos(localRow * 0.55 - localCol * 0.3) * 0.13 +
				variant * 0.15
			: undefined;
		const cell: TerrainCell = {
			col,
			row,
			surface,
			variant,
			...(patch === undefined ? {} : { wetness: patch }),
		};
		cells.push(cell);
		if (surface === "water") water.push({ col, row });

		for (const { side, dx, dy } of sides) {
			const neighbor = map.tiles[`${col + dx},${row + dy}`];
			if (!neighbor && finish.style === "cavern" && surface === "wall") {
				edges.push({ ...cell, side, kind: "cliff" });
			}
			if (!neighbor || neighbor === surface) continue;
			if (surface === "water") {
				edges.push({
					...cell,
					side,
					kind: neighbor === "wood" ? "bridge" : "shore",
				});
			} else if (surface === "dirt" && neighbor === "grass") {
				edges.push({ ...cell, side, kind: "path" });
			} else if (
				(surface === "floor" ||
					surface === "pavers" ||
					(surface === "wood" && finish.style === "stonework")) &&
				neighbor === "wall"
			) {
				edges.push({ ...cell, side, kind: "masonry" });
			}
		}
	}
	return { style: finish.style, cells, edges, water };
}

export function varyTerrainArea(
	finish: MapFinish,
	tiles: Tiles,
	start: Cell,
	end: Cell,
): MapFinish {
	const left = Math.min(start.col, end.col);
	const right = Math.max(start.col, end.col);
	const top = Math.min(start.row, end.row);
	const bottom = Math.max(start.row, end.row);
	const localSeeds = { ...finish.localSeeds };
	let changed = false;
	for (let row = top; row <= bottom; row++) {
		for (let col = left; col <= right; col++) {
			const key = `${col},${row}`;
			if (!tiles[key]) continue;
			localSeeds[key] = ((localSeeds[key] ?? finish.seed) + 1) >>> 0;
			changed = true;
		}
	}
	return changed ? { ...finish, localSeeds } : finish;
}
