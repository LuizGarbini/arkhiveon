import { harborRandom } from "./harbor-layout";
import type { TerrainFinish } from "./studio-finish";
import { tileNoise } from "./studio-interior-textures";

/** Lado do ladrilho de rocha, em casas. Não coincide com salas nem corredores. */
export const ROCK_GROUND_CELLS = 11;
// A planta exportada tem até 64 px por casa. Mais que isso não apareceria.
const size = 704;

const clamp = (value: number, low = 0, high = 1) =>
	Math.min(high, Math.max(low, value));
const smooth = (value: number, from: number, to: number) => {
	const t = clamp((value - from) / (to - from));
	return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Relevo de chão escavado: degraus gastos, fendas, cascalho nos baixios e
 * seixos soltos. Repete sem emenda nas quatro bordas.
 */
export function buildRockGround(size: number) {
	const random = harborRandom(48611);
	const swell = tileNoise(random, 4);
	const warp = tileNoise(random, 7);
	const ledges = tileNoise(random, 11);
	const rubble = tileNoise(random, 31);
	const grit = tileNoise(random, 97);
	const fine = tileNoise(random, 263);
	const height = new Float32Array(size * size);
	const silt = new Float32Array(size * size);
	const crack = new Float32Array(size * size);
	for (let row = 0; row < size; row++)
		for (let col = 0; col < size; col++) {
			const u = col / size;
			const v = row / size;
			const bend = warp(u, v);
			const x = u + bend * 0.07;
			const y = v + warp(v, u) * 0.07;
			const broad = swell(x, y) * 1.1 + ledges(x, y) * 0.75;
			// A pedra cede em patamares. O arredondamento evita degraus de escada.
			const step = broad * 5;
			const terrace =
				(Math.floor(step) + smooth(step - Math.floor(step), 0.62, 1)) / 5;
			const index = row * size + col;
			silt[index] = smooth(-broad + rubble(u, v) * 0.35, 0.02, 0.3);
			const seam = Math.abs(ledges(y + 0.31, x + 0.17) + rubble(u, v) * 0.16);
			crack[index] =
				(1 - smooth(seam, 0.004, 0.022)) *
				smooth(swell(y, x), -0.05, 0.2) *
				(1 - silt[index]);
			height[index] =
				mix(terrace * 0.45 + broad * 0.5, broad * 0.75, silt[index]) +
				rubble(x, y) * mix(0.16, 0.07, silt[index]) +
				grit(u, v) * 0.15 +
				fine(u, v) * 0.11 -
				crack[index] * 0.2;
		}
	const stones = Math.round(size * 2.1);
	const shade = new Float32Array(size * size);
	for (let stone = 0; stone < stones; stone++) {
		const cx = Math.floor(random() * size);
		const cy = Math.floor(random() * size);
		if (random() > 0.12 + silt[cy * size + cx] * 0.9) continue;
		const radius = (size / 1024) * (1.6 + random() ** 4 * 13);
		const stretch = 0.65 + random() * 0.35;
		const turn = random() * Math.PI;
		const tone = (random() - 0.5) * 0.5;
		const reach = Math.ceil(radius * 1.5);
		for (let dy = -reach; dy <= reach; dy++)
			for (let dx = -reach; dx <= reach; dx++) {
				const along = dx * Math.cos(turn) + dy * Math.sin(turn);
				const across = (dy * Math.cos(turn) - dx * Math.sin(turn)) / stretch;
				const gap = Math.hypot(along, across) / radius;
				if (gap > 1.45) continue;
				const index =
					((cy + dy + size) % size) * size + ((cx + dx + size) % size);
				if (gap < 1) {
					height[index] += Math.sqrt(1 - gap * gap) * radius * 0.016;
					shade[index] = tone;
				} else height[index] -= (1.45 - gap) * 0.07;
			}
	}
	const pixels = new Uint8ClampedArray(size * size * 4);
	for (let row = 0; row < size; row++)
		for (let col = 0; col < size; col++) {
			const index = row * size + col;
			const left = height[row * size + ((col + size - 1) % size)];
			const up = height[((row + size - 1) % size) * size + col];
			const slope = clamp(
				(height[index] - left + (height[index] - up)) * 5.2,
				-0.55,
				0.6,
			);
			const u = col / size;
			const v = row / size;
			const mineral = warp(v + 0.4, u);
			const moss =
				smooth(swell(u + 0.2, v + 0.6) + rubble(u, v) * 0.4, 0.2, 0.42) *
				(0.5 + silt[index] * 0.5);
			const value =
				(0.6 + height[index] * 0.3 + slope + shade[index] * 0.6) *
				(1 - crack[index] * 0.62);
			const cool = [
				mix(116, 97, mineral + 0.5),
				mix(112, 103, mineral + 0.5),
				103,
			];
			const warm = [121, 106, 84];
			const green = [78, 95, 52];
			for (let channel = 0; channel < 3; channel++)
				pixels[index * 4 + channel] =
					value *
					mix(
						mix(cool[channel], warm[channel], silt[index] * 0.75),
						green[channel],
						moss * 0.55,
					);
			pixels[index * 4 + 3] = 255;
		}
	return pixels;
}

let tile: HTMLCanvasElement | null | undefined;

function rockTile() {
	if (tile !== undefined) return tile;
	tile = null;
	if (typeof document === "undefined") return tile;
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext("2d");
	if (!ctx || typeof ImageData === "undefined") return tile;
	ctx.putImageData(new ImageData(buildRockGround(size), size, size), 0, 0);
	tile = canvas;
	return tile;
}

/** Pinta o chão natural das grutas. Devolve falso quando não há canvas. */
export function paintRockGround(
	ctx: CanvasRenderingContext2D,
	finish: TerrainFinish,
	w: number,
	h: number,
) {
	const rock = rockTile();
	const pattern = rock && ctx.createPattern(rock, "repeat");
	if (!pattern) return false;
	pattern.setTransform(
		new DOMMatrix().scaleSelf(
			(w * ROCK_GROUND_CELLS) / size,
			(h * ROCK_GROUND_CELLS) / size,
		),
	);
	ctx.save();
	ctx.beginPath();
	for (const { col, row, surface } of finish.cells)
		if (surface === "floor") ctx.rect(col * w, row * h, w + 0.4, h + 0.4);
	ctx.fillStyle = pattern;
	ctx.fill();
	ctx.restore();
	return true;
}
