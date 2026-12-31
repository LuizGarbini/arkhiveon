import { cellAt, isBlocking, type MapGrid } from "./map-maker-grid";
import type { VTTWall } from "./walls";

/** Um trecho de parede ou porta, medido em casas (não em pixels). */
export interface MapSegment {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	kind: "wall" | "door";
}

/**
 * Paredes na fronteira entre o que tapa (parede, árvore) e o que não tapa.
 * Trechos na mesma linha e encostados viram um só. A borda do mapa não ganha
 * parede: a cena já acaba ali.
 */
function boundarySegments(grid: MapGrid): MapSegment[] {
	const segments: MapSegment[] = [];
	// Fronteiras horizontais: entre a linha y-1 e a linha y.
	for (let y = 1; y < grid.rows; y++) {
		let start = -1;
		for (let x = 0; x <= grid.columns; x++) {
			const edge =
				x < grid.columns &&
				isBlocking(cellAt(grid, x, y - 1)) !== isBlocking(cellAt(grid, x, y));
			if (edge && start < 0) start = x;
			if (!edge && start >= 0) {
				segments.push({ x1: start, y1: y, x2: x, y2: y, kind: "wall" });
				start = -1;
			}
		}
	}
	// Fronteiras verticais: entre a coluna x-1 e a coluna x.
	for (let x = 1; x < grid.columns; x++) {
		let start = -1;
		for (let y = 0; y <= grid.rows; y++) {
			const edge =
				y < grid.rows &&
				isBlocking(cellAt(grid, x - 1, y)) !== isBlocking(cellAt(grid, x, y));
			if (edge && start < 0) start = y;
			if (!edge && start >= 0) {
				segments.push({ x1: x, y1: start, x2: x, y2: y, kind: "wall" });
				start = -1;
			}
		}
	}
	return segments;
}

/** A porta atravessa o meio da casa, de um batente ao outro. */
function doorSegments(grid: MapGrid): MapSegment[] {
	const doors: MapSegment[] = [];
	for (let y = 0; y < grid.rows; y++) {
		for (let x = 0; x < grid.columns; x++) {
			if (cellAt(grid, x, y) !== "door") continue;
			const sideways =
				isBlocking(cellAt(grid, x - 1, y)) &&
				isBlocking(cellAt(grid, x + 1, y));
			doors.push(
				sideways
					? { x1: x, y1: y + 0.5, x2: x + 1, y2: y + 0.5, kind: "door" }
					: { x1: x + 0.5, y1: y, x2: x + 0.5, y2: y + 1, kind: "door" },
			);
		}
	}
	return doors;
}

/** Todas as paredes e portas de uma grade, em casas. */
export function gridSegments(grid: MapGrid): MapSegment[] {
	return [...boundarySegments(grid), ...doorSegments(grid)];
}

/**
 * Os trechos viram paredes da mesa (pixels da cena), com ids novos. As portas
 * nascem fechadas. O `sceneId` é trocado por quem cria a cena.
 */
export function toSceneWalls(
	segments: readonly MapSegment[],
	cell: number,
	sceneId = "map-maker",
): VTTWall[] {
	return segments.map((segment) => ({
		id: crypto.randomUUID(),
		sceneId,
		x1: segment.x1 * cell,
		y1: segment.y1 * cell,
		x2: segment.x2 * cell,
		y2: segment.y2 * cell,
		...(segment.kind === "door"
			? { kind: "door" as const, isOpen: false }
			: {}),
	}));
}
