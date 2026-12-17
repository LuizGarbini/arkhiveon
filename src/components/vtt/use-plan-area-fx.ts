import { type Application, type Container, Sprite, Texture } from "pixi.js";
import { type RefObject, useEffect } from "react";
import type { AreaImpact } from "@/lib/vtt/area-impact";
import {
	areaBurstDuration,
	drawAreaBurst,
} from "@/lib/vtt/spell-fx/area-burst";
import { seedOf } from "@/lib/vtt/spell-fx/math";
import { createPlanPen } from "@/lib/vtt/spell-fx/plan-pen";
import type { FxPoint } from "@/lib/vtt/spell-fx/types";

const MAX_PIXELS = 1024;

/**
 * O dano em área acontecendo na planta: um canvas do tamanho da área, recortado
 * no contorno que o mestre marcou e na camada abaixo da névoa. Quem não vê o
 * lugar não vê o fogo. Nasce com o impacto e vai com ele.
 */
export function usePlanAreaFx({
	ready,
	appRef,
	layerRef,
	cell,
	sceneId,
	impact,
}: {
	ready: boolean;
	appRef: RefObject<Application | null>;
	layerRef: RefObject<Container | null>;
	cell: number | undefined;
	sceneId: string | null;
	impact: (AreaImpact & { startedAt: number }) | null;
}) {
	useEffect(() => {
		const app = appRef.current;
		const layer = layerRef.current;
		const footprint = impact?.footprint;
		if (!ready || !app || !layer || !cell || !impact || !footprint) return;
		const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
		const effect = impact.effect ?? "arcane";
		const duration = areaBurstDuration(effect);
		if (
			impact.sceneId !== sceneId ||
			document.hidden ||
			motion?.matches ||
			performance.now() - impact.startedAt >= duration
		)
			return;
		const { origin, points } = footprint;
		const radius = Math.max(
			...points.map(({ x, y }) => Math.hypot(x - origin.x, y - origin.y)),
		);
		const left = Math.min(...points.map(({ x }) => x));
		const top = Math.min(...points.map(({ y }) => y));
		const width = Math.max(...points.map(({ x }) => x)) - left;
		const height = Math.max(...points.map(({ y }) => y)) - top;
		if (!(width > 0 && height > 0)) return;
		// Pontos do canvas por pixel do mapa.
		const density = Math.min(64 / cell, MAX_PIXELS / Math.max(width, height));
		const canvas = document.createElement("canvas");
		canvas.width = Math.ceil(width * density);
		canvas.height = Math.ceil(height * density);
		const context = canvas.getContext("2d");
		if (!context) return;
		context.beginPath();
		for (const { x, y } of points)
			context.lineTo((x - left) * density, (y - top) * density);
		context.closePath();
		context.clip();
		const pen = createPlanPen(
			context,
			cell * density,
			-left * density,
			-top * density,
		);
		const center: FxPoint = [origin.x / cell, 0, origin.y / cell];
		const seed = seedOf(impact.id);
		const texture = Texture.from(canvas, true);
		const sprite = new Sprite(texture);
		sprite.eventMode = "none";
		sprite.position.set(left, top);
		sprite.scale.set(1 / density);
		layer.addChild(sprite);

		const paint = () => {
			const elapsed = performance.now() - impact.startedAt;
			if (document.hidden || motion?.matches || elapsed >= duration) {
				sprite.visible = false;
				app.ticker.remove(paint);
				return;
			}
			context.globalCompositeOperation = "source-over";
			context.clearRect(0, 0, canvas.width, canvas.height);
			drawAreaBurst(pen, effect, center, radius / cell, elapsed, seed);
			texture.source.update();
		};
		paint();
		app.ticker.add(paint);
		return () => {
			// Ao desmontar, o mapa já destruiu o ticker e a camada.
			app.ticker?.remove(paint);
			if (!sprite.destroyed) sprite.destroy();
			texture.destroy(true);
		};
	}, [ready, appRef, layerRef, cell, sceneId, impact]);
}
