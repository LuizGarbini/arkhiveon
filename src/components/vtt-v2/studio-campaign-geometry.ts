import type { VTTWall } from "@/lib/vtt/walls";
import type { StudioMap } from "./studio-model";

type Segment = Pick<VTTWall, "x1" | "y1" | "x2" | "y2" | "kind" | "isOpen">;

const adjacent = [
	[-1, 0],
	[1, 0],
	[0, -1],
	[0, 1],
] as const;

/** Converte células em segmentos no mesmo sistema de coordenadas da imagem. */
export function studioMapWalls(
	map: Pick<StudioMap, "tiles" | "width" | "height" | "layers">,
	width: number,
	height: number,
): Segment[] {
	if (!map.layers.ground) return [];
	const sx = width / map.width;
	const sy = height / map.height;
	const segments: Segment[] = [];
	for (const [key, tile] of Object.entries(map.tiles)) {
		if (tile !== "wall" && tile !== "door") continue;
		const [col, row] = key.split(",").map(Number);
		const neighbors = adjacent.filter(([dx, dy]) => {
			const neighbor = map.tiles[`${col + dx},${row + dy}`];
			return neighbor === "wall" || neighbor === "door";
		});
		const x = col + 0.5;
		const y = row + 0.5;
		function line(dx1: number, dy1: number, dx2: number, dy2: number) {
			segments.push({
				x1: (x + dx1) * sx,
				y1: (y + dy1) * sy,
				x2: (x + dx2) * sx,
				y2: (y + dy2) * sy,
				kind: tile === "door" ? "door" : "wall",
			});
		}
		if (tile === "door" || !neighbors.length) {
			const horizontal = neighbors.filter(([dx]) => dx !== 0).length;
			const vertical = neighbors.length - horizontal;
			if (horizontal >= vertical) line(-0.5, 0, 0.5, 0);
			else line(0, -0.5, 0, 0.5);
		} else {
			for (const [dx, dy] of neighbors) line(0, 0, dx / 2, dy / 2);
			if (neighbors.length === 1) {
				const [dx, dy] = neighbors[0];
				line(-dx / 2, -dy / 2, 0, 0);
			}
		}
	}
	const doors = segments.filter(({ kind }) => kind === "door");
	const wallLines = new Map<number, Segment[]>();
	const horizontal = (segment: Segment) => segment.y1 === segment.y2;
	for (const segment of segments) {
		if (segment.kind === "door") continue;
		const alongRow = horizontal(segment);
		const line = (alongRow ? segment.y1 : segment.x1) * (alongRow ? 1 : -1);
		const batch = wallLines.get(line) ?? [];
		batch.push(segment);
		wallLines.set(line, batch);
	}
	const walls = [...wallLines.values()].flatMap((batch) => {
		const alongRow = horizontal(batch[0]);
		const intervals = batch
			.map(({ x1, x2, y1, y2 }) => {
				const from = alongRow ? x1 : y1;
				const to = alongRow ? x2 : y2;
				return { from: Math.min(from, to), to: Math.max(from, to) };
			})
			.sort((a, b) => a.from - b.from);
		const merged: typeof intervals = [];
		for (const interval of intervals) {
			const previous = merged.at(-1);
			if (previous && interval.from <= previous.to)
				previous.to = Math.max(previous.to, interval.to);
			else merged.push(interval);
		}
		const fixed = alongRow ? batch[0].y1 : batch[0].x1;
		return merged.map(
			({ from, to }): Segment =>
				alongRow
					? { x1: from, x2: to, y1: fixed, y2: fixed, kind: "wall" }
					: { x1: fixed, x2: fixed, y1: from, y2: to, kind: "wall" },
		);
	});
	return [...walls, ...doors];
}

export function studioSceneGrid(
	width: number,
	height: number,
	columns: number,
	rows: number,
) {
	const size = width / columns;
	return {
		size: Math.min(400, Math.max(10, size)),
		visible:
			Math.abs(height - rows * size) <= size * 0.25 &&
			size >= 10 &&
			size <= 400,
	};
}
