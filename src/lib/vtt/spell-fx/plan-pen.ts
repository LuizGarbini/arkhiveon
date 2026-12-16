/**
 * Pena da planta 2D. A altura vira um deslocamento para cima na folha, como
 * numa vista levemente inclinada: arcos e cristais continuam legíveis.
 */
import { clamp01, TAU } from "./math";
import type { FxColor, FxPen, FxPoint } from "./types";

const LIFT = 0.55;
const css = ([r, g, b]: FxColor, alpha: number) =>
	`rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${clamp01(alpha).toFixed(3)})`;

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
			if (look === "mist") {
				context.globalCompositeOperation = "source-over";
				for (let i = 0; i < 3; i++) {
					const a = (seed + i / 3) * TAU + age;
					disc(
						x + Math.cos(a) * size * 0.34,
						y + Math.sin(a) * size * 0.28,
						size * 0.74,
						[
							[0, color, alpha * 0.62],
							[0.55, color, alpha * 0.34],
							[1, color, 0],
						],
					);
				}
				return;
			}
			if (look === "fire") {
				// Línguas desiguais: miolo claro que esfria e se abre com a idade.
				context.globalCompositeOperation = "source-over";
				const hot: FxColor = [1, 0.9 - age * 0.5, 0.55 - age * 0.45];
				for (let i = 0; i < 4; i++) {
					const a = (seed + i / 4) * TAU + age * 1.7;
					const far = size * (0.16 + age * 0.34);
					disc(
						x + Math.cos(a) * far,
						y + Math.sin(a) * far,
						size * (0.72 - age * 0.22),
						[
							[0, age < 0.5 ? hot : color, alpha * (1 - age) * 0.72],
							[0.45, color, alpha * (1 - age) * 0.55],
							[1, [color[0] * 0.55, color[1] * 0.3, color[2] * 0.3], 0],
						],
					);
				}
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
		stroke(points, from, to, color, alpha) {
			if (alpha <= 0.004 || points.length < 2) return;
			// Linha larga é halo: três passadas mais finas tiram a borda dura.
			const passes = Math.max(from, to) > 0.2 ? [1, 0.68, 0.38] : [1];
			context.fillStyle = css(color, (alpha * 0.85) / passes.length);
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
				glow(() => context.fill());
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
