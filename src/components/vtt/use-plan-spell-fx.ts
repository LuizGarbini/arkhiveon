import { type Application, type Container, Sprite, Texture } from "pixi.js";
import { type RefObject, useEffect } from "react";
import { seedOf } from "@/lib/vtt/spell-fx/math";
import { createPlanPen } from "@/lib/vtt/spell-fx/plan-pen";
import { drawSpellFx, fxDuration } from "@/lib/vtt/spell-fx/registry";
import { type ActiveSpell, useSpellFxStore } from "@/lib/vtt/spell-fx/store";
import type { FxPoint, FxScene } from "@/lib/vtt/spell-fx/types";

/** Folga em casas em volta de conjurador e alvos: cabe cone, onda e fumaça. */
const MARGIN = 5;
const MAX_PIXELS = 1400;

function finish(id: string) {
	useSpellFxStore.setState((state) =>
		state.cast?.id === id ? { cast: null } : state,
	);
}

/**
 * A magia na planta: um canvas só para o efeito, dentro da camada que fica
 * abaixo da névoa. Canvas, textura e sprite nascem com a magia e vão com ela.
 */
export function usePlanSpellFx({
	ready,
	appRef,
	layerRef,
	tokensRef,
	cell,
	cast,
}: {
	ready: boolean;
	appRef: RefObject<Application | null>;
	layerRef: RefObject<Container | null>;
	tokensRef: RefObject<
		ReadonlyMap<string, { x: number; y: number; visible: boolean }>
	>;
	cell: number | undefined;
	cast: ActiveSpell | null;
}) {
	useEffect(() => {
		const app = appRef.current;
		const layer = layerRef.current;
		if (!ready || !app || !layer || !cell || !cast) return;
		const spot = (id: string): FxPoint | null => {
			const token = tokensRef.current?.get(id);
			return token?.visible ? [token.x / cell, 0.4, token.y / cell] : null;
		};
		const origin = spot(cast.casterTokenId);
		const targets = cast.targetTokenIds
			.map(spot)
			.filter((point) => point !== null);
		if (!origin || (cast.targetTokenIds.length && !targets.length)) {
			finish(cast.id);
			return;
		}
		const scene: FxScene = {
			origin,
			targets,
			seed: seedOf(cast.id),
			projectiles: cast.projectiles,
			tone: cast.tone,
		};
		const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
		const all = [origin, ...targets];
		const left = Math.min(...all.map((point) => point[0])) - MARGIN;
		const top = Math.min(...all.map((point) => point[2])) - MARGIN;
		const columns = Math.max(...all.map((point) => point[0])) + MARGIN - left;
		const rows = Math.max(...all.map((point) => point[2])) + MARGIN - top;
		const density = Math.min(72, MAX_PIXELS / Math.max(columns, rows));
		const canvas = document.createElement("canvas");
		canvas.width = Math.ceil(columns * density);
		canvas.height = Math.ceil(rows * density);
		const context = canvas.getContext("2d");
		if (!context) return;
		const pen = createPlanPen(
			context,
			density,
			-left * density,
			-top * density,
		);
		const texture = Texture.from(canvas, true);
		const sprite = new Sprite(texture);
		sprite.eventMode = "none";
		sprite.position.set(left * cell, top * cell);
		sprite.scale.set(cell / density);
		layer.addChild(sprite);

		const paint = () => {
			const reduced = motion?.matches ?? false;
			const elapsed = performance.now() - cast.startedAt;
			if (document.hidden || elapsed >= fxDuration(cast.fx, scene, reduced)) {
				sprite.visible = false;
				finish(cast.id);
				return;
			}
			context.globalCompositeOperation = "source-over";
			context.clearRect(0, 0, canvas.width, canvas.height);
			drawSpellFx(pen, cast.fx, scene, elapsed, reduced);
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
	}, [ready, appRef, layerRef, tokensRef, cell, cast]);
}
