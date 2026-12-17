/**
 * A magia tomando a área marcada, na planta. A frente de onda anda no tempo de
 * `areaWave`, o mesmo dos aros dos alvos e da mesa 3D: o fogo chega em cada um
 * quando o dano chega. Quem chama recorta no contorno da magia.
 */
import { AREA_EFFECTS, type AreaEffect } from "../area-impact";
import { clamp01, envelope, mix, noise, signed, span, TAU } from "./math";
import type { FxColor, FxPen, FxPoint } from "./types";

/** Tempo que brasa, gelo e fumaça levam para sumir depois da onda. */
const AFTER_MS = 1100;
const MAX_PUFFS_PER_BURST = 64;

export const areaBurstDuration = (effect: AreaEffect) =>
	AREA_EFFECTS[effect].duration + AFTER_MS;

type Mote = { at: FxPoint; born: number; size: number; seed: number };

/** Pontos espalhados por igual no disco, cada um aceso quando a onda passa. */
function motes(origin: FxPoint, radius: number, arrival: number, seed: number) {
	const count = Math.min(MAX_PUFFS_PER_BURST, Math.round(10 + radius * 11));
	return Array.from({ length: count }, (_, i): Mote => {
		const reach = Math.sqrt((i + 0.5) / count);
		// Ângulo de ouro: cobre a área sem fileiras nem buracos.
		const angle = i * 2.39996 + signed(seed, i) * 0.4;
		return {
			at: [
				origin[0] + Math.cos(angle) * reach * radius,
				0,
				origin[2] + Math.sin(angle) * reach * radius,
			],
			born: reach * arrival + noise(seed, i, 1) * 60,
			size: mix(0.7, 1.25, noise(seed, i, 2)),
			seed: noise(seed, i, 3),
		};
	});
}

const FIRE: FxColor = [1, 0.46, 0.12];
const SMOKE: FxColor = [0.16, 0.13, 0.12];
const ICE: FxColor = [0.62, 0.92, 1];
const BOLT: FxColor = [0.66, 0.74, 1];
const ARCANE: FxColor = [0.74, 0.5, 1];

export function drawAreaBurst(
	pen: FxPen,
	effect: AreaEffect,
	origin: FxPoint,
	radius: number,
	time: number,
	seed: number,
) {
	if (radius <= 0 || time < 0 || time >= areaBurstDuration(effect)) return;
	const { duration, speed } = AREA_EFFECTS[effect];
	const arrival = duration / speed;
	const front = span(time, 0, arrival);
	const color = { fire: FIRE, frost: ICE, lightning: BOLT, arcane: ARCANE }[
		effect
	];
	const puff = Math.max(0.55, radius * 0.24);

	// Chão aceso atrás da onda, e a borda dela.
	const fade = 1 - span(time, arrival, arrival + 700);
	pen.ground(origin, 0, radius * front * 1.25, color, 0.5 * fade);
	if (front < 1)
		pen.ground(
			origin,
			radius * front * 0.9,
			radius * front,
			color,
			0.7 * (1 - front * 0.5),
		);

	const all = motes(origin, radius, arrival, seed);
	for (const [i, { at, born, size, seed: grain }] of all.entries()) {
		const age = time - born;
		if (age < 0) continue;
		if (effect === "fire") {
			const smoke = span(age, 260, AFTER_MS);
			if (smoke > 0 && i % 3 === 0)
				pen.blob(
					[at[0], smoke * 0.9, at[2]],
					puff * size * (1 + smoke * 0.5),
					SMOKE,
					0.5 * envelope(smoke, 0.25, 0.6),
					"mist",
					smoke,
					grain,
				);
			const t = clamp01(age / mix(420, 720, grain));
			pen.blob(
				[at[0], t * 0.5, at[2]],
				puff * size * mix(0.7, 1.35, t),
				color,
				1 - t * t,
				"fire",
				t,
				grain,
			);
		} else if (effect === "frost") {
			const t = clamp01(age / AFTER_MS);
			pen.blob(
				[at[0], t * 0.3, at[2]],
				puff * size * mix(0.8, 1.3, t),
				[0.82, 0.95, 1],
				0.6 * envelope(t, 0.12, 0.6),
				"mist",
				t,
				grain,
			);
			if (i % 2) continue;
			const tall = 0.75 * size * span(age, 0, 130);
			const lean = signed(seed, i, 4) * 0.28;
			pen.face(
				[
					[at[0] - 0.12 * size, 0, at[2]],
					[at[0] + lean, tall, at[2]],
					[at[0] + 0.12 * size, 0, at[2]],
				],
				color,
				0.85 * (1 - span(age, 520, AFTER_MS)),
				1,
			);
		} else {
			const t = clamp01(age / 620);
			pen.blob(
				[at[0], t * 0.9, at[2]],
				0.16 * size * (1 - t * 0.5),
				color,
				1 - t,
				"spark",
			);
			if (effect === "arcane")
				pen.blob(at, puff * size, color, 0.3 * envelope(t, 0.2, 0.7));
		}
	}

	if (effect === "lightning") {
		// Três descargas em momentos diferentes. Mudam a cada 70 ms, sem estrobo.
		const beat = Math.floor(time / 70);
		const alive = 1 - span(time, duration * 0.7, duration + 180);
		for (let branch = 0; branch < 7 && alive > 0; branch++) {
			const angle = (branch / 7) * TAU + noise(seed, branch, 5);
			const reach = radius * front * mix(0.7, 1, noise(seed, branch, 6));
			const points = Array.from({ length: 8 }, (_, i): FxPoint => {
				const along = (i / 7) * reach;
				const bend = i ? signed(seed + beat, branch * 8 + i, 7) * 0.34 : 0;
				return [
					origin[0] + Math.cos(angle) * along - Math.sin(angle) * bend,
					0.15,
					origin[2] + Math.sin(angle) * along + Math.cos(angle) * bend,
				];
			});
			pen.stroke(points, 0.3, 0.12, color, 0.35 * alive);
			pen.stroke(points, 0.09, 0.03, [0.94, 0.96, 1], alive);
		}
	}

	// Clarão do centro: uma vez só, curto.
	const flash = 1 - span(time, 0, 260);
	if (flash > 0)
		pen.blob(
			origin,
			radius * mix(0.75, 0.4, flash),
			[mix(color[0], 1, 0.5), mix(color[1], 1, 0.5), mix(color[2], 1, 0.4)],
			0.8 * flash,
		);
}
