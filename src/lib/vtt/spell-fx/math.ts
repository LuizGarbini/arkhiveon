import type { FxPoint } from "./types";

export const TAU = Math.PI * 2;
export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Progresso de 0 a 1 dentro de um trecho da linha do tempo. */
export const span = (time: number, from: number, to: number) =>
	clamp01((time - from) / (to - from));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const easeIn = (t: number) => t * t;
/** Sobe, fica e desce sem degrau. */
export const envelope = (t: number, rise: number, fall: number) =>
	smooth(clamp01(t / rise)) * smooth(clamp01((1 - t) / fall));

/** Número de 0 a 1 que depende só da semente: nada é sorteado a cada quadro. */
export function noise(seed: number, index: number, channel = 0) {
	let h =
		Math.imul(seed | 0, 374761393) ^
		Math.imul(index + 1, 668265263) ^
		Math.imul(channel + 1, 2147483647);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h ^= h >>> 16;
	return (h >>> 0) / 4294967296;
}
export const signed = (seed: number, index: number, channel = 0) =>
	noise(seed, index, channel) * 2 - 1;

export function lerp(a: FxPoint, b: FxPoint, t: number): FxPoint {
	return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}
export function offset(a: FxPoint, x: number, y: number, z: number): FxPoint {
	return [a[0] + x, a[1] + y, a[2] + z];
}
export const groundDistance = (a: FxPoint, b: FxPoint) =>
	Math.hypot(b[0] - a[0], b[2] - a[2]);
export const heading = (a: FxPoint, b: FxPoint) =>
	Math.atan2(b[2] - a[2], b[0] - a[0]);

export function center(points: readonly FxPoint[]): FxPoint {
	const sum = [0, 0, 0];
	for (const point of points)
		for (let axis = 0; axis < 3; axis++) sum[axis] += point[axis];
	const n = Math.max(1, points.length);
	return [sum[0] / n, sum[1] / n, sum[2] / n];
}

/** Semente estável a partir do id da conjuração. */
export function seedOf(id: string) {
	let hash = 2166136261;
	for (let i = 0; i < id.length; i++)
		hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
	return hash >>> 0;
}
