import type { LightLevel } from "@/lib/vtt/vision";
import { paintLava, paintParticles } from "./animated-effects";

export type Point = { x: number; y: number };
export type EffectKind = keyof typeof EFFECTS;
export type Layer = "ground" | "objects" | "overhead";
export type SceneEffect = {
	id: string;
	preserveFurnishing?: true;
	kind: EffectKind;
	name: string;
	layer: Layer;
	points: Point[];
	intensity: number;
	lightLevel?: LightLevel;
	lightRadiusCells?: number;
	playerToggle?: boolean;
	speed: number;
	visible: boolean;
	audience: "everyone" | "gm";
};

export const LAYERS: Record<Layer, string> = {
	ground: "Chão",
	objects: "Objetos",
	overhead: "Acima dos tokens",
};

export const EFFECTS = {
	water: {
		label: "Água corrente",
		layer: "ground",
		area: true,
		action: "água",
	},
	mist: { label: "Bruma", layer: "overhead", area: true, action: "bruma" },
	lantern: {
		label: "Arandela",
		layer: "objects",
		area: false,
		action: "arandela",
	},
	lava: { label: "Lava corrente", layer: "ground", area: true, action: "lava" },
	rain: { label: "Chuva", layer: "overhead", area: true, action: "chuva" },
	snow: { label: "Neve", layer: "overhead", area: true, action: "neve" },
	embers: { label: "Brasas", layer: "overhead", area: true, action: "brasas" },
} as const;

export function makeEffect(kind: EffectKind, points: Point[]): SceneEffect {
	return {
		id: crypto.randomUUID(),
		kind,
		name: EFFECTS[kind].label,
		layer: EFFECTS[kind].layer,
		points,
		intensity: kind === "water" ? 70 : 58,
		speed: 55,
		visible: true,
		audience: "everyone",
	};
}

// Normalized coordinates on the example image. Imported maps start clean.
export const EXAMPLE_EFFECTS: SceneEffect[] = [
	{
		...makeEffect("water", [
			{ x: 0.378, y: 0 },
			{ x: 0.621, y: 0 },
			{ x: 0.616, y: 0.437 },
			{ x: 0.388, y: 0.438 },
		]),
		id: "canal-norte",
		name: "Canal norte",
	},
	{
		...makeEffect("water", [
			{ x: 0.382, y: 0.58 },
			{ x: 0.413, y: 0.537 },
			{ x: 0.471, y: 0.514 },
			{ x: 0.541, y: 0.515 },
			{ x: 0.59, y: 0.537 },
			{ x: 0.615, y: 0.57 },
			{ x: 0.619, y: 1 },
			{ x: 0.38, y: 1 },
		]),
		id: "canal-sul",
		name: "Canal sul",
	},
	{
		...makeEffect("mist", [
			{ x: 0.19, y: 0.59 },
			{ x: 0.36, y: 0.51 },
			{ x: 0.37, y: 0.96 },
			{ x: 0.24, y: 0.97 },
		]),
		id: "bruma",
		name: "Bruma no cais",
	},
	{
		...makeEffect("lantern", [{ x: 0.278, y: 0.367 }]),
		id: "arandela-oeste",
		name: "Arandela oeste",
	},
	{
		...makeEffect("lantern", [{ x: 0.733, y: 0.149 }]),
		id: "arandela-leste",
		name: "Arandela leste",
	},
];

function polygon(
	ctx: CanvasRenderingContext2D,
	points: Point[],
	w: number,
	h: number,
) {
	ctx.beginPath();
	for (const { x, y } of points) ctx.lineTo(x * w, y * h);
	ctx.closePath();
}

export const STUDIO_LANTERN_MAX_CELLS = 20;

export function studioLanternRadiusInCells(
	effect: Pick<SceneEffect, "intensity" | "lightRadiusCells">,
) {
	const { lightRadiusCells, intensity } = effect;
	if (typeof lightRadiusCells === "number" && Number.isFinite(lightRadiusCells))
		return Math.min(STUDIO_LANTERN_MAX_CELLS, Math.max(1, lightRadiusCells));
	return 2 + 4 * Math.min(1, Math.max(0, intensity / 100));
}

export function studioLanternLevel(
	effect: Pick<SceneEffect, "lightLevel">,
): LightLevel {
	return effect.lightLevel === "dark" || effect.lightLevel === "dim"
		? effect.lightLevel
		: "bright";
}

export function paintEffect(
	ctx: CanvasRenderingContext2D,
	effect: Pick<
		SceneEffect,
		| "kind"
		| "points"
		| "intensity"
		| "speed"
		| "lightLevel"
		| "lightRadiusCells"
	>,
	w: number,
	h: number,
	time: number,
	lanternCell?: number,
) {
	const strength = effect.intensity / 100;
	const t = (time * effect.speed) / 100;
	if (effect.points.length < (EFFECTS[effect.kind].area ? 3 : 1)) return;
	ctx.save();
	if (effect.kind === "lantern") {
		const origin = effect.points[0];
		if (!origin) {
			ctx.restore();
			return;
		}
		const level = studioLanternLevel(effect);
		if (level === "dark") {
			ctx.restore();
			return;
		}
		const x = origin.x * w;
		const y = origin.y * h;
		const energy = 0.91 + Math.sin(t * 7) * 0.08 + Math.sin(t * 17) * 0.045;
		const radius =
			(lanternCell === undefined
				? h * 0.14
				: lanternCell * studioLanternRadiusInCells(effect)) * energy;
		const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
		halo.addColorStop(0, "rgba(255, 211, 133, .94)");
		halo.addColorStop(0.25, "rgba(255, 154, 65, .65)");
		halo.addColorStop(1, "rgba(248, 114, 28, 0)");
		ctx.globalCompositeOperation = "screen";
		ctx.globalAlpha = strength * (level === "dim" ? 0.4 : 1);
		ctx.fillStyle = halo;
		ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
		ctx.fillStyle = "rgb(255, 224, 169)";
		ctx.beginPath();
		ctx.ellipse(
			x,
			y,
			lanternCell === undefined ? h * 0.0035 : lanternCell * 0.08,
			(lanternCell === undefined ? h * 0.008 : lanternCell * 0.18) * energy,
			-0.12 + Math.sin(t * 11) * 0.14,
			0,
			Math.PI * 2,
		);
		ctx.fill();
	} else {
		polygon(ctx, effect.points, w, h);
		ctx.clip();
		const xs = effect.points.map(({ x }) => x * w);
		const ys = effect.points.map(({ y }) => y * h);
		const left = Math.min(...xs);
		const right = Math.max(...xs);
		const top = Math.min(...ys);
		const bottom = Math.max(...ys);
		const spanX = right - left;
		const spanY = bottom - top;
		const box = { left, top, width: spanX, height: spanY };
		if (effect.kind === "lava") {
			paintLava(ctx, box, strength, t);
		} else if (
			effect.kind === "rain" ||
			effect.kind === "snow" ||
			effect.kind === "embers"
		) {
			paintParticles(ctx, effect.kind, box, strength, t);
		} else if (effect.kind === "water") {
			ctx.globalAlpha = strength * 0.13;
			ctx.fillStyle = "rgb(33, 166, 177)";
			ctx.fillRect(left, top, spanX, spanY);
			ctx.globalCompositeOperation = "screen";
			for (let row = 0; row < 31; row++) {
				const phase = row * 13.67;
				const y =
					top - 12 + (((row * spanY) / 31 + t * h * 0.055) % (spanY + 24));
				const x = left + spanX * (0.12 + 0.64 * (0.5 + 0.5 * Math.sin(phase)));
				const length = spanX * (0.11 + 0.25 * (0.5 + 0.5 * Math.cos(phase)));
				ctx.strokeStyle = "rgb(110, 198, 206)";
				ctx.globalAlpha =
					strength * (0.12 + 0.27 * (0.5 + 0.5 * Math.sin(t * 2.5 + phase)));
				ctx.lineWidth = Math.max(1, h * 0.0014);
				ctx.beginPath();
				ctx.moveTo(x, y);
				ctx.quadraticCurveTo(x + length * 0.57, y - h * 0.008, x + length, y);
				ctx.stroke();
			}
		} else {
			for (let i = 0; i < 16; i++) {
				const phase = i * 5.813;
				const x = left + spanX * (0.5 + 0.36 * Math.sin(phase + t * 0.33));
				const y = top + spanY * (0.5 + 0.38 * Math.cos(phase + t * 0.18));
				const radius = h * (0.06 + (i % 4) * 0.012);
				const cloud = ctx.createRadialGradient(x, y, 0, x, y, radius);
				cloud.addColorStop(0, "rgba(181, 188, 213, .36)");
				cloud.addColorStop(1, "rgba(148, 165, 206, 0)");
				ctx.globalAlpha = strength * 0.72;
				ctx.fillStyle = cloud;
				ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
			}
		}
	}
	ctx.restore();
}

export type OverlayFrame = {
	effects: SceneEffect[];
	layers: Record<Layer, boolean>;
	player: boolean;
	token: Point | null;
	selected: string | null;
	draft: Point[];
	props?: (layer: Layer) => void;
	paintGround?: () => void;
	lanternMask?: { path: Path2D; cols: number; rows: number };
	mapGrid?: { width: number; height: number };
	/** O que o personagem enxerga, de 0 a 1 no mapa. Sem ele, não há paredes. */
	sight?: readonly Point[];
};

/** Alcance da visão de jogador, em fração da altura do mapa. */
export const PLAYER_SIGHT = 0.42;

export function paintOverlay(
	ctx: CanvasRenderingContext2D,
	frame: OverlayFrame,
	w: number,
	h: number,
	time: number,
	clear = true,
) {
	const { player, token, draft, selected, layers } = frame;
	if (clear) ctx.clearRect(0, 0, w, h);
	const effects = frame.effects.filter(
		(effect) =>
			effect.visible &&
			layers[effect.layer] &&
			(!player || effect.audience === "everyone"),
	);
	const drawLayer = (layer: Layer) => {
		for (const effect of effects) {
			if (effect.layer !== layer) continue;
			const mask = effect.kind === "lantern" ? frame.lanternMask : undefined;
			if (!mask) {
				const grid = frame.mapGrid;
				const cell =
					grid && effect.lightRadiusCells !== undefined
						? Math.min(w / grid.width, h / grid.height)
						: undefined;
				paintEffect(ctx, effect, w, h, time, cell);
				continue;
			}
			const sx = w / mask.cols;
			const sy = h / mask.rows;
			ctx.save();
			ctx.scale(sx, sy);
			ctx.clip(mask.path);
			ctx.scale(1 / sx, 1 / sy);
			paintEffect(ctx, effect, w, h, time, Math.min(sx, sy));
			ctx.restore();
		}
	};

	frame.paintGround?.();
	drawLayer("ground");
	drawLayer("objects");
	frame.props?.("objects");
	if (token) {
		const tx = token.x * w;
		const ty = token.y * h;
		const size = Math.max(10, w * 0.015);
		ctx.beginPath();
		ctx.arc(tx, ty, size, 0, Math.PI * 2);
		ctx.fillStyle = "rgb(42, 29, 73)";
		ctx.strokeStyle = "rgb(218, 197, 255)";
		ctx.lineWidth = 2;
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = "rgb(240, 233, 254)";
		ctx.font = `600 ${Math.round(size)}px system-ui`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText("D", tx, ty + 1);
	}
	frame.props?.("overhead");
	drawLayer("overhead");

	if (player && token) {
		const tx = token.x * w;
		const ty = token.y * h;
		const radius = h * PLAYER_SIGHT;
		if (frame.sight?.length) {
			ctx.beginPath();
			ctx.rect(0, 0, w, h);
			for (const [index, point] of frame.sight.entries()) {
				if (index) ctx.lineTo(point.x * w, point.y * h);
				else ctx.moveTo(point.x * w, point.y * h);
			}
			ctx.closePath();
			ctx.fillStyle = "rgb(8, 5, 17)";
			ctx.fill("evenodd");
		}
		const fog = ctx.createRadialGradient(tx, ty, radius * 0.71, tx, ty, radius);
		fog.addColorStop(0, "rgba(8, 5, 17, 0)");
		fog.addColorStop(1, "rgb(8, 5, 17)");
		ctx.fillStyle = fog;
		ctx.fillRect(0, 0, w, h);
		return;
	}

	const highlighted = effects.find((effect) => effect.id === selected);
	if (highlighted || draft.length) {
		const points = draft.length ? draft : (highlighted?.points ?? []);
		ctx.strokeStyle = "rgba(213, 196, 255, .93)";
		ctx.fillStyle = "rgb(218, 197, 255)";
		ctx.lineWidth = 1.6;
		ctx.setLineDash([6, 5]);
		polygon(ctx, points, w, h);
		ctx.stroke();
		ctx.setLineDash([]);
		for (const p of points) {
			ctx.beginPath();
			ctx.arc(p.x * w, p.y * h, 3.8, 0, Math.PI * 2);
			ctx.fill();
		}
	}
}
