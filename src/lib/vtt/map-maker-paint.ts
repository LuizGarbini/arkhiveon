import {
	cellAt,
	cellNoise,
	isBlocking,
	MAP_MAKER_CELL,
	type MapCell,
	type MapGrid,
} from "./map-maker-grid";

/**
 * Pinta a grade do gerador numa imagem: cores chapadas e calmas, com um
 * ruído leve por casa para não parecer planilha. Sem imagens de fora.
 */

/** Matiz, saturação e luz de cada chão. */
const GROUND: Record<MapCell, [number, number, number]> = {
	floor: [35, 8, 58],
	wall: [240, 6, 17],
	water: [205, 38, 46],
	grass: [98, 26, 40],
	tree: [98, 26, 37],
	path: [34, 30, 55],
	door: [35, 8, 58],
	sand: [42, 42, 70],
	wood: [28, 32, 42],
	snow: [210, 25, 90],
};

function hsl([h, s, l]: [number, number, number], shift = 0, alpha = 1) {
	return `hsl(${h} ${s}% ${Math.max(0, Math.min(100, l + shift))}% / ${alpha})`;
}

/** O chão por baixo da porta: o mesmo do cômodo ao lado. */
function doorGround(grid: MapGrid, x: number, y: number): MapCell {
	for (const [dx, dy] of [
		[0, -1],
		[0, 1],
		[-1, 0],
		[1, 0],
	]) {
		const near = cellAt(grid, x + dx, y + dy);
		if (near === "wood" || near === "floor") return near;
	}
	return "floor";
}

function paintGround(
	ctx: CanvasRenderingContext2D,
	kind: MapCell,
	x: number,
	y: number,
	c: number,
) {
	const px = x * c;
	const py = y * c;
	const tone = (cellNoise(x, y) - 0.5) * (kind === "wall" ? 2.5 : 3.5);
	ctx.fillStyle = hsl(GROUND[kind], tone);
	ctx.fillRect(px, py, c, c);
	if (kind === "wall") return;

	if (kind === "wood") {
		// Tábuas deitadas, com a emenda num ponto diferente em cada casa.
		ctx.fillStyle = hsl(GROUND.wood, -9, 0.55);
		const plank = c / 3;
		for (let i = 0; i < 3; i++) {
			ctx.fillRect(px, py + i * plank, c, Math.max(1, c * 0.02));
			const seam = cellNoise(x, y, i + 1) * c * 0.8;
			ctx.fillRect(px + seam, py + i * plank, Math.max(1, c * 0.02), plank);
		}
		return;
	}
	if (kind === "water") {
		ctx.strokeStyle = hsl(GROUND.water, 14, 0.5);
		ctx.lineWidth = Math.max(1, c * 0.035);
		for (let i = 0; i < 2; i++) {
			const wx = px + cellNoise(x, y, i + 1) * c * 0.55;
			const wy = py + (0.3 + i * 0.4) * c;
			ctx.beginPath();
			ctx.moveTo(wx, wy);
			ctx.quadraticCurveTo(wx + c * 0.12, wy - c * 0.06, wx + c * 0.28, wy);
			ctx.stroke();
		}
		return;
	}
	if (kind === "floor") {
		// Laje: um filete claro em cima e à esquerda separa as pedras.
		ctx.fillStyle = hsl(GROUND.floor, 7, 0.5);
		ctx.fillRect(px, py, c, Math.max(1, c * 0.025));
		ctx.fillRect(px, py, Math.max(1, c * 0.025), c);
	}
	// Pintas miúdas: tufos na grama, grãos na areia, pedrisco na pedra.
	const marks = kind === "snow" ? 2 : 4;
	for (let i = 0; i < marks; i++) {
		const mx = px + cellNoise(x, y, i * 2 + 3) * c * 0.9;
		const my = py + cellNoise(x, y, i * 2 + 4) * c * 0.9;
		const size = Math.max(1, c * (0.03 + cellNoise(x, y, i + 11) * 0.04));
		ctx.fillStyle = hsl(GROUND[kind], i % 2 ? 6 : -7, 0.6);
		ctx.fillRect(mx, my, size, size);
	}
}

function paintTree(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	c: number,
) {
	const cx = (x + 0.5 + (cellNoise(x, y, 21) - 0.5) * 0.2) * c;
	const cy = (y + 0.5 + (cellNoise(x, y, 22) - 0.5) * 0.2) * c;
	const radius = c * (0.56 + cellNoise(x, y, 23) * 0.12);
	ctx.fillStyle = "hsl(125 30% 22%)";
	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "hsl(112 30% 30%)";
	ctx.beginPath();
	ctx.arc(cx - radius * 0.2, cy - radius * 0.22, radius * 0.6, 0, Math.PI * 2);
	ctx.fill();
}

function paintDoor(
	ctx: CanvasRenderingContext2D,
	grid: MapGrid,
	x: number,
	y: number,
	c: number,
) {
	const sideways =
		isBlocking(cellAt(grid, x - 1, y)) && isBlocking(cellAt(grid, x + 1, y));
	const thick = c * 0.2;
	ctx.fillStyle = "hsl(25 45% 27%)";
	if (sideways) ctx.fillRect(x * c, (y + 0.5) * c - thick / 2, c, thick);
	else ctx.fillRect((x + 0.5) * c - thick / 2, y * c, thick, c);
}

/** Contorno escuro onde a parede encontra o chão: dá leitura sem brilho. */
function paintWallEdges(
	ctx: CanvasRenderingContext2D,
	grid: MapGrid,
	c: number,
) {
	ctx.strokeStyle = "hsl(240 8% 9% / 0.85)";
	ctx.lineWidth = Math.max(1, c * 0.06);
	ctx.beginPath();
	for (let y = 0; y < grid.rows; y++) {
		for (let x = 0; x < grid.columns; x++) {
			if (cellAt(grid, x, y) !== "wall") continue;
			const right = cellAt(grid, x + 1, y);
			const down = cellAt(grid, x, y + 1);
			const left = cellAt(grid, x - 1, y);
			const up = cellAt(grid, x, y - 1);
			if (right && right !== "wall") {
				ctx.moveTo((x + 1) * c, y * c);
				ctx.lineTo((x + 1) * c, (y + 1) * c);
			}
			if (left && left !== "wall") {
				ctx.moveTo(x * c, y * c);
				ctx.lineTo(x * c, (y + 1) * c);
			}
			if (down && down !== "wall") {
				ctx.moveTo(x * c, (y + 1) * c);
				ctx.lineTo((x + 1) * c, (y + 1) * c);
			}
			if (up && up !== "wall") {
				ctx.moveTo(x * c, y * c);
				ctx.lineTo((x + 1) * c, y * c);
			}
		}
	}
	ctx.stroke();
}

/**
 * Pinta a grade num canvas novo, com `cell` pixels por casa. Devolve `null`
 * onde não há canvas 2D (testes, navegador muito antigo).
 */
export function paintMap(
	grid: MapGrid,
	cell: number = MAP_MAKER_CELL,
): HTMLCanvasElement | null {
	if (typeof document === "undefined") return null;
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(grid.columns * cell);
	canvas.height = Math.round(grid.rows * cell);
	let ctx: CanvasRenderingContext2D | null = null;
	try {
		ctx = canvas.getContext("2d");
	} catch {
		return null;
	}
	if (!ctx) return null;

	for (let y = 0; y < grid.rows; y++) {
		for (let x = 0; x < grid.columns; x++) {
			const kind = cellAt(grid, x, y) ?? "floor";
			paintGround(
				ctx,
				kind === "door" ? doorGround(grid, x, y) : kind,
				x,
				y,
				cell,
			);
		}
	}
	paintWallEdges(ctx, grid, cell);
	for (let y = 0; y < grid.rows; y++) {
		for (let x = 0; x < grid.columns; x++) {
			const kind = cellAt(grid, x, y);
			if (kind === "door") paintDoor(ctx, grid, x, y, cell);
			if (kind === "tree") paintTree(ctx, x, y, cell);
		}
	}
	return canvas;
}

/** Imagem pequena para a prévia do diálogo, ou `null` sem canvas. */
export function mapPreviewUrl(grid: MapGrid, cell = 20): string | null {
	const canvas = paintMap(grid, cell);
	if (!canvas) return null;
	try {
		return canvas.toDataURL("image/png");
	} catch {
		return null;
	}
}

function canvasBlob(
	canvas: HTMLCanvasElement,
	type: string,
	quality?: number,
): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** O mapa pintado em tamanho de mesa, pronto para enviar à campanha. */
export async function mapBlob(
	grid: MapGrid,
	cell: number = MAP_MAKER_CELL,
): Promise<Blob> {
	const canvas = paintMap(grid, cell);
	const blob = canvas
		? ((await canvasBlob(canvas, "image/webp", 0.92)) ??
			(await canvasBlob(canvas, "image/png")))
		: null;
	if (!blob) throw new Error("Não foi possível pintar o mapa neste navegador.");
	return blob;
}
