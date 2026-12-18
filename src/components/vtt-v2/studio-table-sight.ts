import {
	createExploredGrid,
	type ExploredGrid,
	type ExploredRect,
	exploredMeta,
	exploredRuns,
	markPolygon,
	sameExploredMeta,
} from "@/lib/vtt/explored";
import { visibilityPolygon } from "@/lib/vtt/vision";
import { blockingWalls, type WallPoint } from "@/lib/vtt/walls";
import type { StudioTableScene } from "./studio-table-model";

/** Alcance da visão na mesa de teste, em casas. Nas fichas reais vale a da ficha. */
export const TABLE_SIGHT_CELLS = 12;

/** Margem que deixa ver a espessura da parede, e não só metade dela. */
const WALL_MARGIN = 0.4;

/** O que a peça enxerga de um ponto, recortado por paredes e portas fechadas. */
export function tableSight(
	{ walls, cell }: Pick<StudioTableScene, "walls" | "cell">,
	from: WallPoint,
) {
	return visibilityPolygon(
		from,
		TABLE_SIGHT_CELLS * cell,
		blockingWalls(walls),
	);
}

/** Estica o contorno até o fundo das paredes, em coordenadas do recorte. */
export function sightOutline(
	{ cell, top }: Pick<StudioTableScene, "cell" | "top">,
	from: WallPoint,
	polygon: readonly WallPoint[],
) {
	return polygon.map(({ x, y }) => {
		const dx = x - from.x;
		const dy = y - from.y;
		const far = Math.hypot(dx, dy) || 1;
		const reach = (far + cell * WALL_MARGIN) / far;
		return { x: from.x + dx * reach, y: from.y + dy * reach - top };
	});
}

export type TableMemory = { grid: ExploredGrid; rects: ExploredRect[] };

/** Soma o que foi visto agora ao que o grupo já conhece. A memória anterior não
 * muda; volta a mesma quando não há nada novo. */
export function rememberSight(
	scene: Pick<StudioTableScene, "width" | "top" | "bottom" | "cell">,
	memory: TableMemory | null,
	outlines: readonly (readonly WallPoint[])[],
): TableMemory {
	const meta = exploredMeta(scene.width, scene.bottom - scene.top, scene.cell);
	const known = memory && sameExploredMeta(memory.grid, meta) ? memory : null;
	const grid = known
		? { ...known.grid, bits: known.grid.bits.slice() }
		: createExploredGrid(meta);
	let fresh = 0;
	for (const outline of outlines) fresh += markPolygon(grid, outline).length;
	return known && !fresh ? known : { grid, rects: exploredRuns(grid) };
}
