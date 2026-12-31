/**
 * A grade de casas do gerador de mapas: o que cada casa é, o que barra a
 * visão e por onde dá para andar. Tudo puro, sem canvas.
 */

export type MapCell =
	| "floor"
	| "wall"
	| "water"
	| "grass"
	| "tree"
	| "path"
	| "door"
	| "sand"
	| "wood"
	| "snow";

export interface MapGrid {
	columns: number;
	rows: number;
	/** Casas em linhas, da esquerda para a direita e de cima para baixo. */
	cells: MapCell[];
}

/** Lado da casa na imagem pintada (px), o mesmo da cena em branco. */
export const MAP_MAKER_CELL = 70;

export function newGrid(columns: number, rows: number, fill: MapCell): MapGrid {
	return {
		columns,
		rows,
		cells: new Array<MapCell>(columns * rows).fill(fill),
	};
}

export function inGrid(grid: MapGrid, x: number, y: number): boolean {
	return x >= 0 && y >= 0 && x < grid.columns && y < grid.rows;
}

/** A casa em (x, y). Fora da grade devolve `null`. */
export function cellAt(grid: MapGrid, x: number, y: number): MapCell | null {
	return inGrid(grid, x, y) ? grid.cells[y * grid.columns + x] : null;
}

export function setCell(grid: MapGrid, x: number, y: number, cell: MapCell) {
	if (inGrid(grid, x, y)) grid.cells[y * grid.columns + x] = cell;
}

/** Parede e árvore tapam a visão e o caminho. */
export function isBlocking(cell: MapCell | null): boolean {
	return cell === "wall" || cell === "tree";
}

/** Dá para andar: tudo que não tapa e não é água. A porta conta (ela abre). */
export function isWalkable(cell: MapCell | null): boolean {
	return cell !== null && !isBlocking(cell) && cell !== "water";
}

const STEPS = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;

/**
 * As regiões de casas andáveis ligadas entre si (vizinhança em cruz), cada uma
 * como lista de índices. A maior vem primeiro.
 */
export function walkableRegions(grid: MapGrid): number[][] {
	const seen = new Uint8Array(grid.cells.length);
	const regions: number[][] = [];
	for (let start = 0; start < grid.cells.length; start++) {
		if (seen[start] || !isWalkable(grid.cells[start])) continue;
		const region = [start];
		seen[start] = 1;
		for (let head = 0; head < region.length; head++) {
			const x = region[head] % grid.columns;
			const y = Math.floor(region[head] / grid.columns);
			for (const [dx, dy] of STEPS) {
				const nx = x + dx;
				const ny = y + dy;
				if (!inGrid(grid, nx, ny)) continue;
				const next = ny * grid.columns + nx;
				if (seen[next] || !isWalkable(grid.cells[next])) continue;
				seen[next] = 1;
				region.push(next);
			}
		}
		regions.push(region);
	}
	return regions.sort((a, b) => b.length - a.length);
}

/** Toda casa andável alcança todas as outras? */
export function isConnected(grid: MapGrid): boolean {
	return walkableRegions(grid).length <= 1;
}

/** Gerador de números com semente (mulberry32): mesma semente, mesmo mapa. */
export function seededRandom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Ruído fixo por casa (0 a 1), para a pintura não parecer planilha. */
export function cellNoise(x: number, y: number, salt = 0): number {
	let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
