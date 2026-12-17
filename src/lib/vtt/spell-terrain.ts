import type { Point } from "./grid-math";
import type { VTTScene } from "./types";
import { visionRayHit } from "./vision";
import { blocksSight, distanceToSegment, type VTTWall } from "./walls";

export type SpellTerrain = {
	width: number;
	height: number;
	walls: readonly VTTWall[];
};

export function spellTerrain(
	scene: Pick<VTTScene, "id" | "width" | "height" | "mapScale"> | undefined,
	walls: readonly VTTWall[],
	ready: boolean,
): SpellTerrain | undefined {
	if (!ready || !scene) return;
	return {
		width: scene.width * scene.mapScale,
		height: scene.height * scene.mapScale,
		walls: walls.filter(
			(wall) =>
				wall.sceneId === scene.id &&
				blocksSight(wall) &&
				(wall.x1 !== wall.x2 || wall.y1 !== wall.y2),
		),
	};
}

const EPS = 1e-7;

function cross(a: Point, b: Point, p: Point) {
	return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function lerp(a: Point, b: Point, t: number) {
	return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// A sombra de uma ponta só muda a borda se estiver entre a origem e a borda.
function splitAtCorner(
	cuts: number[],
	origin: Point,
	a: Point,
	b: Point,
	corner: Point,
) {
	const first = cross(origin, corner, a);
	const last = cross(origin, corner, b);
	if (first * last >= 0) return;
	const t = first / (first - last);
	const point = lerp(a, b, t);
	if (
		(point.x - corner.x) * (corner.x - origin.x) +
			(point.y - corner.y) * (corner.y - origin.y) >
		0
	)
		cuts.push(t);
}

// Sutherland–Hodgman. Mantém o semiplano positivo, inclusive a própria reta.
// A ordem dos vértices é preservada. Se o primeiro estiver dentro, continua
// primeiro, o que permite extrair a borda externa de cada leque.
function clipHalfPlane(points: Point[], side: (point: Point) => number) {
	const clipped: Point[] = [];
	for (let i = 0; i < points.length; i++) {
		const a = points[i],
			b = points[(i + 1) % points.length];
		const da = side(a),
			db = side(b);
		if (da >= 0) append(clipped, a);
		if (da * db < 0) append(clipped, lerp(a, b, da / (da - db)));
	}
	return clipped;
}

function append(points: Point[], point: Point) {
	const last = points.at(-1);
	if (
		last &&
		Math.abs(point.x - last.x) < EPS &&
		Math.abs(point.y - last.y) < EPS
	)
		return;
	const before = points.at(-2);
	if (
		before &&
		last &&
		Math.abs(cross(before, last, point)) < EPS &&
		(last.x - before.x) * (point.x - last.x) +
			(last.y - before.y) * (point.y - last.y) >=
			0
	) {
		points.pop();
	}
	points.push(point);
}

/**
 * Cada lado do molde convexo forma um leque com a origem. Dividi-lo nas
 * pontas e interseções dos obstáculos preserva os dois lados de uma porta,
 * inclusive quando o vão é mais estreito que o intervalo entre dois vértices.
 */
export function clipSpellArea(
	origin: Point,
	polygon: Point[],
	terrain: SpellTerrain,
): Point[] {
	const { width, height, walls } = terrain;
	if (
		!(width > 0 && height > 0) ||
		origin.x < 0 ||
		origin.x > width ||
		origin.y < 0 ||
		origin.y > height
	)
		return [];
	const xs = polygon.map((p) => p.x),
		ys = polygon.map((p) => p.y);
	const left = Math.min(...xs),
		right = Math.max(...xs),
		top = Math.min(...ys),
		bottom = Math.max(...ys);
	if (left < 0) polygon = clipHalfPlane(polygon, (p) => p.x);
	if (right > width) polygon = clipHalfPlane(polygon, (p) => width - p.x);
	if (top < 0) polygon = clipHalfPlane(polygon, (p) => p.y);
	if (bottom > height) polygon = clipHalfPlane(polygon, (p) => height - p.y);
	if (polygon.length < 3) return [];
	const near = walls.filter(
		(w) =>
			Math.max(w.x1, w.x2) >= left &&
			Math.min(w.x1, w.x2) <= right &&
			Math.max(w.y1, w.y2) >= top &&
			Math.min(w.y1, w.y2) <= bottom,
	);
	if (near.some((w) => distanceToSegment(origin, w) < EPS)) return [];
	if (!near.length) return polygon;

	const points: Point[] = [];
	for (const [i, a] of polygon.entries()) {
		const b = polygon[(i + 1) % polygon.length];
		if (Math.abs(cross(origin, a, b)) < EPS) {
			append(points, origin);
			continue;
		}
		const cuts = [0, 1];
		for (const w of near) {
			splitAtCorner(cuts, origin, a, b, { x: w.x1, y: w.y1 });
			splitAtCorner(cuts, origin, a, b, { x: w.x2, y: w.y2 });
			const t = visionRayHit(a.x, a.y, b.x - a.x, b.y - a.y, w);
			if (t !== null && t < 1) cuts.push(t);
		}
		cuts.sort((x, y) => x - y);
		for (let j = 1; j < cuts.length; j++) {
			if (cuts[j] - cuts[j - 1] < EPS) continue;
			const start = lerp(a, b, cuts[j - 1]),
				end = lerp(a, b, cuts[j]);
			const mid = lerp(start, end, 0.5);
			let sector = [origin, start, end];
			for (const w of near) {
				const hit = visionRayHit(
					origin.x,
					origin.y,
					mid.x - origin.x,
					mid.y - origin.y,
					w,
				);
				if (hit === null || hit >= 1) continue;
				// O conjunto de barreiras é constante no setor. Duas paredes
				// podem se cruzar dentro dele, criando outro vértice visível.
				const first = { x: w.x1, y: w.y1 },
					last = { x: w.x2, y: w.y2 };
				const sign = Math.sign(cross(first, last, origin));
				sector = clipHalfPlane(sector, (p) => sign * cross(first, last, p));
			}
			for (let k = 1; k < sector.length; k++) append(points, sector[k]);
		}
	}
	const last = points.at(-1);
	if (last && Math.hypot(last.x - points[0].x, last.y - points[0].y) < EPS)
		points.pop();
	return points.length >= 3 ? points : [];
}
