import type { ExploredRect } from "@/lib/vtt/explored";
import { brushOutline } from "@/lib/vtt/fog-brush";
import type { VTTFogPath } from "@/lib/vtt/types";
import { pointInPolygon } from "@/lib/vtt/vision";
import type { WallPoint } from "@/lib/vtt/walls";

// A memória escurece o cenário, mas deve ocultar por completo os eventos ao vivo.
// O mesmo corte em CPU e GPU tolera o antialiasing das bordas da máscara.
export const LIVE_FOG_CUTOFF = 0.5;
const MEMORY_ALPHA = 0.55;

export type StudioFog = {
	paths: readonly VTTFogPath[];
	exploration: boolean;
	visible: readonly WallPoint[][];
	remembered: readonly ExploredRect[];
};

export function studioFogTextureSize(width: number, height: number) {
	const fit = Math.min(1, 1536 / Math.max(width, height));
	return {
		width: Math.max(1, Math.ceil(width * fit)),
		height: Math.max(1, Math.ceil(height * fit)),
	};
}

function paintPolygon(
	ctx: CanvasRenderingContext2D,
	points: readonly WallPoint[],
) {
	if (points.length < 3) return;
	ctx.beginPath();
	ctx.moveTo(points[0].x, points[0].y);
	for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
	ctx.closePath();
	ctx.fill();
}

function paintShape(ctx: CanvasRenderingContext2D, path: VTTFogPath) {
	if (path.type === "rect") {
		ctx.fillRect(path.x ?? 0, path.y ?? 0, path.width ?? 0, path.height ?? 0);
	} else if (path.type === "circle") {
		if (!(path.radius && path.radius > 0)) return;
		ctx.beginPath();
		ctx.arc(path.x ?? 0, path.y ?? 0, path.radius, 0, 2 * Math.PI);
		ctx.fill();
	} else if (path.type === "brush") {
		paintPolygon(ctx, brushOutline(path.points ?? [], path.brushRadius || 40));
	}
}

/** A cobertura pintada muda só quando o mestre usa o pincel ou limpa a cena. */
export function paintStudioPaintedFog(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	paths: readonly VTTFogPath[],
) {
	ctx.save();
	ctx.setTransform(
		ctx.canvas.width / width,
		0,
		0,
		ctx.canvas.height / height,
		0,
		0,
	);
	ctx.globalCompositeOperation = "source-over";
	ctx.fillStyle = "white";
	ctx.fillRect(0, 0, width, height);
	for (const path of paths) {
		ctx.globalCompositeOperation =
			path.mode === "reveal" ? "destination-out" : "source-over";
		paintShape(ctx, path);
	}
	ctx.restore();
}

export function paintStudioFogMask(
	ctx: CanvasRenderingContext2D,
	painted: HTMLCanvasElement,
	width: number,
	height: number,
	fog: StudioFog,
) {
	ctx.save();
	ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
	ctx.drawImage(painted, 0, 0);
	if (fog.exploration) {
		ctx.setTransform(
			ctx.canvas.width / width,
			0,
			0,
			ctx.canvas.height / height,
			0,
			0,
		);
		ctx.globalCompositeOperation = "destination-out";
		for (const { x, y, w, h } of fog.remembered) ctx.fillRect(x, y, w, h);
		// A penumbra preenche apenas o que deixou de ser opaco. A visão
		// atual é apagada depois, assim o mapa recordado fica escuro.
		ctx.globalCompositeOperation = "destination-over";
		ctx.globalAlpha = MEMORY_ALPHA;
		ctx.fillRect(0, 0, width, height);
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = "destination-out";
		for (const polygon of fog.visible) paintPolygon(ctx, polygon);
	}
	ctx.restore();
}

/** Uma ficha fora da área revelada também não deve aparecer na seleção da mesa. */
export function studioPaintedFogCoverage(paths: readonly VTTFogPath[]) {
	const shapes = paths.flatMap((path) => {
		const { x = 0, y = 0, width = 0, height = 0, radius = 0 } = path;
		const hidden = path.mode !== "reveal";
		if (path.type === "rect") {
			const right = x + width;
			const bottom = y + height;
			return [
				{
					hidden,
					contains: (p: WallPoint) =>
						p.x >= Math.min(x, right) &&
						p.x < Math.max(x, right) &&
						p.y >= Math.min(y, bottom) &&
						p.y < Math.max(y, bottom),
				},
			];
		}
		if (path.type === "circle" && radius > 0) {
			return [
				{
					hidden,
					contains: (p: WallPoint) => Math.hypot(p.x - x, p.y - y) < radius,
				},
			];
		}
		if (path.type === "brush") {
			const outline = brushOutline(path.points ?? [], path.brushRadius || 40);
			return [
				{
					hidden,
					contains: (p: WallPoint) =>
						outline.length >= 3 && pointInPolygon(p, outline),
				},
			];
		}
		return [];
	});
	shapes.reverse();
	return (point: WallPoint) =>
		shapes.find(({ contains }) => contains(point))?.hidden ?? true;
}
