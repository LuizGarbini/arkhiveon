import type { Cell, StudioMap } from "./studio-model";
import type { RoomFurnishing } from "./studio-room-furnishing";

export const floorMotifs = ["compass", "rose", "vigil", "sun"] as const;
export type FloorMotif = (typeof floorMotifs)[number];
export type FloorChoice = FloorMotif | "none" | "auto";
export type FloorInlay = Cell & { radius: number; motif: FloorMotif };
export const maxFloorInlays = 32;

const designs: Partial<Record<RoomFurnishing, [FloorMotif, number]>> = {
	cryptVestibule: ["compass", 1.82],
	chapel: ["rose", 2.02],
	ossuary: ["vigil", 1.37],
	cryptSanctum: ["sun", 2.36],
	arcaneLab: ["compass", 1.62],
};

// Cada grupo de lajes recebe apenas uma coordenada de textura por célula.
function distanceToCell(center: Cell, cell: Cell) {
	return Math.hypot(
		Math.max(0, Math.abs(center.col - cell.col) - 0.5),
		Math.max(0, Math.abs(center.row - cell.row) - 0.5),
	);
}

export function inlayTouchesCell(mark: FloorInlay, cell: Cell) {
	return distanceToCell(mark, cell) < mark.radius;
}

export function sharesFloorCell(
	mark: FloorInlay,
	others: readonly FloorInlay[],
) {
	return others.some((other) => {
		if (
			Math.abs(mark.col - other.col) > 4 ||
			Math.abs(mark.row - other.row) > 4
		)
			return false;
		for (let col = mark.col - 2; col <= mark.col + 2; col++) {
			for (let row = mark.row - 2; row <= mark.row + 2; row++) {
				if (
					inlayTouchesCell(mark, { col, row }) &&
					inlayTouchesCell(other, { col, row })
				)
					return true;
			}
		}
		return false;
	});
}

export function studioFloorInlays(
	map: Pick<
		StudioMap,
		"width" | "height" | "tiles" | "roomLabels" | "finish" | "background"
	> & { layers: { ground: boolean } },
): FloorInlay[] {
	const result: FloorInlay[] = [];
	if (map.finish?.style !== "crypt" || !map.layers.ground || map.background)
		return result;
	for (const { purpose, point, motif: choice } of map.roomLabels ?? []) {
		if (choice === "none") continue;
		const design =
			purpose && Object.hasOwn(designs, purpose) ? designs[purpose] : undefined;
		const motif = choice ?? design?.[0];
		if (!motif || !floorMotifs.includes(motif)) continue;
		const limit = design?.[1] ?? 2.02;
		const col = Math.floor(point.x * map.width);
		const row = Math.floor(point.y * map.height);
		if (
			!Number.isInteger(col) ||
			!Number.isInteger(row) ||
			col < 0 ||
			row < 0 ||
			col >= map.width ||
			row >= map.height
		)
			continue;
		// A distância é até a aresta ou o canto da célula, inclusive nas salas recortadas.
		let radius = limit;
		for (let dy = -2; dy <= 2; dy++) {
			for (let dx = -2; dx <= 2; dx++) {
				const x = col + dx,
					y = row + dy;
				if (
					x >= 0 &&
					y >= 0 &&
					x < map.width &&
					y < map.height &&
					map.tiles[`${x},${y}`] === "floor"
				)
					continue;
				radius = Math.min(
					radius,
					distanceToCell({ col, row }, { col: x, row: y }) - 0.12,
				);
			}
		}
		if (radius < 1) continue;
		const mark = {
			col,
			row,
			motif,
			radius: Math.floor(radius * 100 + 1e-6) / 100,
		};
		if (sharesFloorCell(mark, result)) continue;
		result.push(mark);
		if (result.length === maxFloorInlays) break;
	}
	return result;
}
