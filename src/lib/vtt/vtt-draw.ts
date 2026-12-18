import { Container, Graphics, Text } from "pixi.js";
import { type Point, rulerTickPoints, ZERO_ORIGIN } from "./grid-math";
import {
	type LightZoneGeometry,
	SCONCE_WALL_OFFSET,
	type SconceMount,
} from "./light-zones";
import {
	formatCells,
	formatDistance,
	rulerPathCells,
	rulerPathPoints,
	rulerWaypoints,
} from "./ruler-path";
import type { SpellTerrain } from "./spell-terrain";
import {
	spellAreaPolygon,
	templateMeasureText,
	templateReach,
	templateReachPoint,
	type VTTSpellTemplate,
} from "./template-math";
import type { VTTGridType, VTTRulerMeasurement } from "./types";
import type { LightLevel } from "./vision";

export function parseHexColor(
	color: string | null | undefined,
	fallback = 0xa855f7,
): number {
	if (typeof color !== "string" || color.length === 0) return fallback;
	const parsed = Number.parseInt(color.replace("#", "0x"), 16);
	return Number.isFinite(parsed) ? parsed : fallback;
}

const LABEL_FONT = ["Inter Variable", "Inter", "system-ui", "sans-serif"];
/** Contorno escuro das linhas: lê sobre mapa claro e escuro. */
const OUTLINE = 0x09090b;

/** Remove e libera os rótulos (Text guarda textura própria). */
export function clearLabels(labels: Container) {
	for (const child of labels.removeChildren())
		child.destroy({ children: true });
}

/**
 * Pílula de medida no mundo, com tamanho fixo na tela: a escala desfaz o zoom
 * (`viewScale`), então o texto não some ao afastar nem cresce ao aproximar.
 */
export interface WorldBounds {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}

export function addMeasureLabel(
	labels: Container,
	text: string,
	x: number,
	y: number,
	opts: {
		viewScale: number;
		accent: number;
		emphasis?: boolean;
		/** Área visível (mundo): a pílula não passa da borda. */
		bounds?: WorldBounds;
	},
) {
	const pill = new Container();
	pill.eventMode = "none";
	const label = new Text({
		text,
		resolution: Math.max(2, globalThis.devicePixelRatio || 1),
		style: {
			fontFamily: LABEL_FONT,
			fontSize: opts.emphasis ? 14 : 11.5,
			fontWeight: opts.emphasis ? "700" : "600",
			fill: dsColor("--foreground", 0xf4f4f5),
		},
	});
	label.anchor.set(0.5);
	const padX = opts.emphasis ? 10 : 7;
	const padY = opts.emphasis ? 5 : 3;
	const width = label.width + padX * 2;
	const height = label.height + padY * 2;
	const bg = new Graphics();
	bg.roundRect(-width / 2, -height / 2, width, height, height / 2);
	bg.fill({ color: dsColor("--card", 0x1c1a24), alpha: 0.94 });
	bg.stroke({ width: 1.5, color: opts.accent, alpha: 0.95 });
	pill.addChild(bg, label);
	const k = 1 / (opts.viewScale || 1);
	let px = x;
	let py = y;
	const b = opts.bounds;
	if (b) {
		const halfW = (width / 2 + 8) * k;
		const halfH = (height / 2 + 8) * k;
		if (b.x1 - b.x0 > halfW * 2)
			px = Math.min(b.x1 - halfW, Math.max(b.x0 + halfW, px));
		if (b.y1 - b.y0 > halfH * 2)
			py = Math.min(b.y1 - halfH, Math.max(b.y0 + halfH, py));
	}
	pill.position.set(px, py);
	pill.scale.set(k);
	labels.addChild(pill);
}

export interface RulerDrawOptions {
	gridType: VTTGridType;
	gridSize: number;
	origin?: Point;
	viewScale: number;
	color: string | null | undefined;
	/** Prefixo do total (nome de quem mede, na régua de outro jogador). */
	owner?: string;
	/** Área visível: o total junto ao cursor não sai da tela. */
	bounds?: WorldBounds;
}

/**
 * Régua com pontos: casas atravessadas, caminho com contorno, pontos fixados,
 * distância de cada trecho e o total junto à ponta. Espessuras e rótulos
 * acompanham `viewScale` para ficarem iguais em qualquer zoom.
 */
export function drawRulerPath(
	layer: Graphics,
	labels: Container,
	measurement: VTTRulerMeasurement,
	opts: RulerDrawOptions,
) {
	const accent = parseHexColor(opts.color ?? measurement.color, 0x38bdf8);
	const k = 1 / (opts.viewScale || 1);
	const origin = opts.origin ?? ZERO_ORIGIN;
	const path = rulerPathPoints(measurement);
	const fixed = rulerWaypoints(measurement);

	for (const cell of rulerPathCells(
		path,
		opts.gridType,
		opts.gridSize,
		origin,
	)) {
		layer.rect(cell.x, cell.y, opts.gridSize, opts.gridSize);
	}
	layer.fill({ color: accent, alpha: 0.16 });

	if (path.length > 1) {
		layer.moveTo(path[0].x, path[0].y);
		for (let i = 1; i < path.length; i++) layer.lineTo(path[i].x, path[i].y);
		layer.stroke({
			width: 7 * k,
			color: OUTLINE,
			alpha: 0.55,
			cap: "round",
			join: "round",
		});
		layer.moveTo(path[0].x, path[0].y);
		for (let i = 1; i < path.length; i++) layer.lineTo(path[i].x, path[i].y);
		layer.stroke({
			width: 3.5 * k,
			color: accent,
			alpha: 1,
			cap: "round",
			join: "round",
		});
	}

	// Sem casas pintadas (hex ou sem grid), marcas discretas a cada casa.
	if (opts.gridType !== "square") {
		for (let i = 1; i < path.length; i++) {
			const a = path[i - 1];
			const b = path[i];
			const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
			const nx = (-(b.y - a.y) / len) * 5 * k;
			const ny = ((b.x - a.x) / len) * 5 * k;
			for (const tick of rulerTickPoints(a, b, opts.gridSize)) {
				layer.moveTo(tick.x - nx, tick.y - ny);
				layer.lineTo(tick.x + nx, tick.y + ny);
			}
		}
		layer.stroke({ width: 2 * k, color: accent, alpha: 0.85 });
	}

	for (const p of fixed) layer.circle(p.x, p.y, 5.5 * k);
	layer.fill({ color: accent });
	for (const p of fixed) layer.circle(p.x, p.y, 5.5 * k);
	layer.stroke({ width: 2 * k, color: OUTLINE, alpha: 0.8 });
	const end = path[path.length - 1];
	if (!measurement.pinned && path.length > fixed.length) {
		layer.circle(end.x, end.y, 4 * k);
		layer.fill({ color: dsColor("--foreground", 0xf4f4f5) });
		layer.circle(end.x, end.y, 4 * k);
		layer.stroke({ width: 2 * k, color: accent });
	}

	const unit = measurement.unit;
	const segments = measurement.segments ?? [];
	if (segments.length > 1) {
		for (let i = 1; i < path.length && i - 1 < segments.length; i++) {
			const a = path[i - 1];
			const b = path[i];
			const len = Math.hypot(b.x - a.x, b.y - a.y);
			if (len * (opts.viewScale || 1) < 56) continue;
			const nx = (-(b.y - a.y) / len) * 14 * k;
			const ny = ((b.x - a.x) / len) * 14 * k;
			addMeasureLabel(
				labels,
				formatDistance(segments[i - 1], unit),
				(a.x + b.x) / 2 + nx,
				(a.y + b.y) / 2 + ny,
				{ viewScale: opts.viewScale, accent },
			);
		}
	}

	if (path.length > 1) {
		const cells = formatCells(measurement.cells);
		const total = formatDistance(measurement.distance, unit);
		const text = [opts.owner, cells ? `${total} · ${cells}` : total]
			.filter(Boolean)
			.join(" · ");
		addMeasureLabel(labels, text, end.x + 22 * k, end.y - 22 * k, {
			viewScale: opts.viewScale,
			accent,
			emphasis: true,
			bounds: opts.bounds,
		});
	}
}

function tracePolygon(layer: Graphics, points: Point[]) {
	if (points.length < 2) return;
	layer.moveTo(points[0].x, points[0].y);
	for (let i = 1; i < points.length; i++) {
		layer.lineTo(points[i].x, points[i].y);
	}
	layer.closePath();
}

function fillPolygon(
	layer: Graphics,
	points: Point[],
	color: number,
	fillAlpha: number,
	strokeWidth: number,
) {
	if (points.length < 2) return;
	tracePolygon(layer, points);
	layer.fill({ color, alpha: fillAlpha });
	layer.stroke({ width: strokeWidth, color, alpha: 0.92 });
}

export interface TemplateDrawOptions {
	terrain?: SpellTerrain;
	viewScale: number;
	scaleDistance: number;
	unit: string;
	/** Contorno com `--primary` do DS. */
	selected?: boolean;
}

/**
 * Molde com a medida: área preenchida, linha do alcance (raio da esfera,
 * eixo do cone e da linha) e o rótulo "Cone 60° · 9 m" além da ponta.
 */
export function drawSpellTemplate(
	layer: Graphics,
	template: VTTSpellTemplate,
	gridSize: number,
	labels?: Container,
	opts?: TemplateDrawOptions,
) {
	const color = parseHexColor(template.color);
	const origin = { x: template.originX, y: template.originY };
	const target = { x: template.targetX, y: template.targetY };
	const reach = templateReach(template, gridSize);
	const k = 1 / (opts?.viewScale || 1);
	const polygon = spellAreaPolygon(template, gridSize, opts?.terrain);
	if (polygon.length < 3) return;
	fillPolygon(layer, polygon, color, 0.2, 2 * k);
	if (opts?.selected) {
		tracePolygon(layer, polygon);
		layer.stroke({
			width: 4 * k,
			color: dsColor("--primary", 0xa855f7),
			alpha: 1,
		});
	}
	// Para a área recortada, a medida nominal fica na origem. O eixo do
	// alcance completo poderia atravessar uma porta fechada.
	const { point, dir } = template.respectWalls
		? { point: origin, dir: { x: 0, y: -1 } }
		: templateReachPoint(template.kind, origin, target, gridSize, reach);
	if (!template.respectWalls && template.kind !== "cube") {
		layer.moveTo(origin.x, origin.y);
		layer.lineTo(point.x, point.y);
		layer.stroke({ width: 1.5 * k, color, alpha: 0.75 });
	}
	layer.circle(origin.x, origin.y, 5 * k);
	layer.fill({ color, alpha: 1 });
	layer.circle(origin.x, origin.y, 5 * k);
	layer.stroke({ width: 2 * k, color: OUTLINE, alpha: 0.8 });

	if (!labels || !opts) return;
	addMeasureLabel(
		labels,
		templateMeasureText(template.kind, reach, opts.scaleDistance, opts.unit),
		point.x + dir.x * 26 * k,
		point.y + dir.y * 18 * k,
		{ viewScale: opts.viewScale, accent: color, emphasis: true },
	);
}

/** Cor padrão das paredes: a mesma do anel de token. */
const WALL_COLOR = 0xd4d4d8;
/**
 * Prévia do desenho: token `--chart-1` do DS (violeta claro do tema), diferente
 * do `--primary` da parede selecionada. O número é só o fallback sem DOM.
 */
export const WALL_PREVIEW_TOKEN = "--chart-1";
const WALL_PREVIEW_FALLBACK = 0xc4b5fd;

const dsColorCache = new Map<string, number>();

/**
 * Cor de uma variável do DS (ex.: `--primary`, em oklch) como número para o
 * Pixi: o navegador converte pintando 1 pixel num canvas 2D. Sem canvas (jsdom)
 * ou sem a variável, usa `fallback`. Cache pelo valor da variável (tema).
 */
export function dsColor(cssVar: string, fallback: number): number {
	if (typeof document === "undefined") return fallback;
	// Lida do body: o tema escuro vem da classe `.dark` nele.
	const value = getComputedStyle(document.body).getPropertyValue(cssVar).trim();
	if (!value) return fallback;
	const cached = dsColorCache.get(value);
	if (cached !== undefined) return cached;
	let color = fallback;
	try {
		const ctx = document.createElement("canvas").getContext("2d");
		if (ctx) {
			ctx.fillStyle = value;
			ctx.fillRect(0, 0, 1, 1);
			const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
			color = (r << 16) | (g << 8) | b;
		}
	} catch {
		color = fallback;
	}
	dsColorCache.set(value, color);
	return color;
}

/** Vértices (sem repetir) das paredes selecionadas, para os handles. */
export function selectedWallVertices(
	walls: readonly {
		id: string;
		x1: number;
		y1: number;
		x2: number;
		y2: number;
	}[],
	selectedIds: readonly string[],
): Point[] {
	const selected = new Set(selectedIds);
	const seen = new Set<string>();
	const out: Point[] = [];
	for (const w of walls) {
		if (!selected.has(w.id)) continue;
		for (const p of [
			{ x: w.x1, y: w.y1 },
			{ x: w.x2, y: w.y2 },
		]) {
			const k = `${p.x},${p.y}`;
			if (seen.has(k)) continue;
			seen.add(k);
			out.push(p);
		}
	}
	return out;
}

/** Lado do handle quadrado do vértice, em unidades do mapa. */
export const WALL_HANDLE_SIZE = 10;

/**
 * Todas as paredes num único Graphics: um caminho para as normais e outro para
 * as selecionadas, mais os handles quadrados nos vértices das selecionadas
 * (estilo path do Figma: miolo `--background`, borda `--primary`).
 * Espessura em unidades do mapa (acompanha o zoom, como a grade), para o zoom
 * não exigir redesenho.
 */
type DrawableWall = {
	id: string;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	kind?: "wall" | "door" | "window";
	isOpen?: boolean;
};

// Porta fechada: âmbar escuro; aberta: âmbar claro (é objeto do mapa, não token).
const DOOR_CLOSED_COLOR = 0xd97706;
const DOOR_OPEN_COLOR = 0xfbbf24;
const DOOR_BADGE_COLOR = 0x18181b;
// Janela fechada: ciano; aberta: ciano claro (a porta é âmbar, a janela é outra cor).
const WINDOW_CLOSED_COLOR = 0x22d3ee;
const WINDOW_OPEN_COLOR = 0x67e8f9;

/**
 * Portas e janelas, para todo mundo ver (o jogador só vê as que já revelou). Cada
 * uma é só um ÍCONE no meio do vão, sem desenhar o traço: um selo escuro com uma
 * porta fechada (laranja) ou entreaberta (amarela), ou uma janela com vidraças
 * (ciano) ou com as folhas abertas (ciano claro). O ícone é também o que se clica
 * para abrir e fechar.
 */
export function drawDoors(
	layer: Graphics,
	walls: readonly DrawableWall[],
	iconRadius = 14,
) {
	layer.clear();
	const s = iconRadius / 14; // o desenho é feito para raio 14
	for (const w of walls) {
		if (w.kind !== "door" && w.kind !== "window") continue;
		const cx = (w.x1 + w.x2) / 2;
		const cy = (w.y1 + w.y2) / 2;
		if (w.kind === "window") {
			drawWindowIcon(layer, cx, cy, iconRadius, w.isOpen === true);
			continue;
		}
		const color = w.isOpen ? DOOR_OPEN_COLOR : DOOR_CLOSED_COLOR;
		// Selo
		layer.circle(cx, cy, iconRadius);
		layer.fill({ color: DOOR_BADGE_COLOR, alpha: 0.92 });
		layer.circle(cx, cy, iconRadius);
		layer.stroke({ width: 2 * s, color, alpha: 1 });
		// Batente da porta
		layer.roundRect(cx - 4.5 * s, cy - 6.5 * s, 9 * s, 13 * s, 1 * s);
		layer.stroke({ width: 1.6 * s, color, alpha: 1 });
		if (w.isOpen) {
			// Folha entreaberta (perspectiva): o vão escuro e a folha virada
			layer.poly([
				cx - 4.5 * s,
				cy - 6.5 * s,
				cx + 1.5 * s,
				cy - 4.5 * s,
				cx + 1.5 * s,
				cy + 7.5 * s,
				cx - 4.5 * s,
				cy + 6.5 * s,
			]);
			layer.fill({ color, alpha: 0.9 });
		} else {
			// Puxador
			layer.circle(cx + 2 * s, cy, 1.1 * s);
			layer.fill({ color, alpha: 1 });
		}
	}
}

/** Selo da janela: batente quadrado com vidraças (fechada) ou folhas abertas. */
function drawWindowIcon(
	layer: Graphics,
	cx: number,
	cy: number,
	iconRadius: number,
	isOpen: boolean,
) {
	const s = iconRadius / 14;
	const color = isOpen ? WINDOW_OPEN_COLOR : WINDOW_CLOSED_COLOR;
	layer.circle(cx, cy, iconRadius);
	layer.fill({ color: DOOR_BADGE_COLOR, alpha: 0.92 });
	layer.circle(cx, cy, iconRadius);
	layer.stroke({ width: 2 * s, color, alpha: 1 });
	// Batente
	layer.roundRect(cx - 5.5 * s, cy - 5.5 * s, 11 * s, 11 * s, 1 * s);
	layer.stroke({ width: 1.6 * s, color, alpha: 1 });
	if (isOpen) {
		// Duas folhas viradas para fora (perspectiva), com o vão aberto no meio
		layer.poly([
			cx - 5.5 * s,
			cy - 5.5 * s,
			cx - 2 * s,
			cy - 4 * s,
			cx - 2 * s,
			cy + 4 * s,
			cx - 5.5 * s,
			cy + 5.5 * s,
		]);
		layer.fill({ color, alpha: 0.9 });
		layer.poly([
			cx + 5.5 * s,
			cy - 5.5 * s,
			cx + 2 * s,
			cy - 4 * s,
			cx + 2 * s,
			cy + 4 * s,
			cx + 5.5 * s,
			cy + 5.5 * s,
		]);
		layer.fill({ color, alpha: 0.9 });
	} else {
		// Vidraças em cruz
		layer.moveTo(cx, cy - 5.5 * s);
		layer.lineTo(cx, cy + 5.5 * s);
		layer.moveTo(cx - 5.5 * s, cy);
		layer.lineTo(cx + 5.5 * s, cy);
		layer.stroke({ width: 1.2 * s, color, alpha: 1 });
	}
}

export function drawWalls(
	layer: Graphics,
	walls: readonly DrawableWall[],
	selectedIds: readonly string[],
) {
	layer.clear();
	if (walls.length === 0) return;
	const selected = new Set(selectedIds);
	let normal = 0;
	for (const w of walls) {
		if (selected.has(w.id)) continue;
		// Porta e janela: o ícone vem de drawDoors; na camada do mestre o vão aparece
		// como um traço fino, para ele ver o tamanho dela (a selecionada é destacada
		// abaixo).
		if (w.kind === "door" || w.kind === "window") continue;
		layer.moveTo(w.x1, w.y1);
		layer.lineTo(w.x2, w.y2);
		normal++;
	}
	if (normal > 0)
		layer.stroke({ width: 4, color: WALL_COLOR, alpha: 0.95, cap: "round" });
	// Vão das portas (âmbar) e das janelas (ciano), só aqui, na camada do mestre:
	// traço fino para ver o tamanho.
	for (const [kind, color] of [
		["door", DOOR_CLOSED_COLOR],
		["window", WINDOW_CLOSED_COLOR],
	] as const) {
		let spans = 0;
		for (const w of walls) {
			if (w.kind !== kind || selected.has(w.id)) continue;
			layer.moveTo(w.x1, w.y1);
			layer.lineTo(w.x2, w.y2);
			spans++;
		}
		if (spans > 0) layer.stroke({ width: 2, color, alpha: 0.6, cap: "round" });
	}
	if (selected.size === 0) return;
	const primary = dsColor("--primary", 0xa855f7);
	const background = dsColor("--background", 0x18181b);
	for (const w of walls) {
		if (!selected.has(w.id)) continue;
		layer.moveTo(w.x1, w.y1);
		layer.lineTo(w.x2, w.y2);
	}
	layer.stroke({ width: 5, color: primary, cap: "round" });
	const h = WALL_HANDLE_SIZE;
	for (const p of selectedWallVertices(walls, selectedIds))
		layer.rect(p.x - h / 2, p.y - h / 2, h, h);
	layer.fill({ color: background });
	layer.stroke({ width: 2, color: primary });
}

/** Polilinha em desenho + segmento até o cursor (mais leve) e os pontos. */
export function drawWallPreview(
	layer: Graphics,
	points: readonly Point[],
	cursor: Point | null,
) {
	layer.clear();
	if (points.length === 0) return;
	const WALL_PREVIEW_COLOR = dsColor(WALL_PREVIEW_TOKEN, WALL_PREVIEW_FALLBACK);
	layer.moveTo(points[0].x, points[0].y);
	for (let i = 1; i < points.length; i++)
		layer.lineTo(points[i].x, points[i].y);
	if (points.length > 1)
		layer.stroke({ width: 4, color: WALL_PREVIEW_COLOR, cap: "round" });
	const last = points[points.length - 1];
	if (cursor) {
		layer.moveTo(last.x, last.y);
		layer.lineTo(cursor.x, cursor.y);
		layer.stroke({
			width: 3,
			color: WALL_PREVIEW_COLOR,
			alpha: 0.55,
			cap: "round",
		});
	}
	for (const p of points) layer.circle(p.x, p.y, 5);
	if (cursor) layer.circle(cursor.x, cursor.y, 5);
	layer.fill({ color: WALL_PREVIEW_COLOR });
}

/** Raio, em px de TELA, do anel que marca onde o ímã encaixou. */
export const WALL_MAGNET_RING_PX = 9;

/**
 * Anel discreto na ponta em que o ímã encaixou (tamanho fixo na tela, qualquer
 * zoom). Desenha por cima do que já está na camada; quem chama limpa antes.
 */
export function drawWallMagnet(
	layer: Graphics,
	point: Point | null,
	viewScale: number,
) {
	if (!point) return;
	const k = 1 / Math.max(viewScale, 0.01);
	const primary = dsColor("--primary", 0xa855f7);
	const background = dsColor("--background", 0x18181b);
	layer.circle(point.x, point.y, WALL_MAGNET_RING_PX * k);
	layer.fill({ color: background, alpha: 0.35 });
	layer.circle(point.x, point.y, WALL_MAGNET_RING_PX * k);
	layer.stroke({ width: 2 * k, color: primary, alpha: 0.95 });
}

export interface MoveArrowOptions {
	viewScale: number;
	gridSize: number;
	color: number;
	/** Movimento em destaque (forte) ou só trilha de fundo (fraca). */
	emphasis: boolean;
	/** Texto junto ao caminho ("4,5 m"); só no movimento em destaque. */
	caption?: string;
	bounds?: WorldBounds;
}

/**
 * Movimento de um token no mapa: anel vazado onde ele estava, caminho
 * tracejado e seta na chegada. Espessuras e rótulo acompanham `viewScale`.
 */
export function drawMoveArrow(
	layer: Graphics,
	labels: Container,
	from: Point,
	to: Point,
	opts: MoveArrowOptions,
) {
	const k = 1 / (opts.viewScale || 1);
	const alpha = opts.emphasis ? 1 : 0.38;
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const length = Math.hypot(dx, dy);
	if (length < 1) return;
	const ux = dx / length;
	const uy = dy / length;
	const radius = opts.gridSize * 0.42;

	// Anel da origem: onde o token estava antes do movimento.
	layer.circle(from.x, from.y, radius);
	layer.stroke({
		width: (opts.emphasis ? 3 : 2) * k,
		color: opts.color,
		alpha,
	});
	layer.circle(from.x, from.y, radius);
	layer.fill({ color: opts.color, alpha: opts.emphasis ? 0.12 : 0.05 });

	// Caminho tracejado, da borda do anel até perto do destino.
	const startAt = Math.min(radius, length / 2);
	const endAt = Math.max(startAt, length - radius * 0.9);
	const dash = 10 * k;
	const gap = 7 * k;
	for (let at = startAt; at < endAt; at += dash + gap) {
		const a = at;
		const b = Math.min(at + dash, endAt);
		layer.moveTo(from.x + ux * a, from.y + uy * a);
		layer.lineTo(from.x + ux * b, from.y + uy * b);
	}
	layer.stroke({
		width: (opts.emphasis ? 3.5 : 2) * k,
		color: opts.color,
		alpha,
		cap: "round",
	});

	// Ponta da seta apontando para o destino.
	const tip = {
		x: to.x - ux * radius * 0.9,
		y: to.y - uy * radius * 0.9,
	};
	const head = (opts.emphasis ? 16 : 11) * k;
	const nx = -uy;
	const ny = ux;
	layer.moveTo(tip.x, tip.y);
	layer.lineTo(
		tip.x - ux * head + nx * head * 0.55,
		tip.y - uy * head + ny * head * 0.55,
	);
	layer.lineTo(
		tip.x - ux * head - nx * head * 0.55,
		tip.y - uy * head - ny * head * 0.55,
	);
	layer.closePath();
	layer.fill({ color: opts.color, alpha });

	if (opts.caption) {
		addMeasureLabel(
			labels,
			opts.caption,
			(from.x + to.x) / 2 + nx * 18 * k,
			(from.y + to.y) / 2 + ny * 18 * k,
			{
				viewScale: opts.viewScale,
				accent: opts.color,
				emphasis: true,
				bounds: opts.bounds,
			},
		);
	}
}

/* ------------------------------------------------------------------ */
/* Áreas de luz (só o mestre vê)                                       */
/* ------------------------------------------------------------------ */

const LIGHT_ZONE_COLORS = {
	bright: 0xfbbf24, // luz do dia: âmbar
	dim: 0x38bdf8, // penumbra: azul
	dark: 0x818cf8, // escuridão: índigo
} as const;

const LIGHT_ZONE_FILL_ALPHA = { bright: 0.14, dim: 0.16, dark: 0.24 } as const;

function pathLightGeometry(layer: Graphics, zone: LightZoneGeometry) {
	if (zone.shape === "circle") {
		layer.circle(zone.x, zone.y, zone.radius);
	} else if (zone.shape === "rect") {
		layer.rect(zone.x, zone.y, zone.width, zone.height);
	} else {
		layer.poly(zone.points.flatMap((p) => [p.x, p.y]));
	}
}

/**
 * Áreas de luz na camada do mestre: contorno e véu na cor da luz (âmbar = dia,
 * azul = penumbra, índigo = escuridão); a selecionada ganha contorno grosso.
 */
export function drawLightZones(
	layer: Graphics,
	zones: readonly (LightZoneGeometry & { id: string; level: LightLevel })[],
	selectedId: string | null,
) {
	layer.clear();
	for (const zone of zones) {
		if (zone.shape === "circle" && zone.source) {
			const color = LIGHT_ZONE_COLORS.bright;
			const selected = zone.id === selectedId;
			if (selected)
				layer
					.circle(zone.x, zone.y, zone.radius)
					.stroke({ color, width: 2, alpha: 0.65 });
			layer
				.circle(zone.x, zone.y, 12)
				.stroke({ color, width: 2, alpha: selected ? 1 : 0.55 });
			if (zone.level === "dark")
				layer.circle(zone.x, zone.y, 3).fill({ color, alpha: 0.65 });
			continue;
		}
		const color = LIGHT_ZONE_COLORS[zone.level];
		pathLightGeometry(layer, zone);
		layer.fill({ color, alpha: LIGHT_ZONE_FILL_ALPHA[zone.level] });
		pathLightGeometry(layer, zone);
		layer.stroke({
			width: zone.id === selectedId ? 4 : 2,
			color,
			alpha: zone.id === selectedId ? 1 : 0.75,
		});
	}
}

/**
 * Prévia do que está sendo desenhado: o círculo ou retângulo do arrasto, ou o
 * polígono com a linha até o cursor.
 */
export function drawLightPreview(
	layer: Graphics,
	level: LightLevel,
	preview:
		| { kind: "geometry"; geometry: LightZoneGeometry }
		| { kind: "sconce"; mount: SconceMount }
		| { kind: "polygon"; points: readonly Point[]; cursor: Point | null }
		| null,
) {
	layer.clear();
	if (!preview) return;
	const color = LIGHT_ZONE_COLORS[level];
	if (preview.kind === "geometry") {
		const { geometry } = preview;
		pathLightGeometry(layer, geometry);
		layer.fill({ color, alpha: LIGHT_ZONE_FILL_ALPHA[level] });
		pathLightGeometry(layer, geometry);
		layer.stroke({ width: 3, color, alpha: 0.9 });
		if (geometry.shape === "circle" && geometry.mountAngle !== undefined)
			drawSconceMountPreview(
				layer,
				{ x: geometry.x, y: geometry.y, angle: geometry.mountAngle },
				color,
			);
		return;
	}
	if (preview.kind === "sconce") {
		drawSconceMountPreview(layer, preview.mount, color);
		return;
	}
	const { points, cursor } = preview;
	if (points.length === 0) return;
	layer.moveTo(points[0].x, points[0].y);
	for (let i = 1; i < points.length; i++)
		layer.lineTo(points[i].x, points[i].y);
	if (cursor) layer.lineTo(cursor.x, cursor.y);
	layer.stroke({ width: 3, color, alpha: 0.9, cap: "round", join: "round" });
	for (const p of points) layer.circle(p.x, p.y, 5);
	layer.fill({ color });
}

function drawSconceMountPreview(
	layer: Graphics,
	mount: SconceMount,
	color: number,
) {
	const nx = Math.cos(mount.angle);
	const ny = Math.sin(mount.angle);
	const wallX = mount.x - nx * SCONCE_WALL_OFFSET;
	const wallY = mount.y - ny * SCONCE_WALL_OFFSET;
	layer
		.moveTo(wallX - ny * 8, wallY + nx * 8)
		.lineTo(wallX + ny * 8, wallY - nx * 8)
		.moveTo(wallX, wallY)
		.lineTo(mount.x, mount.y)
		.stroke({ color, width: 2, cap: "round" })
		.circle(mount.x, mount.y, 5)
		.fill({ color });
}
