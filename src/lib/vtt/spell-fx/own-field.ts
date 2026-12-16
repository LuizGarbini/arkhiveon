/** O que fica no lugar: teia, névoa, escuridão, muralha e espíritos. */
import {
	clamp01,
	easeIn,
	easeOut,
	envelope,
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
import { aimOf, arc, floor, polar, taper } from "./scene";
import type { FxColor, FxPen, FxPoint, FxScene, SpellFx } from "./types";

const SILK: FxColor = [0.86, 0.87, 0.84];
const SILK_DIM: FxColor = [0.6, 0.62, 0.62];
const CLOUD: FxColor = [0.84, 0.87, 0.9];
const CLOUD_MID: FxColor = [0.62, 0.66, 0.71];
const CLOUD_LOW: FxColor = [0.36, 0.39, 0.45];
const PITCH: FxColor = [0.02, 0.015, 0.035];
const GLOOM: FxColor = [0.42, 0.3, 0.62];
const PALE: FxColor = [0.84, 0.82, 0.95];
const WHITE: FxColor = [1, 0.97, 0.9];
const EMBER: FxColor = [1, 0.42, 0.1];
const FLAME: FxColor = [1, 0.66, 0.2];
const CHAR: FxColor = [0.07, 0.055, 0.05];
const SMOKE: FxColor = [0.16, 0.14, 0.14];
const SPIRIT: FxColor = [0.98, 0.86, 0.5];
const SPIRIT_PALE: FxColor = [1, 0.96, 0.82];

// Teia -----------------------------------------------------------------------
const WEB_HIT = 380;
const SPOKES = 11;
function web(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const ground = floor(aimOf(scene));
	if (time < WEB_HIT) {
		// Um novelo voa girando e desenrola o próprio fio.
		const t = span(time, 60, WEB_HIT);
		const path = (k: number) =>
			offset(
				lerp(origin, offset(ground, 0, 0.3, 0), k),
				0,
				Math.sin(Math.PI * k) * 0.9,
				0,
			);
		const ready = smooth(span(time, 0, 90));
		pen.stroke(
			Array.from({ length: 12 }, (_, i) => path((t * i) / 11)),
			0.02,
			0.05,
			SILK,
			0.9 * ready,
			true,
		);
		const head = path(t);
		for (let i = 0; i < 3; i++) {
			const a = time / 60 + (i / 3) * Math.PI;
			pen.stroke(
				arc(head, 0.17, 0, 10).map((point, p) => {
					const b = (p / 10) * TAU;
					return offset(
						head,
						Math.cos(b) * 0.17 * Math.cos(a),
						Math.sin(b) * 0.17,
						point[2] -
							head[2] -
							Math.sin(b) * 0.17 +
							Math.cos(b) * 0.17 * Math.sin(a),
					);
				}),
				0.06,
				0.06,
				SILK,
				ready,
				true,
			);
		}
		return;
	}
	const since = time - WEB_HIT;
	const shot = easeOut(span(since, 0, 260));
	const slack = smooth(span(since, 2700, 3400));
	const alpha = 1 - smooth(span(since, 2850, 3500));
	// Âncoras alternam entre o chão e pontos altos: a teia é um volume torto.
	const anchors = Array.from({ length: SPOKES }, (_, i) => ({
		angle: (i / SPOKES) * TAU + signed(seed, i) * 0.16,
		far: mix(1.65, 2.35, noise(seed, i, 1)),
		high: i % 2 ? mix(0.75, 1.15, noise(seed, i, 2)) : 0.04,
	}));
	const hub = 0.42 * (1 - slack * 0.8);
	const onSpoke = (i: number, k: number): FxPoint => {
		const { angle, far, high } = anchors[i % SPOKES];
		const dip = Math.sin(Math.PI * k) * (0.1 + slack * 0.35);
		return polar(
			ground,
			angle,
			far * k * shot * (1 - slack * 0.18),
			Math.max(0.03, mix(hub, high * (1 - slack * 0.7), k) - dip),
		);
	};
	// Sombra embaixo dos fios: é ela que os mantém legíveis em piso claro.
	pen.ground(ground, 0, 2.2 * shot, PITCH, 0.36 * alpha, { shade: true });
	for (let i = 0; i < SPOKES; i++) {
		pen.stroke(
			[0, 0.25, 0.5, 0.75, 1].map((k) => onSpoke(i, k)),
			0.055,
			0.035,
			SILK,
			0.95 * alpha,
			true,
		);
		// Gota de visgo onde o fio gruda.
		const end = onSpoke(i, 1);
		for (const way of [-0.5, 0.5])
			pen.stroke(
				[
					end,
					polar(
						end,
						anchors[i].angle + way,
						0.22 * shot,
						-Math.min(0.05, end[1]),
					),
				],
				0.07,
				0.015,
				SILK,
				0.9 * alpha,
				true,
			);
	}
	const rings = 7;
	for (let ring = 0; ring < rings; ring++) {
		// A espiral é tecida de dentro para fora, um vão de cada vez.
		const woven = span(since, 170 + ring * 85, 420 + ring * 95) * SPOKES;
		if (woven <= 0) continue;
		const k = 0.2 + (ring / (rings - 1)) * 0.74;
		for (let i = 0; i < Math.min(SPOKES, Math.ceil(woven)); i++) {
			// Uns vãos faltam: teia de verdade é rasgada.
			if (noise(seed, ring * SPOKES + i, 4) < 0.1) continue;
			const part = clamp01(woven - i);
			const a = onSpoke(i, k);
			const b = onSpoke(i + 1, k + (i === SPOKES - 1 ? 0.06 : 0.01));
			const middle = lerp(a, b, 0.5);
			// O fio pende para dentro entre dois raios.
			const sag = lerp(middle, [ground[0], middle[1] - 0.12, ground[2]], 0.16);
			const line = [
				a,
				lerp(lerp(a, b, 0.25), sag, 0.62),
				sag,
				lerp(lerp(a, b, 0.75), sag, 0.62),
				b,
			];
			pen.stroke(
				part < 1 ? line.slice(0, Math.max(2, Math.ceil(part * 5))) : line,
				0.028,
				0.028,
				ring % 2 ? SILK : SILK_DIM,
				0.9 * alpha,
				true,
			);
		}
	}
	// Quem está ali perto ganha voltas de fio no corpo.
	for (const [n, at] of scene.targets.slice(0, 6).entries()) {
		if (Math.hypot(at[0] - ground[0], at[2] - ground[2]) > 2.1) continue;
		const wrap = easeOut(span(since, 420, 900));
		if (wrap <= 0) continue;
		const coil = Array.from({ length: 22 }, (_, i) => {
			const k = (i / 21) * wrap;
			return polar(
				floor(at),
				k * TAU * 2.6 + n,
				0.37 - k * 0.1,
				0.1 + k * 0.85 - slack * 0.1,
			);
		});
		pen.stroke(coil, 0.07, 0.05, SILK, 0.95 * alpha, true);
	}
}

// Névoa ----------------------------------------------------------------------
const FOG_LIFE = 4400;
function fogCloud(pen: FxPen, scene: FxScene, time: number) {
	const { seed } = scene;
	const ground = floor(aimOf(scene));
	// Fiapos rasteiros escorrem pelo chão antes do corpo da nuvem.
	for (let i = 0; i < 24; i++) {
		const t = span(time, (i % 6) * 70, 1150 + (i % 6) * 90);
		if (t <= 0 || t >= 1) continue;
		const a = (i / 24) * TAU + noise(seed, i) * 0.5;
		pen.blob(
			polar(
				ground,
				a + t * 0.5,
				mix(0.1, mix(1.6, 2.7, noise(seed, i, 1)), easeOut(t)),
				0.08,
			),
			mix(0.25, 0.62, easeOut(t)),
			CLOUD_MID,
			0.5 * envelope(t, 0.2, 0.55),
			"mist",
			t * 0.5,
			noise(seed, i, 2),
		);
	}
	const grow = easeOut(span(time, 120, 1350));
	const layers = [
		{
			count: 18,
			high: 0.16,
			size: 0.82,
			far: 1.95,
			tint: CLOUD_LOW,
			ink: 0.62,
		},
		{ count: 20, high: 0.55, size: 0.74, far: 1.6, tint: CLOUD_MID, ink: 0.58 },
		{ count: 14, high: 1.0, size: 0.62, far: 1.05, tint: CLOUD, ink: 0.6 },
	];
	let id = 0;
	for (const [depth, layer] of layers.entries())
		for (let i = 0; i < layer.count; i++, id++) {
			const ring = Math.sqrt((i + 0.6) / layer.count);
			// A borda sai primeiro: a nuvem encolhe comida pelas beiradas.
			const gone = smooth(
				span(
					time,
					3700 - ring * 900 + noise(seed, id, 5) * 200,
					4300 - ring * 600,
				),
			);
			const born = smooth(
				span(
					time,
					120 + ring * 330 + depth * 110,
					620 + ring * 480 + depth * 130,
				),
			);
			const alpha = layer.ink * born * (1 - gone);
			if (alpha <= 0.01) continue;
			const a = i * 2.39996 + depth * 1.1 + time / 5200;
			const swell = 0.05 * Math.sin(time / 620 + id * 1.7);
			const at = polar(
				ground,
				a,
				layer.far * ring * grow * (1 + gone * 0.2),
				layer.high * mix(0.4, 1, grow) * mix(0.8, 1.15, noise(seed, id, 6)) +
					swell,
			);
			pen.blob(
				at,
				layer.size * mix(0.75, 1.2, noise(seed, id, 7)) * mix(0.5, 1, born),
				layer.tint,
				alpha,
				"mist",
				clamp01(time / FOG_LIFE) * 0.8,
				noise(seed, id, 8),
			);
		}
}

// Escuridão ------------------------------------------------------------------
const DARK_LIFE = 4300;
function darkness(pen: FxPen, scene: FxScene, time: number) {
	const { seed } = scene;
	const ground = floor(aimOf(scene));
	const heart = offset(ground, 0, 0.62, 0);
	// A luz em volta é sugada para um ponto.
	for (let i = 0; i < 22; i++) {
		const t = span(time, i * 14, 460 + i * 14);
		if (t <= 0 || t >= 1) continue;
		const a = (((i * 7) % 22) / 22) * TAU;
		const r = (k: number) => mix(2.5, 0.08, easeIn(clamp01(k)));
		const point = (k: number) =>
			lerp(
				polar(ground, a + k * 0.9, r(k), 0.1),
				polar(heart, a + k * 0.9, r(k)),
				easeIn(k),
			);
		pen.stroke(
			[0, 0.33, 0.66, 1].map((p) => point(Math.max(0, t - 0.2 * (1 - p)))),
			0.006,
			0.05,
			PALE,
			0.85 * envelope(t, 0.2, 0.12),
		);
	}
	const open = easeOut(span(time, 420, 1050));
	const shut = easeIn(span(time, 3750, DARK_LIFE - 80));
	const size = mix(0.12 * smooth(span(time, 120, 420)), 1, open) * (1 - shut);
	if (size <= 0.01) return;
	pen.ground(ground, 0, 2.5 * size, PITCH, 0.85 * Math.max(open, 0.3), {
		shade: true,
	});
	// Línguas de breu rastejam para fora e voltam com o fim.
	for (let i = 0; i < 13; i++) {
		const a = (i / 13) * TAU + signed(seed, i) * 0.2;
		const reach =
			mix(1.85, 2.75, noise(seed, i, 1)) *
			easeOut(span(time, 560 + i * 20, 1250 + i * 35)) *
			(1 - shut);
		if (reach <= 0.2) continue;
		pen.stroke(
			Array.from({ length: 8 }, (_, p) => {
				// Nascem na saia da esfera: por cima dela virariam espinhos.
				const k = p / 7;
				return polar(
					ground,
					a + Math.sin(k * 4 + time / 700 + i) * 0.22 * k,
					mix(Math.min(reach, 1.05 * size), reach, k),
					0.04 + Math.sin(k * Math.PI) * 0.05,
				);
			}),
			0.46 * size,
			0.015,
			PITCH,
			0.95,
			true,
		);
	}
	// Um fundo torto de bolhas e, por cima, a esfera que engole a luz.
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * TAU + time / 2600;
		pen.blob(
			polar(heart, a, 0.66 * size, Math.sin(a * 2 + time / 800) * 0.14 * size),
			0.8 * size * mix(0.85, 1.15, noise(seed, i, 3)),
			GLOOM,
			0.96,
			"void",
			time / 5200,
			noise(seed, i, 4),
		);
	}
	pen.blob(heart, 1.5 * size, GLOOM, 0.97, "void", time / 6000, 0.3);
	if (shut > 0)
		pen.stroke(
			arc(heart, 1.15 * (1 - shut) + 0.1, 0, 22),
			0.04,
			0.04,
			PALE,
			0.8 * envelope(shut, 0.3, 0.15),
		);
}

// Muralha de fogo ------------------------------------------------------------
const WALL_LIFE = 4300;
const COLUMNS = 15;
function wallOfFire(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const ground = floor(aimOf(scene));
	const across = heading(origin, ground) + Math.PI / 2;
	const half = 2.7;
	// A linha não é de régua: ondula de leve, como um rastro aceso.
	const along = (k: number): FxPoint => {
		const bend = Math.sin(k * 5.2 + noise(seed, 1) * 6) * 0.12;
		return polar(
			polar(ground, across, (k - 0.5) * 2 * half),
			across + Math.PI / 2,
			bend,
		);
	};
	const lit = span(time, 0, 620);
	const out = span(time, 3300, 4050);
	const line = (from: number, to: number, high: number) =>
		Array.from({ length: 15 }, (_, i) =>
			offset(along(mix(from, to, i / 14)), 0, high, 0),
		);
	const char = smooth(lit) * (1 - smooth(span(time, 3900, WALL_LIFE)));
	// Queimado em lascas sobrepostas: uma faixa inteira pareceria marcar a área.
	for (let i = 0; i < 9; i++) {
		const from = (i / 9) * 0.94;
		if (lit < from + 0.1) continue;
		const side = signed(seed, i, 30) * 0.16;
		taper(
			pen,
			[0, 0.06, 0.12, 0.18].map((k) =>
				polar(along(Math.min(1, from + k)), across + Math.PI / 2, side, 0.02),
			),
			mix(0.3, 0.6, noise(seed, i, 31)),
			CHAR,
			0.62 * char,
			true,
		);
	}
	// O pavio corre de uma ponta à outra antes de as chamas subirem.
	if (lit > 0.02 && out < 1) {
		const glow = 1 - smooth(out);
		pen.stroke(line(0, lit, 0.05), 0.7, 0.7, EMBER, 0.35 * glow);
		pen.stroke(line(0, lit, 0.06), 0.1, 0.1, FLAME, 0.8 * glow);
	}
	if (lit < 1) {
		const spark = offset(along(lit), 0, 0.16, 0);
		pen.blob(
			spark,
			0.42,
			FLAME,
			0.9,
			"fire",
			0.1,
			noise(seed, Math.floor(time / 70)),
		);
		pen.blob(spark, 0.2, WHITE, 1, "spark");
	}
	for (let i = 0; i < COLUMNS; i++) {
		const k = (i + 0.5) / COLUMNS;
		const rise = easeOut(span(time, k * 620 + 60, k * 620 + 520));
		const fall = smooth(
			span(out, noise(seed, i, 2) * 0.35, 0.65 + noise(seed, i, 2) * 0.35),
		);
		const tall = rise * (1 - fall);
		if (tall <= 0.02) continue;
		const foot = along(k);
		const peak =
			mix(1.25, 1.95, noise(seed, i, 3)) *
			(1 + 0.16 * Math.sin(time / 210 + i * 2.1)) *
			tall;
		// Línguas inteiras, uma nascendo enquanto a outra some. Pendem para os
		// dois lados da linha, então a fila é lida mesmo vista de ponta.
		const sway = Math.sin(time / 420 + i * 1.3) * 0.1;
		for (let p = 0; p < 4; p++) {
			const cycle = 780 + noise(seed, i * 4 + p, 5) * 300;
			const raw = time / cycle + p / 4 + noise(seed, i, 6);
			const t = raw - Math.floor(raw);
			const id = i * 4 + p + Math.floor(raw) * 97;
			const size = (peak / 2) * mix(0.62, 1.1, noise(seed, id, 9));
			pen.blob(
				offset(
					polar(foot, across + Math.PI / 2, signed(seed, id, 7) * 0.34),
					sway,
					size * 0.86 + t * 0.18,
					signed(seed, id, 8) * 0.14,
				),
				size,
				p % 2 ? FLAME : EMBER,
				0.95 * envelope(t, 0.25, 0.4) * Math.min(1, tall * 1.6),
				"flame",
				t,
				noise(seed, id, 10),
			);
		}
	}
	for (let i = 0; i < 16; i++) {
		const cycle = 1300 + noise(seed, i, 12) * 700;
		const raw = time / cycle + noise(seed, i, 13);
		const t = raw - Math.floor(raw);
		const k = noise(seed, i + Math.floor(raw) * 31, 14);
		if (k > lit) continue;
		pen.blob(
			offset(along(k), signed(seed, i, 15) * 0.3 * t, 0.9 + t * 1.5, 0),
			0.055,
			FLAME,
			0.9 * envelope(t, 0.15, 0.5) * (1 - out),
			"spark",
		);
	}
	for (let i = 0; i < 9; i++) {
		const t = span(time, 3350 + i * 45, WALL_LIFE - 60);
		if (t <= 0 || t >= 1) continue;
		pen.blob(
			offset(along((i + 0.5) / 9), 0, 0.3 + t * 1.1, 0),
			mix(0.3, 0.7, t),
			SMOKE,
			0.45 * envelope(t, 0.25, 0.6),
			"mist",
			t,
			noise(seed, i, 16),
		);
	}
}

// Espíritos guardiões --------------------------------------------------------
const GUARD_LIFE = 4300;
const GUARDS = 4;
const BULK = 1.2;
function spiritGuardians(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const ground = floor(origin);
	const calm = envelope(span(time, 0, GUARD_LIFE), 0.1, 0.14);
	pen.blob(origin, 0.75, SPIRIT, 0.28 * calm, "soft");
	for (let i = 0; i < GUARDS; i++) {
		const wake = easeOut(span(time, 120 + i * 110, 820 + i * 110));
		const leave = easeIn(span(time, 3450 + i * 70, 4050 + i * 45));
		const alpha = smooth(clamp01(wake * 1.6)) * (1 - smooth(leave));
		if (alpha <= 0.01) continue;
		const a = (i / GUARDS) * TAU + time / 780;
		// Nascem no chão, giram na altura do peito e partem para o alto.
		const far = mix(0.5, 1.55, wake) + leave * 0.5;
		const high =
			mix(-0.7, 0.22, wake) +
			Math.sin(time / 330 + i * 1.9) * 0.07 +
			leave * 1.3;
		// Vulto em pé: capuz, ombros e um manto em farrapos que arrasta atrás.
		const ahead = a + Math.PI / 2;
		const at = (side: number, forth: number, up: number): FxPoint => {
			const drag = Math.max(0, 0.75 - up) ** 2 * 0.42;
			return offset(
				polar(
					polar(ground, a, far + side * BULK),
					ahead,
					(forth - drag) * BULK,
				),
				0,
				Math.max(0.03, high + up * BULK),
				0,
			);
		};
		const sides = 8;
		const hoop = (r: number, up: number, ragged = 0) =>
			Array.from({ length: sides }, (_, p) => {
				const b = (p / sides) * TAU;
				const flap =
					ragged * (p % 2 ? 1 : 0.1) +
					ragged * 0.4 * Math.sin(time / 170 + p * 2 + i);
				return at(Math.cos(b) * r, Math.sin(b) * r * 0.8, up - flap);
			});
		const rings = [
			hoop(0.1, 0.78),
			hoop(0.23, 0.66),
			hoop(0.2, 0.4),
			hoop(0.27, 0.12),
			hoop(0.25, -0.12, 0.2),
		];
		for (let k = 0; k < rings.length - 1; k++)
			for (let p = 0; p < sides; p++) {
				const next = (p + 1) % sides;
				// Meio manto claro, meio na sombra: dá volume sem depender da luz da mesa.
				const lit = 0.5 + 0.5 * Math.cos((p / sides) * TAU + a - 0.9);
				pen.face(
					[rings[k][p], rings[k][next], rings[k + 1][next], rings[k + 1][p]],
					[mix(0.62, 1, lit), mix(0.46, 0.95, lit), mix(0.2, 0.78, lit)],
					(k === 3 ? 0.4 : 0.66) * alpha,
					0,
				);
			}
		const hood = hoop(0.15, 0.8);
		const peak = at(0, -0.16, 1.14);
		for (let p = 0; p < sides; p++)
			pen.face(
				[hood[p], hood[(p + 1) % sides], peak],
				p % 2 ? SPIRIT_PALE : SPIRIT,
				0.9 * alpha,
				0.2,
			);
		pen.blob(at(0, 0.14, 0.86), 0.15, SPIRIT_PALE, 0.95 * alpha, "void", 0.2);
		// Espada erguida à frente do corpo.
		const grip = at(0.06, 0.3, 0.5);
		const point = offset(grip, 0, 0.95, 0);
		pen.stroke(
			[at(0.2, 0.02, 0.62), at(0.2, 0.2, 0.5), grip],
			0.09,
			0.06,
			SPIRIT,
			0.9 * alpha,
		);
		pen.stroke(
			[at(-0.2, 0.02, 0.62), at(-0.1, 0.22, 0.5), grip],
			0.09,
			0.06,
			SPIRIT,
			0.9 * alpha,
		);
		pen.stroke([grip, lerp(grip, point, 0.6), point], 0.12, 0.02, WHITE, alpha);
		const guard = lerp(grip, point, 0.16);
		pen.stroke(
			[polar(guard, a, -0.15), polar(guard, a, 0.15)],
			0.06,
			0.06,
			SPIRIT_PALE,
			alpha,
		);
	}
	for (let i = 0; i < 16; i++) {
		const cycle = 1100 + noise(seed, i) * 600;
		const raw = time / cycle + noise(seed, i, 1);
		const t = raw - Math.floor(raw);
		const a = noise(seed, i, 2) * TAU + time / 780;
		pen.blob(
			polar(ground, a, mix(1.2, 1.8, noise(seed, i, 3)), 0.1 + t * 0.8),
			0.05,
			SPIRIT_PALE,
			0.75 * envelope(t, 0.2, 0.5) * calm,
			"spark",
		);
	}
}

const at = (ms: number) => () => ms;

export const FIELD_FX = {
	web: {
		label: "Teia",
		family: "field",
		form: "raios de fio e espiral rasgada",
		trajectory: "novelo que voa em arco e se abre",
		impact: "fios grudam no chão, no alto e em quem está perto",
		persistence: "fica esticada e depois afrouxa",
		duration: at(WEB_HIT + 3500),
		still: at(WEB_HIT + 1400),
		draw: web,
	},
	"fog-cloud": {
		label: "Névoa",
		family: "field",
		form: "nuvem baixa em três camadas",
		trajectory: "rola do centro para fora",
		impact: "encobre sem marcar limite",
		persistence: "se mexe devagar e some pelas beiradas",
		duration: at(FOG_LIFE),
		still: at(2000),
		draw: fogCloud,
	},
	darkness: {
		label: "Escuridão",
		family: "field",
		form: "esfera de breu com línguas no chão",
		trajectory: "suga a luz e cresce de um ponto",
		impact: "apaga o que está dentro",
		persistence: "borda viva até se fechar num anel",
		duration: at(DARK_LIFE),
		still: at(2100),
		draw: darkness,
	},
	"wall-of-fire": {
		label: "Muralha de fogo",
		family: "field",
		form: "fila de línguas altas",
		trajectory: "pavio que corre de uma ponta à outra",
		impact: "chamas sobem em sequência",
		persistence: "arde, baixa e deixa um risco queimado",
		duration: at(WALL_LIFE),
		still: at(1900),
		draw: wallOfFire,
	},
	"spirit-guardians": {
		label: "Guardiões espirituais",
		family: "field",
		form: "vultos de capuz com lâmina",
		trajectory: "ronda em volta de quem conjura",
		impact: "nenhum: estão de guarda",
		persistence: "giram até partir para o alto",
		duration: at(GUARD_LIFE),
		still: at(1900),
		draw: spiritGuardians,
	},
} satisfies Record<string, SpellFx>;
