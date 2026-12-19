import { useEffect, useRef } from "react";
import { isLitePerformanceMode } from "@/lib/performance-mode";
import { cn } from "@/lib/utils";

/**
 * Brilho em dither ordenado (Bayer 8×8), no estilo da landing da Basedash:
 * um campo de "pixels" grandes que acendem a partir de um foco elíptico. As
 * cores vêm dos tokens de impacto da marca (--impact-from / --impact-to).
 *
 * O canvas trabalha em baixa resolução (1 célula = `cell` px de CSS) e é
 * ampliado com `image-rendering: pixelated`, então o custo por quadro é baixo.
 * Para fora da tela, com movimento reduzido ou no modo leve, desenha um quadro
 * só e não anima.
 */

const BAYER_8 = [
	0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36,
	14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41,
	51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
	61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);

type Rgb = [number, number, number];

/** Converte qualquer cor CSS (inclusive oklch) em RGB lendo 1 pixel. */
function resolveColor(element: Element, cssVar: string, fallback: Rgb): Rgb {
	const value = getComputedStyle(element).getPropertyValue(cssVar).trim();
	if (!value) return fallback;
	const probe = document.createElement("canvas");
	probe.width = 1;
	probe.height = 1;
	const ctx = probe.getContext("2d", { willReadFrequently: true });
	if (!ctx) return fallback;
	ctx.fillStyle = value;
	ctx.fillRect(0, 0, 1, 1);
	const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
	return [r, g, b];
}

export interface DitherGlowProps {
	className?: string;
	/** Centro do foco, em fração da largura/altura (0–1; pode passar de 1). */
	focusX?: number;
	focusY?: number;
	/** Raios do foco, em fração da largura/altura. */
	radiusX?: number;
	radiusY?: number;
	/** Tamanho do "pixel" do dither em px de CSS. */
	cell?: number;
	/** Brilho máximo (0–1). */
	strength?: number;
}

export function DitherGlow({
	className,
	focusX = 0.5,
	focusY = 1.08,
	radiusX = 0.62,
	radiusY = 1,
	cell = 3,
	strength = 1,
}: DitherGlowProps) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	// Efeito de DOM puro (canvas + rAF + observers): não há estado React aqui.
	useEffect(() => {
		const canvas = canvasRef.current;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !ctx) return;

		const bright = resolveColor(canvas, "--impact-from", [176, 110, 255]);
		const deep = resolveColor(canvas, "--impact-to", [104, 64, 232]);
		const reduceMotion =
			window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
			isLitePerformanceMode();

		let width = 0;
		let height = 0;
		let image: ImageData | null = null;
		let frame = 0;
		let visible = true;
		let last = 0;
		const start = performance.now();

		function draw(time: number) {
			if (!ctx || !image || width === 0 || height === 0) return;
			const t = (time - start) / 1000;
			const data = image.data;
			// Respiração lenta do foco + bandas que sobem, como luz de tocha.
			const breathe = reduceMotion ? 1 : 1 + 0.04 * Math.sin(t * 0.7);
			const rx = radiusX * breathe;
			const ry = radiusY * breathe;

			for (let y = 0; y < height; y++) {
				const ny = y / height;
				const dy = (ny - focusY) / ry;
				const band = reduceMotion ? 0 : Math.sin(ny * 34 + t * 1.6) * 0.07;
				const row = (y & 7) << 3;
				for (let x = 0; x < width; x++) {
					const nx = x / width;
					const dx = (nx - focusX) / rx;
					const dist = Math.sqrt(dx * dx + dy * dy);
					let level = 1 - dist;
					const i = (y * width + x) << 2;
					if (level <= 0) {
						data[i + 3] = 0;
						continue;
					}
					level = level ** 1.15 * strength + band * level;
					if (level <= (BAYER_8[row | (x & 7)] ?? 1)) {
						data[i + 3] = 0;
						continue;
					}
					const mix = Math.min(1, level * 1.4);
					// No miolo do foco a cor clareia (até 35% de branco), como a
					// "brasa" da Basedash.
					const hot = Math.min(0.35, Math.max(0, level - 0.75) * 1.4);
					const r = deep[0] + (bright[0] - deep[0]) * mix;
					const g = deep[1] + (bright[1] - deep[1]) * mix;
					const b = deep[2] + (bright[2] - deep[2]) * mix;
					data[i] = r + (255 - r) * hot;
					data[i + 1] = g + (255 - g) * hot;
					data[i + 2] = b + (255 - b) * hot;
					data[i + 3] = 90 + 165 * Math.min(1, level * 1.6);
				}
			}
			ctx.putImageData(image, 0, 0);
		}

		function loop(time: number) {
			frame = requestAnimationFrame(loop);
			// ~24 quadros/s bastam para um brilho que se move devagar.
			if (time - last < 42) return;
			last = time;
			draw(time);
		}

		function resize() {
			if (!canvas || !ctx) return;
			const rect = canvas.getBoundingClientRect();
			width = Math.max(1, Math.ceil(rect.width / cell));
			height = Math.max(1, Math.ceil(rect.height / cell));
			canvas.width = width;
			canvas.height = height;
			image = ctx.createImageData(width, height);
			draw(performance.now());
		}

		function syncLoop() {
			cancelAnimationFrame(frame);
			if (visible && !reduceMotion) frame = requestAnimationFrame(loop);
		}

		const resizeObserver =
			typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
		resizeObserver?.observe(canvas);
		const intersection =
			typeof IntersectionObserver === "undefined"
				? null
				: new IntersectionObserver(([entry]) => {
						visible = entry?.isIntersecting ?? true;
						syncLoop();
					});
		intersection?.observe(canvas);
		resize();
		syncLoop();

		return () => {
			cancelAnimationFrame(frame);
			resizeObserver?.disconnect();
			intersection?.disconnect();
		};
	}, [cell, focusX, focusY, radiusX, radiusY, strength]);

	return (
		<div
			aria-hidden="true"
			className={cn("pointer-events-none overflow-hidden", className)}
		>
			<canvas
				ref={canvasRef}
				className="block h-full w-full [image-rendering:pixelated]"
			/>
		</div>
	);
}
