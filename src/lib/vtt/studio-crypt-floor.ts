import type { StudioCryptFloor } from "@/components/vtt-v2/studio-crypt-floor-layout";
import {
	type FloorInlay,
	floorMotifs,
	maxFloorInlays,
	sharesFloorCell,
} from "@/components/vtt-v2/studio-floor-inlays";

const maxGridSize = 120;
const maxCells = 2400;

function isGridIndex(value: unknown, limit: number): value is number {
	return (
		typeof value === "number" &&
		Number.isInteger(value) &&
		value >= 0 &&
		value < limit
	);
}

export function readStudioCryptFloor(
	value: unknown,
): StudioCryptFloor | undefined {
	if (!value || typeof value !== "object") return;
	const { columns, rows, cells, inlays } = value as Record<string, unknown>;
	if (
		!isGridIndex(columns, maxGridSize + 1) ||
		columns < 1 ||
		!isGridIndex(rows, maxGridSize + 1) ||
		rows < 1 ||
		!Array.isArray(cells) ||
		!cells.length ||
		cells.length > maxCells
	)
		return;

	const validated: StudioCryptFloor["cells"] = [];
	const occupied = new Set<number>();
	for (const entry of cells) {
		if (!entry || typeof entry !== "object") return;
		const { col, row, variant, shaded, wood } = entry as Record<
			string,
			unknown
		>;
		if (
			!isGridIndex(col, columns) ||
			!isGridIndex(row, rows) ||
			typeof variant !== "number" ||
			!Number.isFinite(variant) ||
			variant < 0 ||
			variant > 1 ||
			typeof shaded !== "boolean" ||
			(wood !== undefined && wood !== true)
		)
			return;
		const index = row * columns + col;
		if (occupied.has(index)) return;
		occupied.add(index);
		validated.push({ col, row, variant, shaded, ...(wood && { wood }) });
	}
	// O piso continua legível se uma versão futura trouxer outro ornamento.
	const ornaments: FloorInlay[] = [];
	if (Array.isArray(inlays) && inlays.length <= maxFloorInlays) {
		for (const record of inlays) {
			if (!record || typeof record !== "object") continue;
			const { col, row, radius, motif } = record;
			if (
				!isGridIndex(col, columns) ||
				!isGridIndex(row, rows) ||
				typeof radius !== "number" ||
				!Number.isFinite(radius) ||
				radius < 1 ||
				radius > 2.5 ||
				!floorMotifs.includes(motif)
			)
				continue;
			const mark = { col, row, radius, motif };
			if (!sharesFloorCell(mark, ornaments)) ornaments.push(mark);
		}
	}
	return {
		columns,
		rows,
		cells: validated,
		...(ornaments.length && { inlays: ornaments }),
	};
}
