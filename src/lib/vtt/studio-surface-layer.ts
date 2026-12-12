import { type Application, type Container, Sprite, Texture } from "pixi.js";
import { paintEffect } from "@/components/vtt-v2/scene-preview";
import type { StudioSurfaceEffect } from "./studio-surface-effects";
import { STUDIO_WATER_SCALE, type StudioWaterBand } from "./studio-water";
import type { WallPoint } from "./walls";

type Bounds = { left: number; top: number; right: number; bottom: number };

function boundsOf(points: readonly WallPoint[]): Bounds {
	return {
		left: Math.min(...points.map(({ x }) => x)),
		top: Math.min(...points.map(({ y }) => y)),
		right: Math.max(...points.map(({ x }) => x)),
		bottom: Math.max(...points.map(({ y }) => y)),
	};
}

function corners({ left, top, right, bottom }: Bounds): WallPoint[] {
	return [
		{ x: left, y: top },
		{ x: right, y: top },
		{ x: right, y: bottom },
		{ x: left, y: bottom },
	];
}

export function attachStudioSurfaceLayer({
	app,
	layer,
	world,
	width,
	height,
	water = [],
	effects = [],
}: {
	app: Application;
	layer: Container;
	world: Container;
	width: number;
	height: number;
	water?: readonly StudioWaterBand[];
	effects?: readonly StudioSurfaceEffect[];
}) {
	const visibleEffects = effects.filter(({ intensity }) => intensity > 0);
	const waterEdges = water.flatMap(([left, top, right, bottom]) => [
		{ x: left / STUDIO_WATER_SCALE, y: top / STUDIO_WATER_SCALE },
		{ x: right / STUDIO_WATER_SCALE, y: bottom / STUDIO_WATER_SCALE },
	]);
	const points = [
		...waterEdges,
		...visibleEffects.flatMap(({ points }) => points),
	];
	if (!points.length || width <= 0 || height <= 0) return;

	const { left, top, right, bottom } = boundsOf(points);
	const regionWidth = (right - left) * width;
	const regionHeight = (bottom - top) * height;
	if (!(regionWidth > 0 && regionHeight > 0)) return;
	const touch = window.matchMedia("(pointer: coarse)").matches;
	const limit = touch ? 640 : 1024;
	const resolution = Math.min(1, limit / Math.max(regionWidth, regionHeight));
	const canvas = document.createElement("canvas");
	canvas.width = Math.ceil(regionWidth * resolution);
	canvas.height = Math.ceil(regionHeight * resolution);
	const context = canvas.getContext("2d");
	if (!context) return;
	const ctx = context;
	const texture = Texture.from(canvas);
	const sprite = new Sprite(texture);
	sprite.position.set(left * width, top * height);
	sprite.width = regionWidth;
	sprite.height = regionHeight;
	layer.addChild(sprite);

	const waterEffect = water.length
		? {
				kind: "water" as const,
				points: corners(boundsOf(waterEdges)),
				intensity: 48,
				speed: 45,
			}
		: undefined;
	const waterClip = waterEffect ? new Path2D() : null;
	for (const [x1, y1, x2, y2] of water) {
		waterClip?.rect(
			(x1 / STUDIO_WATER_SCALE) * width,
			(y1 / STUDIO_WATER_SCALE) * height,
			((x2 - x1) / STUDIO_WATER_SCALE) * width,
			((y2 - y1) / STUDIO_WATER_SCALE) * height,
		);
	}

	function paint(time: number) {
		ctx.resetTransform();
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		const sx = canvas.width / regionWidth;
		const sy = canvas.height / regionHeight;
		ctx.setTransform(sx, 0, 0, sy, -left * width * sx, -top * height * sy);
		if (waterEffect && waterClip) {
			ctx.save();
			ctx.clip(waterClip);
			paintEffect(ctx, waterEffect, width, height, time);
			ctx.restore();
		}
		for (const effect of visibleEffects)
			paintEffect(ctx, effect, width, height, time);
		texture.source.update();
	}

	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	const interval = touch ? 1000 / 12 : 1000 / 18;
	const ticker = app.ticker;
	let lastFrame = performance.now();
	let time = 0;
	paint(0);

	function tick() {
		const now = performance.now();
		const x = world.x + sprite.x * world.scale.x;
		const y = world.y + sprite.y * world.scale.y;
		if (
			document.hidden ||
			reducedMotion.matches ||
			document.documentElement.classList.contains("perf-lite") ||
			x >= app.screen.width ||
			y >= app.screen.height ||
			x + regionWidth * world.scale.x <= 0 ||
			y + regionHeight * world.scale.y <= 0
		) {
			lastFrame = now;
			return;
		}

		const elapsed = now - lastFrame;
		if (elapsed < interval) return;
		time += Math.min(elapsed, interval * 2) / 1000;
		lastFrame = now;
		paint(time);
	}

	const animated = Boolean(
		waterEffect || visibleEffects.some(({ speed }) => speed > 0),
	);
	if (animated) ticker.add(tick);
	return () => {
		if (animated && !layer.destroyed) ticker.remove(tick);
		if (!sprite.destroyed) sprite.destroy();
		texture.destroy(true);
	};
}
