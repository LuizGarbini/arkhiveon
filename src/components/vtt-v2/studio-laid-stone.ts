import { harborRandom } from "./harbor-layout";
import type { TerrainFinish } from "./studio-finish";
import { tileNoise } from "./studio-interior-textures";

/** Lado do ladrilho de pedra assentada, em casas. */
const span = 8;
// A planta exportada tem até 64 px por casa. Um pouco mais ajuda a vista próxima.
const size = 640;

type Laying = {
	seed: number;
	/** Módulos por casa. As pedras ocupam um ou mais módulos. */
	modules: number;
	/** Largura, altura e peso de cada formato, em módulos. */
	shapes: readonly (readonly [number, number, number])[];
	joint: number;
	tone: readonly [number, number, number];
	warm: readonly [number, number, number];
	grout: readonly [number, number, number];
	relief: number;
	/** Quanto o tom muda de uma pedra para a outra. */
	contrast: number;
};

export const LAID_STONE = {
	slabs: {
		seed: 9203,
		modules: 2,
		shapes: [
			[2, 2, 3],
			[3, 2, 3],
			[2, 3, 2],
			[2, 1, 2],
			[1, 2, 2],
			[1, 1, 1],
		],
		joint: 0.035,
		tone: [101, 99, 101],
		warm: [118, 106, 90],
		grout: [38, 35, 33],
		relief: 1,
		contrast: 0.2,
	},
	setts: {
		seed: 6151,
		modules: 3,
		shapes: [
			[2, 1, 5],
			[1, 1, 3],
			[2, 2, 1],
			[3, 1, 1],
		],
		joint: 0.036,
		tone: [128, 118, 103],
		warm: [143, 121, 94],
		grout: [46, 40, 33],
		relief: 1.5,
		contrast: 0.2,
	},
} satisfies Record<string, Laying>;

type LaidStone = keyof typeof LAID_STONE;

/** Cobre o ladrilho inteiro com pedras que atravessam as bordas sem emenda. */
export function layStones({ seed, modules, shapes }: Laying) {
	const random = harborRandom(seed);
	const side = span * modules;
	const owner = new Int16Array(side * side).fill(-1);
	const stones: { col: number; row: number; width: number; height: number }[] =
		[];
	const total = shapes.reduce((sum, [, , weight]) => sum + weight, 0);
	const free = (col: number, row: number, width: number, height: number) => {
		for (let y = 0; y < height; y++)
			for (let x = 0; x < width; x++)
				if (owner[((row + y) % side) * side + ((col + x) % side)] >= 0)
					return false;
		return true;
	};
	for (let row = 0; row < side; row++)
		for (let col = 0; col < side; col++) {
			if (owner[row * side + col] >= 0) continue;
			let pick = random() * total;
			let [width, height] = [1, 1];
			for (const [w, h, weight] of shapes) {
				pick -= weight;
				if (pick > 0) continue;
				if (free(col, row, w, h)) [width, height] = [w, h];
				break;
			}
			for (let y = 0; y < height; y++)
				for (let x = 0; x < width; x++)
					owner[((row + y) % side) * side + ((col + x) % side)] = stones.length;
			stones.push({ col, row, width, height });
		}
	return { side, owner, stones };
}

const clamp = (value: number, low = 0, high = 1) =>
	Math.min(high, Math.max(low, value));
const smooth = (value: number, from: number, to: number) => {
	const t = clamp((value - from) / (to - from));
	return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function buildLaidStone(laying: Laying, size: number) {
	const { side, owner, stones } = layStones(laying);
	const { seed, modules, joint, tone, warm, grout, relief, contrast } = laying;
	const random = harborRandom(seed + 1);
	const warp = tileNoise(random, 43);
	const broad = tileNoise(random, 5);
	const stain = tileNoise(random, 19);
	const grain = tileNoise(random, 131);
	const fine = tileNoise(random, 307);
	const traits = stones.map(() => ({
		shade: (random() - 0.5) * contrast * 2,
		warmth: random(),
		sink: random() ** 3,
		// Inclinação própria: cada pedra pega a luz de um jeito.
		tiltX: (random() - 0.5) * 0.16,
		tiltY: (random() - 0.5) * 0.16,
		broken: random() < 0.16,
		slant: random() * Math.PI,
	}));
	const pixels = new Uint8ClampedArray(size * size * 4);
	const scale = side / size;
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const u = x / size;
			const v = y / size;
			const bend = warp(u, v);
			const worn = broad(u, v);
			const px = x * scale + bend * 0.09;
			const py = y * scale + warp(v, u) * 0.09;
			const col = ((Math.floor(px) % side) + side) % side;
			const row = ((Math.floor(py) % side) + side) % side;
			const id = owner[row * side + col];
			const stone = stones[id];
			const trait = traits[id];
			const localX = (px - stone.col + side * 2) % side;
			const localY = (py - stone.row + side * 2) % side;
			const left = localX;
			const top = localY;
			const right = stone.width - localX;
			const bottom = stone.height - localY;
			const edge = Math.min(left, top, right, bottom) / modules;
			// Cantos arredondados e lascados.
			const cornerX = Math.min(left, right) / modules;
			const cornerY = Math.min(top, bottom) / modules;
			const corner = Math.hypot(
				Math.max(0, 0.09 - cornerX),
				Math.max(0, 0.09 - cornerY),
			);
			const gap =
				joint * (0.75 + worn * 0.9 + trait.sink * 0.7) + stain(u, v) * 0.018;
			const body = smooth(edge - corner * 0.55, gap * 0.55, gap * 1.35);
			const bevel = 1 - smooth(edge - corner * 0.5, gap, gap + 0.06);
			const lit =
				(Math.min(left, top) < Math.min(right, bottom) ? 0.3 : -0.3) *
				bevel *
				relief;
			let crack = 0;
			if (trait.broken) {
				const across =
					(localX - stone.width / 2) * Math.cos(trait.slant) +
					(localY - stone.height / 2) * Math.sin(trait.slant);
				crack =
					1 - smooth(Math.abs(across / modules + bend * 0.2), 0.004, 0.016);
			}
			const mottled = stain(v, u);
			const grit = grain(u, v) * 0.22 + fine(u, v) * 0.14;
			const value =
				(0.88 +
					trait.shade -
					trait.sink * 0.2 +
					(localX - stone.width / 2) * trait.tiltX +
					(localY - stone.height / 2) * trait.tiltY +
					worn * 0.34 +
					mottled * 0.2 +
					grit +
					lit) *
				(1 - crack * 0.5);
			const damp = smooth(worn + mottled * 0.4, 0.16, 0.42);
			const moss = smooth(broad(v + 0.37, u) + mottled * 0.3, 0.16, 0.36);
			for (let channel = 0; channel < 3; channel++) {
				const face =
					mix(tone[channel], warm[channel], trait.warmth * 0.8) *
					value *
					(1 - damp * 0.1);
				const seam =
					mix(grout[channel], [43, 47, 31][channel], moss) * (1 + grit);
				pixels[(y * size + x) * 4 + channel] = mix(seam, face, body);
			}
			pixels[(y * size + x) * 4 + 3] = 255;
		}
	return pixels;
}

const tiles = new Map<LaidStone, HTMLCanvasElement | null>();

function laidTile(kind: LaidStone) {
	const cached = tiles.get(kind);
	if (cached !== undefined) return cached;
	let tile: HTMLCanvasElement | null = null;
	if (typeof document !== "undefined" && typeof ImageData !== "undefined") {
		const canvas = document.createElement("canvas");
		canvas.width = canvas.height = size;
		const ctx = canvas.getContext("2d");
		if (ctx) {
			ctx.putImageData(
				new ImageData(buildLaidStone(LAID_STONE[kind], size), size, size),
				0,
				0,
			);
			tile = canvas;
		}
	}
	tiles.set(kind, tile);
	return tile;
}

export function laidStonePattern(
	ctx: CanvasRenderingContext2D,
	kind: LaidStone,
	w: number,
	h: number,
) {
	const tile = laidTile(kind);
	const pattern = tile && ctx.createPattern(tile, "repeat");
	pattern?.setTransform(
		new DOMMatrix().scaleSelf((w * span) / size, (h * span) / size),
	);
	return pattern;
}

/**
 * Calçamento antigo não termina em linha reta. As pedras da borda faltam ou
 * avançam sobre o piso vizinho, sempre nos mesmos lugares.
 */
export function paintRaggedPaving(
	ctx: CanvasRenderingContext2D,
	finish: TerrainFinish,
	setts: CanvasPattern,
	w: number,
	h: number,
) {
	const surfaces = new Map(
		finish.cells.map(({ col, row, surface }) => [`${col},${row}`, surface]),
	);
	const module = 1 / LAID_STONE.setts.modules;
	ctx.save();
	ctx.fillStyle = setts;
	ctx.beginPath();
	for (const { col, row, surface } of finish.cells) {
		if (surface !== "floor" && surface !== "dirt" && surface !== "grass")
			continue;
		for (const [dx, dy] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1],
		]) {
			if (surfaces.get(`${col + dx},${row + dy}`) !== "pavers") continue;
			for (let step = 0; step < LAID_STONE.setts.modules; step++) {
				const hash =
					(Math.imul(col * 3 + step * Math.abs(dy) + 17, 374761393) ^
						Math.imul(row * 3 + step * Math.abs(dx) + 5, 668265263)) >>>
					0;
				const roll = ((hash ^ (hash >>> 15)) % 1000) / 1000;
				if (roll > 0.62) continue;
				const reach = module * (roll < 0.17 ? 2 : 1);
				const x = dx ? (dx > 0 ? 1 - reach : 0) : step * module;
				const y = dy ? (dy > 0 ? 1 - reach : 0) : step * module;
				ctx.rect(
					(col + x) * w,
					(row + y) * h,
					(dx ? reach : module) * w + 0.4,
					(dy ? reach : module) * h + 0.4,
				);
			}
		}
	}
	ctx.fill();
	ctx.restore();
}
