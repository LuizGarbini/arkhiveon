/** Ataques com direção própria: raios, jatos e estouros. */
import {
	clamp01,
	easeIn,
	easeOut,
	envelope,
	groundDistance,
	heading,
	lerp,
	mix,
	noise,
	offset,
	signed,
	smooth,
	span,
	TAU,
} from "./math";
import { aimOf, arc, dartsOf, floor, polar, struck, taper } from "./scene";
import type { FxColor, FxPen, FxPoint, FxScene, SpellFx } from "./types";

const WHITE: FxColor = [1, 0.98, 0.94];
const EMBER: FxColor = [1, 0.42, 0.1];
const FLAME: FxColor = [1, 0.66, 0.2];
const CHAR: FxColor = [0.09, 0.07, 0.07];
const FROST: FxColor = [0.5, 0.82, 1];
const ICE: FxColor = [0.83, 0.95, 1];
const ELDER: FxColor = [0.66, 0.3, 1];
const ELDER_PALE: FxColor = [0.9, 0.78, 1];
const PITCH: FxColor = [0.07, 0.03, 0.12];
const AIR: FxColor = [0.74, 0.84, 0.95];
const DUST: FxColor = [0.56, 0.5, 0.43];
const STONE: FxColor = [0.4, 0.38, 0.37];
const UNMAKE: FxColor = [0.45, 1, 0.35];
const UNMAKE_PALE: FxColor = [0.88, 1, 0.76];
const ASH: FxColor = [0.5, 0.52, 0.46];
const GLASS: FxColor = [0.62, 0.9, 0.92];
const GLASS_PALE: FxColor = [0.92, 1, 1];

// Raio de gelo ---------------------------------------------------------------
const FROST_HIT = 440;
/** Floco de seis braços com farpas, deitado: lê-se de cima e de lado. */
function flake(
	pen: FxPen,
	at: FxPoint,
	size: number,
	turn: number,
	grow: number,
	alpha: number,
	weight = 0.05,
) {
	if (grow <= 0) return;
	for (let i = 0; i < 6; i++) {
		const a = turn + (i / 6) * TAU;
		pen.stroke(
			[at, polar(at, a, size * grow)],
			weight,
			weight * 0.4,
			ICE,
			alpha,
		);
		for (const [k, length] of [
			[0.42, 0.3],
			[0.7, 0.22],
		]) {
			if (grow < k) continue;
			const root = polar(at, a, size * k);
			const barb = length * size * clamp01((grow - k) * 4);
			pen.stroke(
				[polar(root, a + 0.95, barb), root, polar(root, a - 0.95, barb)],
				weight * 0.6,
				weight * 0.6,
				FROST,
				alpha,
			);
		}
	}
}

function rayOfFrost(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const many = scene.targets.length > 4;
	for (const [n, target] of struck(scene).entries()) {
		const angle = heading(origin, target);
		const distance = Math.max(0.6, groundDistance(origin, target));
		const ground = floor(target);
		if (!n) {
			// Um floco gira na mão e trava antes do disparo.
			const ready = easeOut(span(time, 0, 260));
			flake(
				pen,
				origin,
				0.5,
				(1 - ready) * 2.2,
				ready,
				1 - smooth(span(time, 340, 620)),
			);
		}
		const grow = easeOut(span(time, 280, FROST_HIT));
		if (grow <= 0) continue;
		const flash = 1 - smooth(span(time, FROST_HIT, 900));
		pen.stroke(
			[origin, lerp(origin, target, grow)],
			0.34,
			0.2,
			FROST,
			0.5 * flash,
		);
		// O raio vira uma vara de gelo que depois se parte em pedaços.
		const pieces = many ? 6 : Math.max(6, Math.round(distance * 2.4));
		for (let i = 0; i < pieces; i++) {
			const from = i / pieces;
			if (from >= grow) break;
			const snap = 1180 + noise(seed, i, n) * 260;
			const fall = span(time, snap, snap + 620);
			const alpha = 1 - smooth(fall);
			if (alpha <= 0) continue;
			const tilt = signed(seed, i, 7) * fall * 0.35;
			// Inteira enquanto dura; as emendas só aparecem quando ela se parte.
			const gap = fall > 0 ? 0.008 : -0.004;
			const a = lerp(origin, target, Math.max(0, from + gap));
			const b = lerp(origin, target, Math.min(grow, (i + 1) / pieces - gap));
			const drop = -0.75 * fall * fall;
			const tail = offset(a, 0, Math.max(-a[1], drop - tilt), 0);
			const head = offset(b, 0, Math.max(-b[1], drop + tilt), 0);
			pen.stroke([tail, head], 0.1, 0.1, FROST, 0.95 * alpha, true);
			pen.stroke([tail, head], 0.04, 0.04, ICE, alpha);
			if (many) continue;
			// Penas de geada crescem dos dois lados, viradas para trás.
			const feather =
				easeOut(span(time, FROST_HIT - 60 + i * 22, FROST_HIT + 300 + i * 22)) *
				mix(0.3, 0.62, noise(seed, i, 3));
			if (feather <= 0.01) continue;
			const side = i % 2 ? 1 : -1;
			for (const way of [side, -side * 0.75]) {
				const barb = polar(
					head,
					angle + Math.PI - way * 0.95,
					feather * Math.abs(way),
					0.12 * feather * way,
				);
				pen.stroke([head, barb], 0.06, 0.008, ICE, 0.95 * alpha);
				const twig = lerp(head, barb, 0.5);
				pen.stroke(
					[twig, polar(twig, angle + Math.PI - way * 0.25, feather * 0.3)],
					0.04,
					0.008,
					FROST,
					0.9 * alpha,
				);
			}
		}
		const since = time - FROST_HIT;
		if (since < 0) continue;
		const stay = 1 - smooth(span(time, 1750, 2300));
		// Geada no chão e cacos presos aos pés: o alvo fica mais lento.
		pen.ground(
			ground,
			0,
			0.95,
			FROST,
			0.4 * easeOut(span(since, 0, 300)) * stay,
		);
		flake(
			pen,
			offset(ground, 0, 0.05, 0),
			0.98,
			angle,
			easeOut(span(since, 0, 420)),
			0.95 * stay,
			0.06,
		);
		for (let i = 0; i < 6; i++) {
			const a = angle + ((i + 0.5) / 6) * TAU;
			const up =
				easeOut(span(since, 60 + i * 30, 340 + i * 30)) *
				mix(0.3, 0.58, noise(seed, i, 11));
			if (up <= 0.01) continue;
			const foot = polar(ground, a, 0.42);
			const side = a + Math.PI / 2;
			const tip = polar(foot, a, up * 0.3, up);
			for (const way of [1, -1])
				pen.face(
					[foot, polar(foot, side, 0.1 * way), tip],
					way > 0 ? ICE : FROST,
					0.85 * stay,
					0.9,
				);
		}
		const burst = span(since, 0, 420);
		for (let i = 0; i < (many ? 4 : 9) && burst < 1; i++) {
			const a = noise(seed, i, 13) * TAU;
			pen.stroke(
				[
					polar(target, a, 0.2 + burst * 0.5, burst * 0.2),
					polar(target, a, 0.34 + burst * 0.75, burst * 0.28),
				],
				0.045,
				0.008,
				ICE,
				1 - burst,
			);
		}
	}
}

// Raio místico ---------------------------------------------------------------
const ELDER_START = 280;
const ELDER_FLIGHT = 330;
const ELDER_GAP = 190;
function eldritchBlast(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const targets = struck(scene);
	const leave = ELDER_START + (targets.length - 1) * ELDER_GAP;
	const charge = smooth(span(time, 0, ELDER_START));
	const hand = charge * (1 - smooth(span(time, leave, leave + 160)));
	if (hand > 0.01) {
		// Garras de sombra se fecham em volta de um caroço escuro.
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * TAU + time / 420;
			const claw = [0, 0.33, 0.66, 1].map((k) =>
				polar(
					origin,
					a + k * 1.5,
					mix(0.85, 0.16, k * charge) * (1 - 0.2 * k),
					Math.sin(a * 2 + k * 2) * 0.14,
				),
			);
			pen.stroke(claw, 0.02, 0.17, PITCH, 0.9 * hand, true);
			pen.stroke(claw, 0.012, 0.075, ELDER_PALE, 0.95 * hand);
		}
		pen.blob(origin, 0.55 * charge, ELDER, 0.55 * hand, "soft");
		pen.blob(origin, 0.34 * charge, ELDER_PALE, hand, "void", time / 900);
	}
	for (const [n, target] of targets.entries()) {
		const start = ELDER_START + n * ELDER_GAP;
		const angle = heading(origin, target);
		const distance = Math.max(0.8, groundDistance(origin, target));
		const raw = span(time, start, start + ELDER_FLIGHT);
		const t = mix(raw, easeIn(raw), 0.35);
		const rings = Math.min(7, Math.max(3, Math.round(distance * 1.1)));
		for (let i = 1; i <= rings; i++) {
			// Anéis em pé ficam no ar por onde o golpe furou.
			const k = i / (rings + 1);
			const age = span(
				time,
				start + ELDER_FLIGHT * k,
				start + ELDER_FLIGHT * k + 460,
			);
			if (t < k || age >= 1) continue;
			const middle = lerp(origin, target, k);
			const r = 0.16 + easeOut(age) * 0.36;
			const ring = Array.from({ length: 13 }, (_, p): FxPoint => {
				const a = (p / 12) * TAU;
				const bite = r * (1 + 0.14 * signed(seed, (p % 12) + i * 13, n));
				return offset(
					middle,
					-Math.sin(angle) * Math.cos(a) * bite,
					Math.sin(a) * bite,
					Math.cos(angle) * Math.cos(a) * bite,
				);
			});
			pen.stroke(ring, 0.07, 0.07, i % 2 ? ELDER_PALE : ELDER, 0.9 * (1 - age));
		}
		if (raw > 0 && raw < 1) {
			const head = lerp(origin, target, t);
			// Três cordas quebradas se trançam atrás da cabeça escura.
			for (let k = 0; k < 3; k++) {
				const cord = Array.from({ length: 12 }, (_, p) => {
					const back = Math.max(
						0,
						t - (p / 11) * Math.min(0.6, 1.9 / distance),
					);
					const wide = 0.2 * (1 - p / 11) + 0.05;
					const turn = (k / 3) * TAU + p * 1.15 - time / 55;
					const crack = signed(seed, p + Math.floor(time / 45) * 12, k) * 0.07;
					return offset(
						lerp(origin, target, back),
						-Math.sin(angle) * (Math.cos(turn) * wide + crack),
						Math.sin(turn) * wide + crack,
						Math.cos(angle) * (Math.cos(turn) * wide + crack),
					);
				});
				pen.stroke(cord, 0.2, 0.02, PITCH, 0.9, true);
				pen.stroke(cord, 0.085, 0.01, k ? ELDER : ELDER_PALE, 1);
			}
			pen.blob(head, 0.75, ELDER, 0.7, "soft");
			pen.blob(head, 0.34, ELDER_PALE, 1, "void", time / 700);
		}
		const since = time - start - ELDER_FLIGHT;
		if (since < 0) continue;
		const hit = span(since, 0, 880);
		if (hit >= 1) continue;
		// O impacto empurra: oito garfos se abrem para longe de quem lançou.
		const out = easeOut(span(since, 0, 260));
		const fade = 1 - smooth(span(since, 240, 880));
		for (let i = 0; i < 8; i++) {
			const spread = ((i - 3.5) / 3.5) * 1.5;
			const far = (1.25 - Math.abs(spread) * 0.36) * out;
			const high = signed(seed, i, 21) * 0.45;
			const prong = [0, 0.3, 0.62, 1].map((k) =>
				offset(
					polar(target, angle + spread * (1 - k * 0.42), far * k),
					0,
					high * Math.sin(k * Math.PI) - 0.25 * k,
					0,
				),
			);
			pen.stroke(prong, 0.24 * fade, 0.012, PITCH, 0.9 * fade, true);
			pen.stroke(prong, 0.11 * fade, 0.01, i % 2 ? ELDER : ELDER_PALE, fade);
		}
		pen.blob(
			target,
			0.75,
			ELDER,
			0.65 * (1 - smooth(span(since, 0, 420))),
			"soft",
		);
		for (let i = 0; i < 5; i++) {
			const age = span(since, i * 60, 560 + i * 80);
			if (age <= 0 || age >= 1) continue;
			pen.blob(
				polar(
					target,
					angle + signed(seed, i, 23) * 0.9,
					0.3 + age * 0.9,
					age * 0.35,
				),
				mix(0.22, 0.42, age),
				PITCH,
				0.55 * (1 - age),
				"mist",
				age,
				noise(seed, i, 24),
			);
		}
	}
}

// Raio ardente ---------------------------------------------------------------
const SCORCH_START = 420;
const scorchGap = (count: number) => Math.min(230, 1400 / count);
function scorchingRay(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const rays = dartsOf(scene);
	const gap = scorchGap(rays.length);
	const front = heading(origin, aimOf(scene));
	const detail = rays.length > 6 ? 6 : 14;
	for (const [i, { target, lane }] of rays.entries()) {
		const start = SCORCH_START + i * gap;
		const half = Math.max(1, (rays.length - 1) / 2);
		// As contas de fogo se acendem em leque acima de quem conjura.
		const open = easeOut(span(time, i * 50, 260 + i * 50));
		const side = (lane / half) * Math.min(0.75, 0.28 * rays.length);
		const bead = offset(
			origin,
			-Math.sin(front) * side * open,
			0.2 + 0.5 * open - Math.abs(side) * 0.3,
			Math.cos(front) * side * open,
		);
		const lit = open * (1 - smooth(span(time, start + 360, start + 560)));
		if (lit > 0.01) {
			pen.blob(bead, 0.36, EMBER, 0.6 * lit, "soft");
			pen.blob(
				bead,
				0.2,
				FLAME,
				lit,
				"fire",
				0.1,
				noise(seed, Math.floor(time / 110), i),
			);
		}
		const shot = span(time, start, start + 110);
		if (shot <= 0) continue;
		const tail = easeIn(span(time, start + 380, start + 680));
		const angle = heading(bead, target);
		if (tail < 1) {
			// Fita contínua de fogo que ondula e se solta da mão.
			const at = (k: number) => {
				const wave =
					Math.sin(k * 9 - time / 45 + i * 2) * 0.07 * Math.sin(Math.PI * k);
				return offset(
					lerp(bead, target, k),
					-Math.sin(angle) * wave,
					wave * 0.6,
					Math.cos(angle) * wave,
				);
			};
			const line = Array.from({ length: 14 }, (_, p) =>
				at(mix(tail, easeOut(shot), p / 13)),
			);
			for (let p = 0; p < detail; p++) {
				const k = mix(tail, easeOut(shot), (p + 0.5) / detail);
				pen.blob(
					offset(at(k), 0, 0.08 + noise(seed, p, i) * 0.08, 0),
					mix(0.2, 0.36, k),
					p % 2 ? EMBER : FLAME,
					0.8,
					"fire",
					mix(0.55, 0.3, k),
					noise(seed, p + Math.floor(time / 70) * 9, i + 4),
				);
			}
			// O jato vem por cima das labaredas: a planta segue a ordem da mesa 3D.
			pen.stroke(line, 0.14, 0.42, EMBER, 0.55);
			pen.stroke(line, 0.08, 0.24, FLAME, 0.9);
			pen.stroke(line, 0.03, 0.1, WHITE, 1);
		}
		const since = time - start - 110;
		if (since < 0) continue;
		// Respingo para a frente e uma labareda que fica lambendo o alvo.
		const splash = span(since, 0, 460);
		if (splash < 1)
			for (let p = 0; p < detail; p++) {
				const a = angle + signed(seed, p, i + 30) * 0.85;
				const far = easeOut(splash) * mix(0.5, 1.15, noise(seed, p, i + 31));
				const high = Math.sin(Math.PI * Math.min(1, splash * 1.1)) * 0.35;
				pen.stroke(
					[
						polar(target, a, far * 0.6, high * 0.7),
						polar(target, a, far, high - splash * 0.4),
					],
					0.11 * (1 - splash),
					0.015,
					p % 2 ? FLAME : EMBER,
					1 - splash * splash,
				);
			}
		for (let p = 0; p < 5; p++) {
			const age = span(since, p * 120, 620 + p * 130);
			if (age <= 0 || age >= 1) continue;
			const size = mix(0.42, 0.62, noise(seed, p, i + 42)) * mix(1, 0.6, age);
			pen.blob(
				offset(
					floor(target),
					signed(seed, p, i + 40) * 0.26,
					0.2 + size * 0.85,
					signed(seed, p, i + 43) * 0.2,
				),
				size,
				age < 0.5 ? FLAME : EMBER,
				0.95 * envelope(age, 0.12, 0.5),
				"flame",
				age,
				noise(seed, p, i + 41),
			);
		}
	}
}
const scorchEnd = (scene: FxScene) => {
	const { length } = dartsOf(scene);
	return SCORCH_START + (length - 1) * scorchGap(length) + 1450;
};
/** Instante em que o maior número de jatos está no ar ao mesmo tempo. */
const scorchStill = (scene: FxScene) => {
	const { length } = dartsOf(scene);
	return SCORCH_START + Math.min(2, length - 1) * scorchGap(length) + 130;
};

// Mãos flamejantes -----------------------------------------------------------
const FINGERS = 10;
function burningHands(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const front = heading(origin, aimOf(scene));
	const ground = floor(origin);
	const reach = 3.1;
	const side = (way: number, far: number): FxPoint =>
		offset(
			polar(origin, front, 0.28),
			-Math.sin(front) * far * way,
			-0.12,
			Math.cos(front) * far * way,
		);
	// As duas mãos se juntam: duas brasas viram uma abertura só.
	const join = smooth(span(time, 0, 260));
	const palm = 1 - smooth(span(time, 1050, 1250));
	for (const way of [-1, 1])
		pen.blob(
			side(way, mix(0.55, 0.09, join)),
			mix(0.12, 0.3, join),
			FLAME,
			0.95 * smooth(span(time, 0, 120)) * palm,
			"fire",
			0.12,
			noise(seed, Math.floor(time / 90), way + 2),
		);
	// Dez dedos de fogo se abrem em leque e enrolam a ponta para cima.
	const lane = (i: number, k: number): FxPoint => {
		const spread = ((i - (FINGERS - 1) / 2) / ((FINGERS - 1) / 2)) * 0.62;
		const length = reach * (1 - 0.14 * (i % 2)) * (1 - 0.1 * spread * spread);
		const a = front + spread * (0.55 + 0.45 * k);
		const curl = k > 0.72 ? ((k - 0.72) / 0.28) ** 2 * 0.75 : 0;
		return polar(
			ground,
			a,
			0.3 + (length - 0.3) * (k - curl * 0.1),
			mix(origin[1] - 0.15, 0.24, Math.min(1, k * 1.5)) + curl,
		);
	};
	const char =
		smooth(span(time, 620, 1000)) * (1 - smooth(span(time, 1900, 2500)));
	for (let i = 0; i < FINGERS; i++) {
		// Dez riscos de fuligem contam quantos dedos passaram.
		if (char > 0.01)
			taper(
				pen,
				[0.16, 0.35, 0.55, 0.75, 1].map((k): FxPoint => {
					const at = lane(i, k);
					return [at[0], 0.03, at[2]];
				}),
				0.22,
				CHAR,
				0.8 * char,
				true,
				0.7,
			);
		const lag = Math.abs(i - 4.5) * 14;
		for (let p = 0; p < 9; p++) {
			// Cada labareda viaja pelo dedo; o jato se mantém enquanto há outra atrás.
			const start = 250 + lag + p * 88 + noise(seed, i * 9 + p) * 40;
			const t = span(time, start, start + 560);
			if (t <= 0 || t >= 1) continue;
			pen.blob(
				offset(lane(i, easeOut(t)), 0, t * t * 0.3, 0),
				mix(0.14, 0.5, t),
				t < 0.4 ? FLAME : EMBER,
				0.9 * envelope(t, 0.08, 0.3),
				"fire",
				t * 0.8,
				noise(seed, i * 9 + p, 3),
			);
		}
		const out = easeOut(span(time, 250 + lag, 560 + lag));
		const cut = easeIn(span(time, 980, 1400));
		if (out > 0 && cut < out) {
			const jet = Array.from({ length: 9 }, (_, p) =>
				lane(i, mix(cut, out, p / 8)),
			);
			taper(pen, jet, 0.3, EMBER, 0.42, false, 0.6);
			taper(pen, jet, 0.1, FLAME, 0.75, false, 0.5);
		}
	}
	// Nas pontas o fogo fica em pé: línguas que sobem na borda do leque.
	for (let i = 0; i < FINGERS; i++) {
		const t = span(
			time,
			470 + noise(seed, i, 6) * 260,
			1330 + noise(seed, i, 7) * 260,
		);
		if (t <= 0 || t >= 1) continue;
		const foot = lane(i, 0.86);
		const size = mix(0.5, 0.8, noise(seed, i, 5)) * mix(0.3, 1, easeOut(t));
		pen.blob(
			[foot[0], 0.08 + size * 0.9, foot[2]],
			size,
			i % 2 ? FLAME : EMBER,
			0.95 * envelope(t, 0.06, 0.4),
			"flame",
			t,
			noise(seed, i, 4),
		);
	}
	for (let i = 0; i < 18; i++) {
		const t = span(time, 420 + i * 45, 1250 + i * 60);
		if (t <= 0 || t >= 1) continue;
		const at = lane(i % FINGERS, mix(0.55, 1, noise(seed, i, 8)));
		pen.blob(
			offset(at, signed(seed, i, 9) * 0.25, t * 1.1, 0),
			0.06,
			FLAME,
			0.9 * (1 - t),
			"spark",
		);
	}
	for (let i = 0; i < 8; i++) {
		const t = span(time, 950 + i * 50, 2100 + i * 45);
		if (t <= 0 || t >= 1) continue;
		const at = lane((i * 7) % FINGERS, mix(0.6, 1, noise(seed, i, 18)));
		pen.blob(
			offset(at, 0, t * 0.9, 0),
			mix(0.3, 0.7, t),
			CHAR,
			0.4 * envelope(t, 0.25, 0.6),
			"mist",
			t,
			noise(seed, i, 19),
		);
	}
}

// Onda trovejante ------------------------------------------------------------
const CLAP = 300;
function thunderwave(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const ground = floor(origin);
	const front = heading(origin, aimOf(scene));
	const half = 1.15;
	if (time < CLAP) {
		// O ar é puxado para dentro antes do golpe.
		const t = span(time, 0, CLAP);
		for (let i = 0; i < 3; i++) {
			const r = mix(1.7, 0.3, easeIn(clamp01(t * 1.25 - i * 0.12)));
			pen.stroke(
				arc(ground, r, 0.25 + i * 0.3, 14, front - half, front + half),
				0.035,
				0.035,
				AIR,
				0.8 * t,
			);
		}
		for (let i = 0; i < 14; i++) {
			const a = front + signed(seed, i) * 1.5;
			const r = mix(1.9, 0.35, easeIn(t)) * mix(0.75, 1, noise(seed, i, 1));
			pen.stroke(
				[polar(ground, a, r + 0.35, 0.08), polar(ground, a, r, 0.12)],
				0.01,
				0.05,
				DUST,
				0.8 * t,
				true,
			);
		}
		return;
	}
	const since = time - CLAP;
	for (let wave = 0; wave < 3; wave++) {
		const t = span(since, wave * 130, 760 + wave * 130);
		if (t <= 0 || t >= 1) continue;
		// Cada frente é uma parede de ar em pé, curva e nervurada.
		const r = 0.45 + easeOut(t) * (2.75 - wave * 0.35);
		const tall =
			(1.35 - wave * 0.25) * mix(0.6, 1, easeOut(t)) * (1 - t * 0.35);
		const fade = 1 - smooth(span(t, 0.3, 1));
		for (const [k, width] of [
			[0.06, 0.26],
			[0.36, 0.06],
			[0.68, 0.06],
			[1, 0.15],
		])
			taper(
				pen,
				arc(
					ground,
					r + Math.sin(k * Math.PI) * 0.26,
					tall * k,
					18,
					front - half * (1 - k * 0.12),
					front + half * (1 - k * 0.12),
				),
				width,
				k === 1 ? WHITE : AIR,
				0.85 * fade,
			);
		const ribs = 9 - wave * 2;
		for (let i = 0; i <= ribs; i++) {
			const a = front + (i / ribs - 0.5) * 2 * half;
			pen.stroke(
				[0.06, 0.36, 0.68, 1].map((k) =>
					polar(
						ground,
						front + (a - front) * (1 - k * 0.12),
						r + Math.sin(k * Math.PI) * 0.26,
						tall * k,
					),
				),
				0.08,
				0.02,
				AIR,
				0.5 * fade * Math.cos((i / ribs - 0.5) * Math.PI),
			);
		}
	}
	// O chão racha e as lascas saem voando com o empurrão.
	const crack = easeOut(span(since, 0, 220));
	const heal = 1 - smooth(span(since, 1050, 1650));
	for (let i = 0; i < 9; i++) {
		const a = front + ((i - 4) / 4) * half * 0.95 + signed(seed, i, 3) * 0.08;
		const far = mix(1.5, 2.6, noise(seed, i, 4)) * crack;
		pen.stroke(
			[0.6, 0.95, 1.4, 1.95, 2.6]
				.filter((r, p) => p < 2 || r <= far)
				.map((r, p) =>
					polar(
						ground,
						a + signed(seed, i * 5 + p, 5) * 0.13,
						Math.min(r, far),
						0.03,
					),
				),
			0.075,
			0.012,
			CHAR,
			0.9 * heal,
			true,
		);
	}
	for (let i = 0; i < 20; i++) {
		const t = span(since, 30 + i * 8, 620 + i * 22);
		if (t <= 0 || t >= 1) continue;
		const a = front + signed(seed, i, 12) * half;
		const r = mix(0.6, 3.1, easeOut(t) * mix(0.6, 1, noise(seed, i, 13)));
		const at = polar(
			ground,
			a,
			r,
			Math.max(0.04, mix(0.9, 2, noise(seed, i, 14)) * t - 2 * t * t),
		);
		const turn = t * 9 + i;
		const size = mix(0.07, 0.17, noise(seed, i, 15));
		pen.face(
			[0, 1, 2].map((p) => {
				const b = turn + (p / 3) * TAU;
				return offset(
					at,
					Math.cos(b) * size,
					Math.sin(b) * size,
					Math.sin(b + 1) * size,
				);
			}),
			STONE,
			1 - t * t,
			0.4,
		);
	}
	for (let i = 0; i < 16; i++) {
		const t = span(
			since,
			20 + noise(seed, i, 6) * 160,
			900 + noise(seed, i, 7) * 500,
		);
		if (t <= 0 || t >= 1) continue;
		const a = front + (i / 15 - 0.5) * 2 * half;
		pen.blob(
			polar(ground, a, 0.6 + easeOut(t) * 2.1, 0.12 + t * 0.35),
			mix(0.3, 0.75, easeOut(t)),
			DUST,
			0.6 * envelope(t, 0.12, 0.6),
			"mist",
			t,
			noise(seed, i, 8),
		);
	}
}

// Desintegrar ----------------------------------------------------------------
const UNRAVEL = 620;
function disintegrate(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const target = aimOf(scene);
	const ground = floor(target);
	const angle = heading(origin, target);
	const distance = Math.max(0.6, groundDistance(origin, target));
	const tip = lerp(origin, target, Math.min(0.2, 0.35 / distance));
	// Mira: a luz se afina até virar um ponto na ponta do dedo.
	const aim = span(time, 0, 360);
	if (aim < 1)
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * TAU;
			const r = mix(0.75, 0.06, easeIn(aim));
			const spoke = (k: number): FxPoint =>
				offset(
					tip,
					-Math.sin(angle) * Math.cos(a) * r * k,
					Math.sin(a) * r * k,
					Math.cos(angle) * Math.cos(a) * r * k,
				);
			pen.stroke([spoke(1), spoke(0.55)], 0.008, 0.035, UNMAKE, aim);
		}
	// O raio é fino, reto e sustentado: não viaja nem treme.
	const beam = span(time, 360, 400) * (1 - smooth(span(time, 1080, 1260)));
	pen.blob(
		tip,
		0.2,
		UNMAKE,
		0.9 * Math.max(aim * 0.8 * (1 - span(time, 360, 420)), beam),
		"spark",
	);
	if (beam > 0) {
		pen.stroke([tip, target], 0.24, 0.24, UNMAKE, 0.3 * beam);
		pen.stroke([tip, target], 0.065, 0.065, UNMAKE, beam);
		pen.stroke([tip, target], 0.028, 0.028, UNMAKE_PALE, beam);
	}
	const mark = easeOut(span(time, 400, UNRAVEL));
	const gone = smooth(span(time, 2350, 2900));
	// O contorno do corpo vira uma grade de lascas que se solta de cima para baixo.
	const rows = 7;
	const cells = 9;
	for (let row = 0; row < rows; row++)
		for (let i = 0; i < cells; i++) {
			const id = row * cells + i;
			const high = ((row + 0.5) / rows) * 1.25;
			const a = ((i + (row % 2) / 2) / cells) * TAU;
			const loose =
				UNRAVEL + (1 - high / 1.25) * 620 + noise(seed, id, 2) * 170;
			const t = span(time, loose, loose + 900);
			if (t >= 1) continue;
			const r = 0.36 - Math.max(0, high - 0.95) * 0.5;
			const drift = easeIn(t);
			const size = 0.115 * mark * (1 - t * 0.6);
			const at = offset(
				polar(
					ground,
					a,
					r + drift * 0.25,
					high + t * 0.28 + drift * noise(seed, id, 3) * 0.5,
				),
				Math.cos(angle) * drift * mix(0.7, 2, noise(seed, id, 4)),
				0,
				Math.sin(angle) * drift * mix(0.7, 2, noise(seed, id, 4)) +
					Math.sin(t * 7 + id) * 0.07 * t,
			);
			const turn = a + t * 5 * signed(seed, id, 5);
			const wide: FxPoint = [-Math.sin(turn) * size, 0, Math.cos(turn) * size];
			const lean = t * 1.2 * size;
			pen.face(
				[
					[at[0] - wide[0] - lean, at[1] - size, at[2] - wide[2]],
					[at[0] + wide[0] - lean, at[1] - size, at[2] + wide[2]],
					[at[0] + wide[0] + lean, at[1] + size, at[2] + wide[2]],
					[at[0] - wide[0] + lean, at[1] + size, at[2] - wide[2]],
				],
				t > 0.45 ? ASH : t > 0 ? UNMAKE_PALE : UNMAKE,
				mix(0.62, 0.95, t) * mark * (1 - smooth(span(t, 0.55, 1))),
				0.8 * (1 - t),
			);
		}
	// Sobra um montinho de pó fino aos pés.
	const pile = easeOut(span(time, 900, 1900));
	pen.ground(ground, 0, 0.75 * pile, CHAR, 0.6 * pile * (1 - gone), {
		shade: true,
	});
	for (let i = 0; i < 12 && pile > 0; i++) {
		const a = noise(seed, i, 30) * TAU;
		const r = 0.36 * Math.sqrt(noise(seed, i, 31));
		pen.blob(
			polar(ground, a, r, (0.36 - r) * 0.5 * pile),
			0.17,
			ASH,
			0.75 * pile * (1 - gone),
			"mist",
			0.2,
			noise(seed, i, 32),
		);
	}
}

// Despedaçar -----------------------------------------------------------------
const CRACK = 420;
function shatter(pen: FxPen, scene: FxScene, time: number) {
	const { seed } = scene;
	const at = offset(aimOf(scene), 0, 0.15, 0);
	const ground = floor(at);
	if (time < CRACK) {
		// O som aperta: três círculos se fecham cada vez mais depressa.
		for (let i = 0; i < 3; i++) {
			const t = span(time, i * 90, CRACK - 20);
			if (t <= 0) continue;
			pen.stroke(
				arc(at, mix(1.5 - i * 0.2, 0.12, easeIn(t)), 0, 24),
				0.03 + t * 0.04,
				0.03 + t * 0.04,
				i % 2 ? GLASS_PALE : GLASS,
				0.85 * smooth(clamp01(t * 3)),
			);
		}
		return;
	}
	const since = time - CRACK;
	// O ar trinca como vidro: linhas quebradas saem do ponto em todas as direções.
	const grow = easeOut(span(since, 0, 130));
	const lines = 1 - smooth(span(since, 200, 620));
	for (let i = 0; i < 13 && lines > 0; i++) {
		const a = (i / 13) * TAU + signed(seed, i) * 0.12;
		const lift = signed(seed, i, 1) * 0.7;
		const far = mix(1.1, 1.75, noise(seed, i, 2)) * grow;
		const path = [0, 0.3, 0.55, 0.8, 1].map((k, p) =>
			polar(
				at,
				a + (p && p < 4 ? signed(seed, i * 5 + p, 3) * 0.26 : 0),
				far * k * Math.cos(lift),
				Math.max(-at[1] + 0.04, far * k * Math.sin(lift)),
			),
		);
		pen.stroke(path, 0.1, 0.015, GLASS_PALE, lines);
	}
	// As placas aparecem encaixadas numa casca e só depois se separam.
	for (let i = 0; i < 28; i++) {
		const high = 1 - ((i + 0.5) / 28) * 1.45;
		const a = i * 2.39996;
		const flat = Math.sqrt(Math.max(0.05, 1 - high * high));
		const t = span(
			since,
			90 + noise(seed, i, 5) * 90,
			900 + noise(seed, i, 6) * 420,
		);
		const shown = span(since, 30, 110);
		if (shown <= 0 || t >= 1) continue;
		const r = 0.72 + easeOut(t) * mix(0.9, 1.7, noise(seed, i, 7));
		const middle = offset(
			at,
			Math.cos(a) * flat * r,
			Math.max(-at[1] + 0.05, high * r - t * t * 1.5),
			Math.sin(a) * flat * r,
		);
		const size = mix(0.24, 0.44, noise(seed, i, 8)) * (1 - t * 0.4);
		const spin = a + t * mix(3, 9, noise(seed, i, 9));
		// Base do plano da lasca, que gira enquanto cai.
		const u: FxPoint = [-Math.sin(spin), 0, Math.cos(spin)];
		const v: FxPoint = [
			-Math.cos(spin) * high,
			Math.max(0.35, flat),
			-Math.sin(spin) * high,
		];
		const corners = i % 3 ? 3 : 4;
		pen.face(
			Array.from({ length: corners }, (_, p) => {
				const b = (p / corners) * TAU + noise(seed, i * 4 + p, 10) * 0.9;
				const long = size * mix(0.6, 1.25, noise(seed, i * 4 + p, 11));
				return offset(
					middle,
					(u[0] * Math.cos(b) + v[0] * Math.sin(b)) * long,
					v[1] * Math.sin(b) * long,
					(u[2] * Math.cos(b) + v[2] * Math.sin(b)) * long,
				);
			}),
			i % 2 ? GLASS : GLASS_PALE,
			0.62 * shown * (1 - smooth(span(t, 0.5, 1))),
			1,
		);
	}
	// Contorno em dentes no chão, não um círculo: o estrago é irregular.
	const jag = easeOut(span(since, 20, 300));
	const rest = 1 - smooth(span(since, 350, 1250));
	const teeth = Array.from({ length: 29 }, (_, i) =>
		polar(
			ground,
			((i % 28) / 28) * TAU,
			(i % 2 ? 1.05 : 1.5 + noise(seed, i % 28, 14) * 0.35) * jag,
			0.04,
		),
	);
	pen.stroke(teeth, 0.03, 0.03, GLASS, 0.6 * rest);
	pen.blob(at, 0.8, GLASS, 0.55 * (1 - smooth(span(since, 0, 380))), "soft");
}

const at = (ms: number) => () => ms;
const elderEnd = (scene: FxScene) =>
	ELDER_START + (struck(scene).length - 1) * ELDER_GAP + ELDER_FLIGHT + 900;

export const ATTACK_FX = {
	"ray-of-frost": {
		label: "Raio de gelo",
		family: "beam",
		form: "vara de gelo com penas de geada",
		trajectory: "linha reta que congela no ar",
		impact: "floco de seis braços e cacos nos pés",
		persistence: "a vara se parte e cai em pedaços",
		duration: at(2300),
		still: at(960),
		draw: rayOfFrost,
	},
	"eldritch-blast": {
		label: "Raio místico",
		family: "beam",
		form: "caroço escuro com cordas trançadas",
		trajectory: "reta que fura o ar e deixa anéis em pé",
		impact: "garfos que empurram para longe",
		persistence: "fiapos de sombra",
		duration: elderEnd,
		still: at(ELDER_START + ELDER_FLIGHT * 1.45),
		draw: eldritchBlast,
	},
	"scorching-ray": {
		label: "Raio ardente",
		family: "volley",
		form: "contas em leque que viram fitas de fogo",
		trajectory: "um jato contínuo de cada vez",
		impact: "respingo para a frente",
		persistence: "labareda que lambe o alvo",
		duration: scorchEnd,
		still: scorchStill,
		draw: scorchingRay,
	},
	"burning-hands": {
		label: "Mãos flamejantes",
		family: "cone",
		form: "dez dedos de fogo",
		trajectory: "leque baixo que sai das mãos juntas",
		impact: "pontas que se enrolam para cima",
		persistence: "dez riscos de fuligem",
		duration: at(2550),
		still: at(860),
		draw: burningHands,
	},
	thunderwave: {
		label: "Onda trovejante",
		family: "burst",
		form: "paredes de ar curvas e nervuradas",
		trajectory: "puxa o ar e empurra em três frentes",
		impact: "chão rachado e lascas lançadas",
		persistence: "poeira e rachaduras que se fecham",
		duration: at(1980),
		still: at(CLAP + 400),
		draw: thunderwave,
	},
	disintegrate: {
		label: "Desintegrar",
		family: "beam",
		form: "agulha de luz e grade de lascas",
		trajectory: "linha fina, reta e sustentada",
		impact: "o contorno se desfaz de cima para baixo",
		persistence: "montinho de pó",
		duration: at(2900),
		still: at(1060),
		draw: disintegrate,
	},
	shatter: {
		label: "Despedaçar",
		family: "burst",
		form: "casca de placas de vidro",
		trajectory: "círculos que se fecham num ponto",
		impact: "o ar trinca e as placas se separam",
		persistence: "contorno em dentes no chão",
		duration: at(1800),
		still: at(CRACK + 230),
		draw: shatter,
	},
} satisfies Record<string, SpellFx>;
