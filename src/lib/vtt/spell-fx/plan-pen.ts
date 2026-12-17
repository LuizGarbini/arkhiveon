/**
 * Pena da planta 2D. A altura vira um deslocamento para cima na folha, como
 * numa vista levemente inclinada: arcos e cristais continuam legíveis.
 */
import { clamp01, mix, TAU } from "./math";
import type { FxColor, FxPen, FxPoint } from "./types";

const LIFT = 0.55;
const css = ([r, g, b]: FxColor, alpha: number) =>
	`rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${clamp01(alpha).toFixed(3)})`;

/**
 * Fogo e névoa usam manchas com o mesmo ruído da mesa 3D, calculadas uma vez e
 * reaproveitadas. O teto mantém a memória em 64 × 64 × 4 bytes × 160 = 2,6 MB.
 */
const PUFF = 64;
export const MAX_PUFFS = 160;
const AGES = 9;
const SEEDS = 4;
const puffs = new Map<string, HTMLCanvasElement | null>();
const hash = (x: number, y: number) => {
	const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
	return value - Math.floor(value);
};
function grain(x: number, y: number) {
	const i = Math.floor(x);
	const j = Math.floor(y);
	const u = (x - i) ** 2 * (3 - 2 * (x - i));
	const v = (y - j) ** 2 * (3 - 2 * (y - j));
	return mix(
		mix(hash(i, j), hash(i + 1, j), u),
		mix(hash(i, j + 1), hash(i + 1, j + 1), u),
		v,
	);
}
const billow = (x: number, y: number) =>
	grain(x, y) * 0.55 +
	grain(x * 2.1 + 7, y * 2.1 + 7) * 0.3 +
	grain(x * 4.3 + 3, y * 4.3 + 3) * 0.15;
const step = (from: number, to: number, value: number) => {
	const t = clamp01((value - from) / (to - from));
	return t * t * (3 - 2 * t);
};

function puff(
	look: "fire" | "mist" | "flame",
	color: FxColor,
	age: number,
	seed: number,
) {
	const old = Math.min(AGES - 1, Math.floor(clamp01(age) * AGES));
	const kind = Math.floor(seed * SEEDS) % SEEDS;
	const id = `${look}${old}${kind}${css(color, 1)}`;
	const known = puffs.get(id);
	if (known !== undefined) return known;
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = PUFF;
	const context = canvas.getContext("2d");
	if (puffs.size >= MAX_PUFFS) {
		const [oldest] = puffs.keys();
		puffs.delete(oldest);
	}
	puffs.set(id, context && canvas);
	if (!context) return null;
	const image = context.createImageData(PUFF, PUFF);
	const worn = old / (AGES - 1);
	for (let i = 0; i < PUFF * PUFF; i++) {
		const x = ((i % PUFF) + 0.5) / (PUFF / 2) - 1;
		const y = (Math.floor(i / PUFF) + 0.5) / (PUFF / 2) - 1;
		const r = Math.hypot(x, y);
		if (r >= 1) continue;
		let ink: FxColor = color;
		let alpha: number;
		if (look === "flame") {
			const up = (1 - y) / 2;
			const sway = (grain(kind * 10.75, up * 2.6 - worn * 3.2) - 0.5) * 1.1;
			const across = x + sway * up;
			const wide =
				0.6 * Math.max(0, 1 - up) ** 0.7 * Math.sqrt(step(0, 0.3, up)) + 0.001;
			const body =
				1 -
				Math.abs(across) / wide +
				(billow(across * 2.4 + kind * 7.25, up * 2.6 - worn * 3.6) - 0.5) * 1.3;
			alpha = step(0.02, 0.3, body);
			const heat = clamp01(body * (1.15 - up * 0.95));
			const warm = step(0.05, 0.4, heat);
			const white = step(0.42, 0.85, heat);
			ink = [
				mix(mix(color[0] * 0.62, color[0], warm), 1, white),
				mix(mix(color[1] * 0.3, color[1], warm), 0.92, white),
				mix(mix(color[2] * 0.2, color[2], warm), 0.62, white),
			];
		} else if (look === "fire") {
			const body =
				billow(x * 1.9 + kind * 10.3, y * 1.9 + kind * 10.3 + worn * 1.3) +
				(1 - r) * 0.85 -
				0.42;
			const edge = mix(0.02, 0.62, worn);
			alpha = step(edge, edge + 0.26, body) * (1 - step(0.75, 1, r));
			const heat = clamp01(body * 1.15 - worn * 1.1);
			const warm = step(0, 0.32, heat);
			const white = step(0.38, 0.95, heat);
			ink = [
				mix(mix(color[0] * 0.5, color[0], warm), 1, white),
				mix(mix(color[1] * 0.22, color[1], warm), 0.9, white),
				mix(mix(color[2] * 0.16, color[2], warm), 0.6, white),
			];
		} else
			alpha =
				step(
					0.1,
					0.85,
					billow(
						x * 1.5 + kind * 9.25 + worn * 0.6,
						y * 1.5 + kind * 9.25 - worn * 0.4,
					) +
						0.62 * (1 - r) -
						0.15,
				) *
				(1 - r) ** 0.85;
		for (let channel = 0; channel < 3; channel++)
			image.data[i * 4 + channel] = ink[channel] * 255;
		image.data[i * 4 + 3] = alpha * 255;
	}
	context.putImageData(image, 0, 0);
	return canvas;
}

export function createPlanPen(
	context: CanvasRenderingContext2D,
	cell: number,
	originX: number,
	originY: number,
): FxPen {
	const px = (at: FxPoint) => originX + at[0] * cell;
	const py = (at: FxPoint) => originY + (at[2] - at[1] * LIFT) * cell;

	/**
	 * Só somar luz lava a cor em mapa claro; só cobrir apaga o brilho no escuro.
	 * Metade de cada um mantém a magia colorida nos dois.
	 */
	function glow(fill: () => void) {
		context.globalCompositeOperation = "source-over";
		context.globalAlpha = 0.55;
		fill();
		context.globalCompositeOperation = "lighter";
		context.globalAlpha = 0.5;
		fill();
		context.globalAlpha = 1;
	}

	function disc(
		x: number,
		y: number,
		radius: number,
		stops: readonly (readonly [number, FxColor, number])[],
	) {
		if (radius <= 0) return;
		const fill = context.createRadialGradient(x, y, 0, x, y, radius);
		for (const [stop, color, alpha] of stops)
			fill.addColorStop(stop, css(color, alpha));
		context.fillStyle = fill;
		context.beginPath();
		context.arc(x, y, radius, 0, TAU);
		context.fill();
	}

	return {
		blob(at, radius, color, alpha, look = "soft", age = 0, seed = 0) {
			if (alpha <= 0.004) return;
			const x = px(at);
			const y = py(at);
			const size = radius * cell;
			if (look === "mist" || look === "fire" || look === "flame") {
				const image = puff(look, color, age, seed);
				if (!image) return;
				context.globalCompositeOperation = "source-over";
				context.globalAlpha = clamp01(alpha);
				context.drawImage(image, x - size, y - size, size * 2, size * 2);
				context.globalAlpha = 1;
				return;
			}
			if (look === "void") {
				context.globalCompositeOperation = "source-over";
				const dark: FxColor = [0.012, 0.01, 0.022];
				disc(x, y, size, [
					[0, dark, alpha],
					[0.62, dark, alpha],
					[0.8, [color[0] * 0.6, color[1] * 0.6, color[2] * 0.6], alpha * 0.7],
					[1, color, 0],
				]);
				return;
			}
			context.globalCompositeOperation = "lighter";
			disc(
				x,
				y,
				size,
				look === "spark"
					? [
							[0, [1, 1, 0.95], alpha],
							[0.35, color, alpha * 0.9],
							[1, color, 0],
						]
					: [
							[0, color, alpha * 0.9],
							[0.4, color, alpha * 0.4],
							[1, color, 0],
						],
			);
		},
		stroke(points, from, to, color, alpha, matte) {
			if (alpha <= 0.004 || points.length < 2) return;
			// Linha larga é halo: três passadas mais finas tiram a borda dura.
			const passes = !matte && Math.max(from, to) > 0.2 ? [1, 0.68, 0.38] : [1];
			context.fillStyle = css(
				color,
				(alpha * (matte ? 1 : 0.85)) / passes.length,
			);
			for (const pass of passes) {
				const right: [number, number][] = [];
				context.beginPath();
				for (let i = 0; i < points.length; i++) {
					const a = points[Math.max(0, i - 1)];
					const b = points[Math.min(points.length - 1, i + 1)];
					const dx = px(b) - px(a);
					const dy = py(b) - py(a);
					const length = Math.hypot(dx, dy) || 1;
					const width = from + (to - from) * (i / (points.length - 1));
					const half = Math.max(1.1, width * cell * 1.35 * pass) / 2;
					const x = px(points[i]);
					const y = py(points[i]);
					const nx = (dy / length) * half;
					const ny = (dx / length) * half;
					if (i) context.lineTo(x - nx, y + ny);
					else context.moveTo(x - nx, y + ny);
					right.push([x + nx, y - ny]);
				}
				for (const [x, y] of right.reverse()) context.lineTo(x, y);
				if (matte) {
					context.globalCompositeOperation = "source-over";
					context.fill();
				} else glow(() => context.fill());
			}
		},
		ground(at, inner, outer, color, alpha, options) {
			if (alpha <= 0.004 || outer <= 0) return;
			const x = px(at);
			const y = py([at[0], 0, at[2]]);
			const r0 = Math.max(0, inner) * cell;
			const r1 = outer * cell;
			const thin = inner > 0 && inner / outer > 0.6;
			if (thin) context.fillStyle = css(color, alpha * 0.85);
			else {
				const fill = context.createRadialGradient(x, y, r0, x, y, r1);
				fill.addColorStop(0, css(color, alpha * 0.9));
				fill.addColorStop(0.72, css(color, alpha * 0.62));
				fill.addColorStop(1, css(color, options?.spread ? alpha * 0.3 : 0));
				context.fillStyle = fill;
			}
			const angle = options?.angle ?? 0;
			const spread = options?.spread ?? Math.PI;
			context.beginPath();
			context.arc(x, y, r1, angle - spread, angle + spread);
			if (r0 > 0) context.arc(x, y, r0, angle + spread, angle - spread, true);
			else if (options?.spread) context.lineTo(x, y);
			context.closePath();
			if (options?.shade) {
				context.globalCompositeOperation = "source-over";
				context.fill();
			} else glow(() => context.fill());
		},
		face(points, color, alpha, edge = 0) {
			if (alpha <= 0.004 || points.length < 3) return;
			context.globalCompositeOperation = "source-over";
			context.beginPath();
			for (const [i, point] of points.entries())
				i
					? context.lineTo(px(point), py(point))
					: context.moveTo(px(point), py(point));
			context.closePath();
			context.fillStyle = css(color, alpha * 0.85);
			context.fill();
			if (edge > 0) {
				context.lineWidth = Math.max(0.75, cell * 0.014);
				context.strokeStyle = css([1, 1, 1], alpha * edge * 0.6);
				context.stroke();
			}
		},
	};
}
