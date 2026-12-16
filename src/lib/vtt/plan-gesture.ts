import { clampPlanZoom, zoomAround } from "./viewport";

/**
 * Os dedos sobre a planta (puro, sem DOM): um dedo joga, dois movem a câmera.
 *
 * Do segundo dedo até o último sair da tela, o gesto é só da câmera. Levantar um
 * dos dois não vira toque nem arrasto novo; pousá-lo de novo retoma a pinça.
 */

type Point = { x: number; y: number };
type View = { x: number; y: number; scale: number };

/** Dedos quase colados: abaixo disto, um tremor viraria um salto de zoom. */
const MIN_GAP_PX = 40;
/** Raio de toque de uma peça, por menor que ela apareça (alvo de 44 px). */
export const TOUCH_REACH_PX = 22;
/** Dedo parado este tempo no vazio: quem conduz passa a selecionar por área. */
export const AREA_HOLD_MS = 450;

export type FingerDown = "first" | "camera";

export function createPlanFingers() {
	const fingers = new Map<number, Point>();
	let camera = false;
	let anchor: { middle: Point; gap: number; view: View } | null = null;

	function pair() {
		const [a, b] = fingers.values();
		if (!a || !b) return null;
		return {
			middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
			gap: Math.max(MIN_GAP_PX, Math.hypot(a.x - b.x, a.y - b.y)),
		};
	}
	function hold(view: View) {
		const now = pair();
		anchor = now && { ...now, view };
	}

	return {
		/** O gesto em curso é da câmera: nada mais pode reagir a estes dedos. */
		get camera() {
			return camera;
		},
		/** Este dedo pousou no mapa? O que pousou numa barra não é da mesa. */
		has(id: number) {
			return fingers.has(id);
		},
		/** `primary`: o navegador garante que não há outro dedo na tela. */
		down(id: number, at: Point, primary: boolean, view: View): FingerDown {
			if (primary) {
				fingers.clear();
				camera = false;
				anchor = null;
			}
			fingers.set(id, at);
			if (fingers.size < 2 && !camera) return "first";
			camera = true;
			hold(view);
			return "camera";
		},
		/** A vista que mantém sob os dedos o mesmo pedaço do mapa. */
		move(id: number, at: Point, minScale: number): View | null {
			if (!fingers.has(id)) return null;
			fingers.set(id, at);
			const now = camera ? pair() : null;
			if (!now || !anchor) return null;
			const { view } = anchor;
			const wanted = view.scale * (now.gap / anchor.gap);
			const scale = clampPlanZoom(
				Math.max(wanted, Math.min(minScale, view.scale)),
			);
			const zoomed = zoomAround(view, anchor.middle, scale);
			return {
				x: zoomed.x + now.middle.x - anchor.middle.x,
				y: zoomed.y + now.middle.y - anchor.middle.y,
				scale,
			};
		},
		/** `true` quando o dedo que saiu fazia parte de um gesto de câmera. */
		up(id: number, view: View) {
			const was = camera;
			if (!fingers.delete(id)) return false;
			if (fingers.size === 0) camera = false;
			hold(view);
			return was;
		},
	};
}

/** Uma escrita por quadro: os dedos mandam mais eventos do que a tela mostra. */
export function createFrameWriter<T>(write: (value: T) => void) {
	let frame = 0;
	let next: { value: T } | null = null;
	function flush() {
		cancelAnimationFrame(frame);
		frame = 0;
		const pending = next;
		next = null;
		if (pending) write(pending.value);
	}
	return {
		push(value: T) {
			next = { value };
			if (!frame) frame = requestAnimationFrame(flush);
		},
		flush,
		drop() {
			next = null;
			flush();
		},
	};
}

/**
 * A peça que o dedo quis tocar. Longe, uma peça tem poucos pixels: vale a de
 * borda mais próxima a até meio alvo de toque, e nunca a que só está por cima.
 */
export function touchedPiece<
	T extends { x: number; y: number; radius: number },
>(world: Point, pieces: readonly T[], scale: number): T | undefined {
	const reach = TOUCH_REACH_PX / scale;
	let best: T | undefined;
	let bestGap = Number.POSITIVE_INFINITY;
	for (const piece of pieces) {
		const distance = Math.hypot(world.x - piece.x, world.y - piece.y);
		if (distance > Math.max(piece.radius, reach)) continue;
		const gap = distance - piece.radius;
		if (gap < bestGap) {
			best = piece;
			bestGap = gap;
		}
	}
	return best;
}

/** Faixa da borda que puxa a câmera enquanto um dedo arrasta uma peça. */
const EDGE_PX = 28;
const EDGE_SPEED = 0.55;
/** Tremor do dedo que não conta como ir mais para fora. */
const EDGE_SLOP_PX = 6;

type Area = { left: number; right: number; top: number; bottom: number };

/**
 * De onde se conta o empurrão da borda. Quem pega a peça já encostada na borda
 * não quer que o mapa fuja: ele só anda depois que o dedo vai mais para fora.
 */
export function edgeRest(rest: Point, at: Point, area: Area): Point {
	const axis = (from: number, value: number, start: number, end: number) =>
		value >= start + EDGE_PX && value <= end - EDGE_PX ? value : from;
	return {
		x: axis(rest.x, at.x, area.left, area.right),
		y: axis(rest.y, at.y, area.top, area.bottom),
	};
}

/**
 * Quanto a câmera anda, em px, com a peça segurada perto da borda da área livre.
 * Cresce até a borda: encostar de leve anda devagar.
 */
export function edgePush(
	at: Point,
	rest: Point,
	area: Area,
	elapsedMs: number,
): Point {
	const push = (value: number, from: number, start: number, end: number) => {
		if (end - start < EDGE_PX * 4) return 0;
		const before =
			value < from - EDGE_SLOP_PX ? (start + EDGE_PX - value) / EDGE_PX : 0;
		const after =
			value > from + EDGE_SLOP_PX ? (value - end + EDGE_PX) / EDGE_PX : 0;
		const pull = (amount: number) => Math.min(1, Math.max(0, amount));
		return (pull(before) - pull(after)) * EDGE_SPEED * Math.min(elapsedMs, 50);
	};
	return {
		x: push(at.x, rest.x, area.left, area.right),
		y: push(at.y, rest.y, area.top, area.bottom),
	};
}
