/** O que se põe em alguém: bênção, palavra, sumiço e amarra. */
import {
	center,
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
import { aided, arc, floor, polar, struck, taper } from "./scene";
import type { FxColor, FxPen, FxPoint, FxScene, SpellFx } from "./types";

const GOLD: FxColor = [1, 0.82, 0.4];
const GOLD_PALE: FxColor = [1, 0.96, 0.8];
const LEAF: FxColor = [0.5, 0.95, 0.58];
const LEAF_PALE: FxColor = [0.9, 1, 0.84];
const VEIL: FxColor = [0.62, 0.8, 0.92];
const VEIL_PALE: FxColor = [0.92, 0.98, 1];
const IRON: FxColor = [0.5, 0.49, 0.6];
const IRON_PALE: FxColor = [0.8, 0.79, 0.9];
const BIND: FxColor = [0.72, 0.6, 1];

// Bênção ---------------------------------------------------------------------
function bless(pen: FxPen, scene: FxScene, time: number) {
	const { seed } = scene;
	const blessed = aided(scene);
	const middle = center(blessed);
	const sky: FxPoint = [middle[0], 2.7, middle[2]];
	// Um sol pequeno se abre no alto do grupo. A luz desce, nunca sobe.
	const dawn = easeOut(span(time, 0, 420));
	const dusk = 1 - smooth(span(time, 900, 1400));
	const sun = dawn * dusk;
	if (sun > 0.01) {
		pen.blob(sky, 0.6 * dawn, GOLD, 0.7 * sun, "soft");
		pen.stroke(arc(sky, 0.26 * dawn, 0, 18), 0.06, 0.06, GOLD_PALE, sun);
		for (let i = 0; i < 12; i++) {
			const a = (i / 12) * TAU + time / 5000;
			const far = (i % 2 ? 0.58 : 0.86) * dawn;
			pen.stroke(
				[polar(sky, a, 0.34 * dawn), polar(sky, a, far)],
				0.075,
				0.008,
				i % 2 ? GOLD : GOLD_PALE,
				0.95 * sun,
			);
		}
	}
	for (const [n, at] of blessed.entries()) {
		const ground = floor(at);
		const crown = offset(ground, 0, 1.28, 0);
		const start = 320 + n * 70;
		const fall = span(time, start, start + 480);
		if (fall > 0 && fall < 1) {
			const path = (k: number) => {
				const side = Math.sin(Math.PI * k) * 0.3 * (n % 2 ? 1 : -1);
				return offset(lerp(sky, crown, easeIn(k)), side, 0, side * 0.4);
			};
			pen.stroke(
				Array.from({ length: 9 }, (_, p) =>
					path(clamp01(fall - (8 - p) * 0.045)),
				),
				0.01,
				0.13,
				GOLD_PALE,
				0.95,
			);
			pen.blob(path(fall), 0.2, GOLD, 0.9, "spark");
		}
		const land = time - start - 480;
		if (land < 0) continue;
		const t = span(land, 0, 1900);
		if (t >= 1) continue;
		const live = envelope(t, 0.08, 0.3);
		// A auréola pousa com um pequeno balanço e fica sobre a cabeça.
		const settle = easeOut(span(land, 0, 420));
		const halo = offset(
			crown,
			0,
			0.16 * (1 - settle) + Math.sin(land / 420) * 0.02,
			0,
		);
		const r = mix(0.62, 0.4, settle);
		pen.stroke(arc(halo, r, 0, 24), 0.1, 0.1, GOLD, 0.55 * live);
		pen.stroke(arc(halo, r, 0, 24), 0.045, 0.045, GOLD_PALE, live);
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * TAU + land / 2600;
			const long = (i % 2 ? 0.14 : 0.26) * settle;
			pen.stroke(
				[
					polar(halo, a, r + 0.07, 0.02),
					polar(halo, a, r + 0.07 + long, 0.02 + long * 0.75),
				],
				0.065,
				0.008,
				GOLD_PALE,
				live,
			);
		}
		pen.blob(offset(ground, 0, 0.75, 0), 0.62, GOLD, 0.3 * live, "soft");
		for (let i = 0; i < 4; i++) {
			// Penas de luz descem balançando até os pés.
			const age = span(land, i * 130, 1150 + i * 150);
			if (age <= 0 || age >= 1) continue;
			const a = (i / 5) * TAU + noise(seed, i, n) * 0.8;
			const swing = Math.sin(age * 9 + i) * 0.16;
			const feather = polar(ground, a, 0.5 + swing, mix(1.3, 0.08, age));
			const lean = a + Math.PI / 2 + swing * 5;
			taper(
				pen,
				[-1, -0.5, 0, 0.5, 1].map((k) =>
					polar(feather, lean, k * 0.24, k * k * 0.12),
				),
				0.085,
				GOLD_PALE,
				0.9 * envelope(age, 0.15, 0.3),
			);
		}
	}
}

// Palavra curativa -----------------------------------------------------------
/** Sinais inventados para a fita. Cada traço vai de (x, y) a (x, y). */
const SIGNS: readonly (readonly [number, number, number, number][])[] = [
	[
		[0, -1, 0, 1],
		[0, 1, 0.7, 0.4],
	],
	[
		[-0.6, -0.7, 0, 0.9],
		[0, 0.9, 0.6, -0.7],
	],
	[
		[0, -1, 0, 0.6],
		[-0.6, 0, 0.6, 0.3],
	],
	[
		[-0.5, 0.8, 0.5, 0],
		[0.5, 0, -0.5, -0.8],
	],
	[
		[-0.4, -0.8, -0.4, 0.8],
		[0.4, -0.8, 0.4, 0.8],
	],
];
const SPEAK = 180;
const wordFlight = (scene: FxScene, at: FxPoint) =>
	420 + Math.min(380, groundDistance(scene.origin, at) * 50);
/** Pétala larga perto da ponta: distância do miolo e meia abertura. */
const PETAL: readonly (readonly [k: number, half: number])[] = [
	[0.12, 0.12],
	[0.45, 0.4],
	[0.75, 0.52],
	[0.95, 0.4],
	[1.02, 0.2],
	[0.94, 0],
];
function healingWord(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const healed = aided(scene);
	const facing = scene.targets.length ? heading(origin, healed[0]) : 0;
	// A voz sai em ondas curtas na direção de quem precisa.
	for (let i = 0; i < 3; i++) {
		const t = span(time, i * 110, 420 + i * 110);
		if (t <= 0 || t >= 1) continue;
		pen.stroke(
			arc(
				origin,
				0.25 + easeOut(t) * 0.75,
				0.1,
				10,
				facing - 0.65,
				facing + 0.65,
			),
			0.07,
			0.07,
			LEAF_PALE,
			0.95 * (1 - t),
		);
	}
	const letters = healed.length > 4 ? 4 : 6;
	for (const [n, at] of healed.entries()) {
		const ground = floor(at);
		const flight = wordFlight(scene, at);
		const start = SPEAK + n * 60;
		const t = span(time, start, start + flight);
		const angle = heading(origin, at);
		const distance = groundDistance(origin, at);
		// A frase viaja como uma fita ondulada, letra por letra.
		const path = (k: number): FxPoint => {
			const free = Math.sin(Math.PI * clamp01(k));
			return offset(
				lerp(origin, offset(ground, 0, 0.85, 0), clamp01(k)),
				-Math.sin(angle) * Math.sin(k * 9 + n) * 0.34 * free,
				0.42 * free,
				Math.cos(angle) * Math.sin(k * 9 + n) * 0.34 * free,
			);
		};
		const long = Math.min(0.8, 2.5 / Math.max(1, distance));
		const head = smooth(t) * (1 + long);
		if (t > 0 && t < 1 && distance > 0.3) {
			// Um só fio passa por baixo da frase: dois lado a lado viravam trilho.
			taper(
				pen,
				Array.from({ length: 19 }, (_, p) =>
					offset(path(clamp01(head - long * (1 - p / 18))), 0, -0.12, 0),
				),
				0.16,
				LEAF,
				0.6 * envelope(t, 0.1, 0.1),
				false,
				0.7,
			);
			for (let i = 0; i < letters; i++) {
				const k = head - (long * (i + 0.6)) / letters;
				if (k <= 0.02 || k >= 0.98) continue;
				const base = path(k);
				const sign =
					SIGNS[Math.floor(noise(seed, i, n) * SIGNS.length) % SIGNS.length];
				for (const [x1, y1, x2, y2] of sign) {
					const place = (x: number, y: number): FxPoint =>
						offset(
							base,
							Math.cos(angle) * x * 0.15 - Math.sin(angle) * y * 0.19,
							-y * 0.07,
							Math.sin(angle) * x * 0.15 + Math.cos(angle) * y * 0.19,
						);
					pen.stroke([place(x1, y1), place(x2, y2)], 0.07, 0.035, LEAF_PALE, 1);
				}
			}
		}
		const since = time - start - flight * 0.82;
		if (since < 0) continue;
		// Chega, dá uma volta no corpo e abre em flor.
		const wrap = span(since, 0, 520);
		if (wrap < 1) {
			const turn = (k: number): FxPoint =>
				polar(
					ground,
					angle + Math.PI + k * TAU * 1.15,
					0.56 - k * 0.1,
					0.9 - k * 0.55,
				);
			const lead = easeOut(wrap) * 1.3;
			pen.stroke(
				Array.from({ length: 16 }, (_, p) =>
					turn(clamp01(lead - 0.5 + (p / 15) * 0.5)),
				),
				0.015,
				0.13,
				LEAF,
				0.95 * envelope(wrap, 0.1, 0.25),
			);
		}
		const bloom = span(since, 300, 1350);
		if (bloom <= 0 || bloom >= 1) continue;
		const open = easeOut(clamp01(bloom * 2.4));
		const live = envelope(bloom, 0.12, 0.45);
		const heart = offset(ground, 0, 0.5 + bloom * 0.18, 0);
		for (let i = 0; i < 5; i++) {
			const a = angle + (i / 5) * TAU;
			const long2 = 0.74 * open;
			const petal = (way: number) =>
				PETAL.map(([k, half]) =>
					polar(
						heart,
						a + way * half,
						long2 * k,
						Math.sin(k * 2.4) * 0.28 * open,
					),
				);
			const left = petal(1);
			const right = petal(-1);
			pen.face([...left, ...right.slice(0, -1).reverse()], LEAF, 0.4 * live, 0);
			pen.stroke(left, 0.05, 0.05, LEAF_PALE, 0.95 * live);
			pen.stroke(right, 0.05, 0.05, LEAF_PALE, 0.95 * live);
		}
		pen.blob(heart, 0.4, LEAF_PALE, 0.8 * live, "soft");
		for (let i = 0; i < 6; i++) {
			const age = span(since, 480 + i * 70, 1150 + i * 70);
			if (age <= 0 || age >= 1) continue;
			const a = noise(seed, i, n + 20) * TAU;
			pen.blob(
				polar(ground, a, 0.35 + age * 0.35, 0.6 + age * 0.75),
				0.07,
				LEAF_PALE,
				0.9 * envelope(age, 0.15, 0.5),
				"spark",
			);
		}
	}
}
const wordEnd = (scene: FxScene) => {
	const healed = aided(scene);
	return (
		SPEAK +
		(healed.length - 1) * 60 +
		Math.max(...healed.map((at) => wordFlight(scene, at))) +
		1250
	);
};

// Invisibilidade -------------------------------------------------------------
/** Perfil de um corpo: raio por altura. Serve a qualquer miniatura. */
const BODY: readonly (readonly [high: number, radius: number])[] = [
	[0.04, 0.42],
	[0.16, 0.36],
	[0.4, 0.27],
	[0.65, 0.31],
	[0.88, 0.33],
	[1.02, 0.17],
	[1.16, 0.2],
	[1.32, 0.14],
	[1.4, 0.02],
];
const bodyRadius = (high: number) => {
	for (let i = 1; i < BODY.length; i++)
		if (high <= BODY[i][0])
			return mix(
				BODY[i - 1][1],
				BODY[i][1],
				clamp01((high - BODY[i - 1][0]) / (BODY[i][0] - BODY[i - 1][0])),
			);
	return 0;
};
function invisibility(pen: FxPen, scene: FxScene, time: number) {
	const { seed } = scene;
	const hidden = aided(scene);
	const few = hidden.length > 4;
	for (const [n, at] of hidden.entries()) {
		const ground = floor(at);
		const clock = time - n * 60;
		// O contorno é riscado dos pés à cabeça; depois um corte desce apagando.
		const drawn = smooth(span(clock, 0, 620)) * 1.45;
		const wipe = mix(1.5, -0.05, smooth(span(clock, 820, 1700)));
		const quiver = (high: number) =>
			Math.sin(high * 19 + clock / 70) *
			0.035 *
			Math.exp(-(((high - wipe) / 0.2) ** 2));
		const skin = (a: number, high: number): FxPoint =>
			polar(ground, a, bodyRadius(high) + quiver(high), high);
		const lines = few ? 4 : 8;
		for (let i = 0; i < lines; i++) {
			const a = (i / lines) * TAU + 0.2;
			const top = Math.min(drawn, wipe, 1.4);
			if (top <= 0.06) continue;
			pen.stroke(
				Array.from({ length: 12 }, (_, p) => skin(a, mix(0.04, top, p / 11))),
				0.024,
				0.024,
				VEIL,
				0.6,
			);
		}
		for (const [i, [high]] of BODY.entries()) {
			if (high > drawn || high > wipe || i === BODY.length - 1) continue;
			pen.stroke(
				Array.from({ length: 17 }, (_, p) => skin((p / 16) * TAU, high)),
				0.026,
				0.026,
				VEIL,
				0.7,
			);
		}
		if (clock > 780 && wipe > 0) {
			// Lâmina de luz fina na altura do corte.
			const blade = envelope(span(clock, 780, 1720), 0.15, 0.1);
			const r = bodyRadius(Math.min(1.38, wipe)) + 0.16;
			pen.stroke(arc(ground, r, wipe, 20), 0.05, 0.05, VEIL_PALE, blade);
			pen.ground(ground, 0, 0.5, VEIL, 0.25 * blade);
		}
		for (let i = 0; i < (few ? 8 : 18); i++) {
			// Acima do corte sobram só lascas de reflexo que escapam para o lado.
			const high = 0.1 + noise(seed, i, n) * 1.25;
			const born = 820 + (1 - high / 1.45) * 880;
			const t = span(clock, born, born + 480);
			if (t <= 0 || t >= 1) continue;
			const a = noise(seed, i, n + 5) * TAU;
			const at0 = polar(ground, a, bodyRadius(high) + t * 0.4, high + t * 0.1);
			pen.stroke(
				[
					polar(at0, a + 1.57, -0.12 * (1 - t)),
					polar(at0, a + 1.57, 0.12 * (1 - t)),
				],
				0.05,
				0.05,
				VEIL_PALE,
				0.95 * (1 - t),
			);
		}
		// Por último, só duas pegadas, que também somem.
		const steps = envelope(span(clock, 1500, 2300), 0.25, 0.55);
		for (const way of [-1, 1]) {
			const foot = offset(ground, 0.13 * way, 0.03, way * 0.06);
			pen.stroke(
				[
					offset(foot, 0, 0, 0.15),
					offset(foot, 0, 0, 0.02),
					offset(foot, 0, 0, -0.16),
				],
				0.07,
				0.13,
				VEIL_PALE,
				0.75 * steps,
			);
		}
	}
}

// Imobilizar -----------------------------------------------------------------
const CLAMP = 560;
function hold(pen: FxPen, scene: FxScene, time: number) {
	const { seed } = scene;
	const held = struck(scene);
	const chains = held.length > 4 ? 3 : 4;
	const links = held.length > 4 ? 3 : 7;
	for (const [n, at] of held.entries()) {
		const ground = floor(at);
		const clock = time - n * 45;
		if (clock <= 0) continue;
		const end = span(clock, 2250, 2900);
		const alpha = 1 - smooth(end);
		if (alpha <= 0) continue;
		// Um puxão só, quando os aros fecham; depois tudo fica parado.
		const jolt =
			clock > CLAMP
				? Math.sin((clock - CLAMP) / 22) *
					0.05 *
					Math.exp(-(clock - CLAMP) / 130)
				: 0;
		for (let c = 0; c < chains; c++) {
			const a = ((c + 0.5) / chains) * TAU + n * 0.4;
			const stake = polar(ground, a, 1.15, 0.03);
			// Argola cravada no chão.
			const driven = easeOut(span(clock, c * 35, 200 + c * 35));
			pen.stroke(
				arc(stake, 0.15 * driven, 0.02, 10),
				0.075,
				0.075,
				IRON_PALE,
				alpha,
				true,
			);
			pen.blob(stake, 0.3, BIND, 0.3 * driven * alpha, "soft");
			const shot = easeOut(span(clock, 180 + c * 35, 460 + c * 25));
			if (shot <= 0) continue;
			const grip = polar(ground, a + 0.2, 0.34, c % 2 ? 0.95 : 0.6);
			const on = (k: number): FxPoint =>
				offset(
					lerp(stake, grip, k),
					jolt * Math.sin(k * Math.PI),
					-0.16 * Math.sin(Math.PI * k) * (1 - span(clock, 420, CLAMP)) -
						easeIn(end) * k * 0.7,
					0,
				);
			for (let i = 0; i < links; i++) {
				const k = ((i + 0.5) / links) * shot;
				const middle = on(k);
				const ahead = on(k + 0.04);
				const l =
					Math.hypot(
						ahead[0] - middle[0],
						ahead[1] - middle[1],
						ahead[2] - middle[2],
					) || 1;
				const u = [
					(ahead[0] - middle[0]) / l,
					(ahead[1] - middle[1]) / l,
					(ahead[2] - middle[2]) / l,
				];
				// Elos alternam entre deitado e em pé, como corrente de verdade.
				const flat = i % 2 === 0;
				const w = flat ? [-Math.sin(a), 0, Math.cos(a)] : [0, 1, 0];
				const long = (0.62 / links) * (held.length > 4 ? 1 : 1.25);
				const drop = easeIn(end) * noise(seed, i, c) * 0.3;
				pen.stroke(
					Array.from({ length: 9 }, (_, p) => {
						const b = (p / 8) * TAU;
						const x = Math.cos(b) * long;
						const y = Math.sin(b) * 0.065;
						return offset(
							middle,
							u[0] * x + w[0] * y,
							Math.max(0.03 - middle[1], u[1] * x + w[1] * y - drop),
							u[2] * x + w[2] * y,
						);
					}),
					0.048,
					0.048,
					flat ? IRON_PALE : IRON,
					alpha,
					true,
				);
			}
		}
		// Três aros descem abertos e travam no corpo.
		for (let i = 0; i < 3; i++) {
			const lock = span(clock, 300 + i * 70, CLAMP + i * 50);
			if (lock <= 0) continue;
			const tight = 0.36 - (i === 2 ? 0.06 : 0);
			const r = mix(0.95, tight, easeIn(lock)) + jolt * 0.4 + end * 0.3;
			const high =
				0.34 +
				i * 0.32 +
				mix(0.35, 0, easeIn(lock)) -
				easeIn(end) * 0.25 * (i + 1);
			const hoop = arc(ground, r, Math.max(0.05, high), 20);
			pen.stroke(
				hoop,
				0.13,
				0.13,
				IRON,
				alpha * smooth(clamp01(lock * 2)),
				true,
			);
			pen.stroke(
				hoop.map((point) => offset(point, 0, 0.035, 0)),
				0.03,
				0.03,
				BIND,
				alpha * smooth(clamp01(lock * 2)),
			);
			const snap = span(clock, CLAMP + i * 50, CLAMP + 320 + i * 50);
			if (snap > 0 && snap < 1)
				for (let p = 0; p < 6; p++) {
					const a = (p / 6) * TAU + i + signed(seed, p, i) * 0.3;
					pen.stroke(
						[
							polar(ground, a, 0.46 + snap * 0.2, high),
							polar(ground, a, 0.62 + snap * 0.42, high + 0.05),
						],
						0.055 * (1 - snap),
						0.008,
						IRON_PALE,
						1 - snap,
					);
				}
		}
	}
}

const at = (ms: number) => () => ms;

export const AID_FX = {
	bless: {
		label: "Bênção",
		family: "ward",
		form: "auréola com raios sobre a cabeça",
		trajectory: "desce de um sol pequeno no alto do grupo",
		impact: "pousa com um balanço",
		persistence: "fica sobre cada um e solta penas de luz",
		duration: (scene) => 320 + (aided(scene).length - 1) * 70 + 480 + 1900,
		still: (scene) => 320 + (aided(scene).length - 1) * 35 + 480 + 560,
		draw: bless,
	},
	"healing-word": {
		label: "Palavra curativa",
		family: "heal",
		form: "fita de sinais que vira flor",
		trajectory: "sai da voz e ondula até o alvo",
		impact: "dá uma volta no corpo e se abre",
		persistence: "pétalas que se apagam",
		duration: wordEnd,
		still: (scene) => SPEAK + wordFlight(scene, aided(scene)[0]) * 0.82 + 720,
		draw: healingWord,
	},
	invisibility: {
		label: "Invisibilidade",
		family: "ward",
		form: "contorno de arame do corpo",
		trajectory: "riscado dos pés à cabeça",
		impact: "um corte desce e apaga o contorno",
		persistence: "duas pegadas que somem",
		duration: (scene) => 2300 + (aided(scene).length - 1) * 60,
		still: at(1180),
		draw: invisibility,
	},
	hold: {
		label: "Imobilizar",
		family: "ward",
		form: "correntes e três aros",
		trajectory: "saem de argolas no chão e esticam",
		impact: "os aros travam com um tranco",
		persistence: "tudo parado até os elos caírem",
		duration: (scene) => 2900 + (struck(scene).length - 1) * 45,
		still: at(1300),
		draw: hold,
	},
} satisfies Record<string, SpellFx>;
