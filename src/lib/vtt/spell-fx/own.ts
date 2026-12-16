/** As magias com direção própria. Cada uma se reconhece pela forma, sem a cor. */
import type { SpellDirectionId } from "./directions";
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
import { AID_FX } from "./own-aid";
import { ATTACK_FX } from "./own-attack";
import { FIELD_FX } from "./own-field";
import {
	aimOf,
	coneReach,
	DART_GAP,
	dartsOf,
	floor,
	polar,
	taper,
} from "./scene";
import type { FxColor, FxPen, FxPoint, FxScene, SpellFx } from "./types";

const WHITE: FxColor = [1, 0.98, 0.94];
const EMBER: FxColor = [1, 0.42, 0.1];
const FLAME: FxColor = [1, 0.66, 0.2];
const SOOT: FxColor = [0.13, 0.1, 0.1];
const FORCE: FxColor = [0.62, 0.45, 1];
const FORCE_PALE: FxColor = [0.88, 0.82, 1];
const VOLT: FxColor = [0.42, 0.62, 1];
const VOLT_PALE: FxColor = [0.86, 0.93, 1];
const FROST: FxColor = [0.5, 0.82, 1];
const ICE: FxColor = [0.83, 0.95, 1];
const VITAL: FxColor = [0.42, 0.95, 0.55];
const GOLD: FxColor = [1, 0.86, 0.45];
const SILVER: FxColor = [0.8, 0.86, 0.95];
const SILVER_DIM: FxColor = [0.5, 0.57, 0.7];
const AEGIS: FxColor = [0.36, 0.74, 1];

/** Faísca balística: sai, sobe e cai. */
function ember(
	pen: FxPen,
	from: FxPoint,
	seed: number,
	i: number,
	t: number,
	reach: number,
	color: FxColor,
) {
	const angle = noise(seed, i, 7) * TAU;
	const far = reach * mix(0.35, 1, noise(seed, i, 8)) * easeOut(t);
	const up = mix(1.2, 2.6, noise(seed, i, 9)) * t - 2.1 * t * t;
	pen.blob(
		offset(
			from,
			Math.cos(angle) * far,
			Math.max(0.05, up),
			Math.sin(angle) * far,
		),
		mix(0.07, 0.03, t),
		color,
		(1 - t) * 0.95,
		"spark",
	);
}

// Bola de fogo --------------------------------------------------------------
const fireballHit = (scene: FxScene) =>
	260 + Math.min(620, 250 + groundDistance(scene.origin, aimOf(scene)) * 55);

function fireball(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const target = aimOf(scene);
	const hit = fireballHit(scene);
	const path = (t: number) => {
		const at = lerp(origin, target, t);
		return offset(at, 0, Math.sin(Math.PI * t) * 0.55, 0);
	};
	if (time < hit) {
		const charge = smooth(span(time, 0, 220));
		const t = easeIn(span(time, 220, hit)) * 0.45 + span(time, 220, hit) * 0.55;
		const head = path(t);
		// A cauda de brasas é curta e se desfaz atrás da conta de fogo.
		for (let i = 13; i > 0; i--) {
			const late = t - i * 0.02;
			if (late <= 0) continue;
			const age = i / 14;
			pen.blob(
				offset(
					path(late),
					signed(seed, i) * 0.07,
					signed(seed, i, 1) * 0.07 + age * 0.12,
					0,
				),
				mix(0.27, 0.12, age),
				age < 0.35 ? FLAME : EMBER,
				(1 - age) * 0.75,
				"fire",
				age * 0.75,
				noise(seed, i, 3),
			);
		}
		pen.blob(head, 0.62 * charge, EMBER, 0.4 * charge, "soft");
		pen.blob(
			head,
			0.3 * charge,
			FLAME,
			0.95,
			"fire",
			0.08,
			noise(seed, Math.floor(time / 90), 5),
		);
		pen.blob(head, 0.15 * charge, WHITE, 0.9, "soft");
		pen.ground(floor(head), 0, 0.8, EMBER, 0.22 * charge);
		return;
	}
	const since = time - hit;
	const heart = offset(target, 0, -0.1, 0);
	const open = easeOut(span(since, 0, 420));
	const burn = span(since, 0, 1050);
	const reach = 1.95;
	// Marca de fuligem: chega depois do fogo e é a última a sair.
	pen.ground(
		floor(target),
		0,
		reach * 0.95,
		SOOT,
		0.62 *
			smooth(span(since, 160, 520)) *
			(1 - smooth(span(since, 1700, 2500))),
		{ shade: true },
	);
	// Sopro de ar quente: um fio que corre na frente e some antes da cúpula.
	const gust = easeOut(span(since, 0, 300));
	pen.ground(
		floor(target),
		reach * 1.35 * gust * 0.955,
		reach * 1.35 * gust,
		FLAME,
		0.5 * (1 - smooth(span(since, 40, 330))),
	);
	pen.blob(
		heart,
		mix(0.6, 2.3, open),
		EMBER,
		0.42 * (1 - smooth(span(since, 80, 900))),
		"soft",
	);
	for (let i = 0; i < 58; i++) {
		// Cúpula cheia: os de dentro nascem claros, os de fora viram fumaça.
		const angle = i * 2.39996 + noise(seed, i) * 0.5;
		const ring = Math.sqrt((i + 0.5) / 58);
		const lift = Math.sqrt(1 - ring * ring * 0.92);
		const wait = ring * 0.16;
		const age = clamp01((burn - wait) / (0.84 - noise(seed, i, 2) * 0.2));
		if (age <= 0 || age >= 1) continue;
		const far = reach * open * ring;
		pen.blob(
			offset(
				heart,
				Math.cos(angle) * far,
				lift * open * 1.15 + age * 0.75 * noise(seed, i, 4) - 0.25,
				Math.sin(angle) * far,
			),
			mix(0.34, 0.72, easeOut(age)) * mix(0.8, 1.2, noise(seed, i, 5)),
			age < 0.22 ? FLAME : EMBER,
			0.95 * (1 - age * age),
			"fire",
			age,
			noise(seed, i, 6),
		);
	}
	for (let i = 0; i < 13; i++) {
		const age = span(since, 380 + i * 35, 1650 + i * 30);
		if (age <= 0 || age >= 1) continue;
		const angle = noise(seed, i, 12) * TAU;
		pen.blob(
			offset(
				heart,
				Math.cos(angle) * reach * 0.5,
				0.75 + age * 1.5,
				Math.sin(angle) * reach * 0.5,
			),
			mix(0.4, 0.95, age),
			SOOT,
			0.3 * envelope(age, 0.25, 0.6),
			"mist",
			age,
			noise(seed, i, 13),
		);
	}
	for (let i = 0; i < 30; i++) {
		const t = span(since, 40 + i * 9, 900 + i * 42);
		if (t > 0 && t < 1)
			ember(pen, heart, seed, i, t, reach * 1.35, i % 3 ? EMBER : FLAME);
	}
	// Focos que ainda lambem o chão depois que a cúpula vira fumaça.
	for (let i = 0; i < 9; i++) {
		const age = span(since, 420 + i * 45, 1500 + noise(seed, i, 30) * 800);
		if (age <= 0 || age >= 1) continue;
		const angle = i * 2.39996 + noise(seed, i, 31);
		const size = mix(0.34, 0.62, noise(seed, i, 32)) * mix(1, 0.55, age);
		const spot = polar(
			floor(target),
			angle,
			reach * 0.8 * Math.sqrt((i + 0.5) / 9),
		);
		pen.blob(
			[spot[0], 0.04 + size * 0.9, spot[2]],
			size,
			i % 2 ? FLAME : EMBER,
			0.95 * envelope(age, 0.12, 0.45),
			"flame",
			age * 1.4,
			noise(seed, i, 33),
		);
	}
	// Brasas breves no chão.
	for (let i = 0; i < 16; i++) {
		const angle = noise(seed, i, 20) * TAU;
		const far = reach * 0.85 * Math.sqrt(noise(seed, i, 21));
		const glow = envelope(span(since, 500, 2450 - i * 40), 0.2, 0.6);
		pen.blob(
			[
				target[0] + Math.cos(angle) * far,
				0.06,
				target[2] + Math.sin(angle) * far,
			],
			0.085,
			EMBER,
			glow * (0.65 + 0.2 * Math.sin(time / 190 + i)),
			"spark",
		);
	}
}

// Mísseis mágicos ------------------------------------------------------------
const DART_FLIGHT = 620;
function magicMissile(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const darts = dartsOf(scene);
	const ready = smooth(span(time, 0, 140));
	const leaving = 1 - smooth(span(time, 140, 300 + darts.length * DART_GAP));
	pen.blob(origin, 0.34, FORCE, 0.6 * ready * leaving, "soft");
	for (const [i, dart] of darts.entries()) {
		const { target, start, lane } = dart;
		const angle = heading(origin, target);
		const distance = Math.max(0.8, groundDistance(origin, target));
		// Cada dardo abre para o próprio lado e fecha no alvo: um leque de curvas.
		const side = lane * Math.min(1.25, 0.4 + distance * 0.16);
		const rise = 0.5 + noise(seed, i) * 0.45;
		const path = (t: number): FxPoint => {
			const bow = Math.sin(Math.PI * t ** 0.8);
			return offset(
				lerp(origin, target, t),
				-Math.sin(angle) * side * bow,
				rise * bow,
				Math.cos(angle) * side * bow,
			);
		};
		const raw = span(time, start, start + DART_FLIGHT);
		const t = mix(raw, easeIn(raw), 0.6);
		if (raw > 0 && raw < 1) {
			const head = path(t);
			const tail: FxPoint[] = [];
			for (let k = 0; k <= 10; k++) tail.push(path(Math.max(0, t - k * 0.024)));
			pen.stroke(tail, 0.09, 0.008, FORCE, 0.85);
			// Ponta facetada, orientada pela curva.
			const back = path(Math.max(0, t - 0.03));
			const dx = head[0] - back[0];
			const dy = head[1] - back[1];
			const dz = head[2] - back[2];
			const l = Math.hypot(dx, dy, dz) || 1;
			const u = [dx / l, dy / l, dz / l];
			const flat = Math.hypot(u[0], u[2]) || 1;
			const w = [-u[2] / flat, 0, u[0] / flat];
			const along = (k: number, s: number, h: number): FxPoint => [
				head[0] + u[0] * k + w[0] * s,
				head[1] + u[1] * k + h,
				head[2] + u[2] * k + w[2] * s,
			];
			for (const h of [0.075, -0.075]) {
				pen.face(
					[along(0.26, 0, 0), along(0, 0.085, 0), along(0, 0, h)],
					FORCE_PALE,
					0.95,
					1,
				);
				pen.face(
					[along(0.26, 0, 0), along(0, -0.085, 0), along(0, 0, h)],
					FORCE,
					0.95,
					1,
				);
				pen.face(
					[along(-0.2, 0, 0), along(0, 0.085, 0), along(0, 0, h)],
					FORCE,
					0.8,
					1,
				);
				pen.face(
					[along(-0.2, 0, 0), along(0, -0.085, 0), along(0, 0, h)],
					FORCE_PALE,
					0.7,
					1,
				);
			}
			pen.blob(head, 0.3, FORCE, 0.55, "soft");
		}
		const hit = span(time, start + DART_FLIGHT, start + DART_FLIGHT + 420);
		if (hit > 0 && hit < 1) {
			// Estalo em estrela, pequeno e separado para cada dardo.
			const at = offset(
				target,
				signed(seed, i, 4) * 0.16,
				signed(seed, i, 5) * 0.14,
				0,
			);
			for (let k = 0; k < 6; k++) {
				const a = (k / 6) * TAU + noise(seed, i, 6);
				const near = 0.14 + easeOut(hit) * 0.4;
				const far = near + 0.4 * (1 - hit);
				pen.stroke(
					[
						offset(
							at,
							Math.cos(a) * near,
							Math.sin(a) * near,
							Math.cos(a) * 0.1,
						),
						offset(at, Math.cos(a) * far, Math.sin(a) * far, Math.cos(a) * 0.1),
					],
					0.05,
					0.01,
					FORCE_PALE,
					(1 - hit) * 0.9,
				);
			}
			pen.blob(at, 0.4 + hit * 0.3, FORCE, 0.75 * (1 - hit), "soft");
		}
	}
}

// Relâmpago ------------------------------------------------------------------
const STRIKE = 200;
function boltPath(
	from: FxPoint,
	to: FxPoint,
	seed: number,
	steps: number,
	width: number,
) {
	const angle = heading(from, to);
	const points: FxPoint[] = [];
	for (let i = 0; i <= steps; i++) {
		const t = i / steps;
		const pinned = i === 0 || i === steps ? 0 : 1;
		const side = signed(seed, i) * width * pinned;
		const high = signed(seed, i, 1) * width * 0.55 * pinned;
		points.push(
			offset(
				lerp(from, to, t),
				-Math.sin(angle) * side,
				high,
				Math.cos(angle) * side,
			),
		);
	}
	return points;
}

function lightning(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const target = aimOf(scene);
	const angle = heading(origin, target);
	const distance = Math.max(1, groundDistance(origin, target));
	// A linha atravessa o alvo e continua reta.
	const end: FxPoint = [
		origin[0] + Math.cos(angle) * (distance + 1.8),
		0.55,
		origin[2] + Math.sin(angle) * (distance + 1.8),
	];
	const length = distance + 1.8;
	const steps = Math.max(8, Math.round(length * 2.4));
	if (time < STRIKE) {
		const t = span(time, 0, STRIKE);
		for (let i = 0; i < 5; i++) {
			const a = noise(seed, i, 30) * TAU;
			pen.stroke(
				boltPath(
					offset(
						origin,
						Math.cos(a) * 0.55,
						Math.sin(a) * 0.3,
						Math.sin(a) * 0.55,
					),
					origin,
					seed + i,
					4,
					0.09,
				),
				0.01,
				0.035,
				VOLT,
				t * 0.8,
			);
		}
		pen.blob(origin, 0.18 + t * 0.2, VOLT, t * 0.65, "soft");
		return;
	}
	const since = time - STRIKE;
	const grow = easeOut(span(since, 0, 110));
	// Um clarão só, sem piscar: o traço apaga devagar.
	const fade = 1 - smooth(span(since, 260, 1150));
	const trunk = boltPath(origin, end, seed, steps, 0.23);
	const cut = Math.max(2, Math.ceil(trunk.length * grow));
	const shown = trunk.slice(0, cut);
	pen.stroke(shown, 0.5 * mix(0.5, 1, fade), 0.34, VOLT, 0.24 * fade);
	pen.stroke(shown, 0.15 * mix(0.35, 1, fade), 0.1, VOLT, 0.95 * fade);
	pen.stroke(shown, 0.06 * mix(0.4, 1, fade), 0.045, VOLT_PALE, fade);
	const branches = Math.max(5, Math.round(length * 1.15));
	for (let i = 0; i < branches; i++) {
		const root =
			1 +
			Math.floor(
				((i + 0.3 + noise(seed, i, 40) * 0.5) / branches) * (steps - 1),
			);
		if (root >= cut) continue;
		const from = trunk[root];
		const turn = angle + (i % 2 ? 1 : -1) * mix(0.45, 0.95, noise(seed, i, 41));
		const reach = mix(0.7, 1.5, noise(seed, i, 42));
		const to: FxPoint = [
			from[0] + Math.cos(turn) * reach,
			mix(0.06, 0.5, noise(seed, i, 43)),
			from[2] + Math.sin(turn) * reach,
		];
		const twig = boltPath(from, to, seed + 70 + i, 5, 0.14);
		const dim = 1 - smooth(span(since, 160, 720));
		pen.stroke(twig, 0.085, 0.015, VOLT, 0.85 * dim);
		pen.stroke(twig, 0.035, 0.008, VOLT_PALE, 0.9 * dim);
		const fork = twig[3];
		pen.stroke(
			boltPath(
				fork,
				offset(
					fork,
					Math.cos(turn - 0.9) * 0.5,
					-0.12,
					Math.sin(turn - 0.9) * 0.5,
				),
				seed + 190 + i,
				3,
				0.09,
			),
			0.04,
			0.008,
			VOLT,
			0.7 * dim,
		);
	}
	for (let i = 0; i < scene.targets.length; i++) {
		// Quem foi atingido fica com arcos curtos subindo pelo corpo.
		const at = scene.targets[i];
		// O traço é reto: quem está fora da linha não recebe arco.
		const aside = Math.abs(
			(at[0] - origin[0]) * Math.sin(angle) -
				(at[2] - origin[2]) * Math.cos(angle),
		);
		if (aside > 0.8) continue;
		const left = envelope(span(since, 90, 1500), 0.1, 0.6);
		for (let k = 0; k < 4; k++) {
			const a = (k / 4) * TAU + since / 900;
			pen.stroke(
				boltPath(
					offset(at, Math.cos(a) * 0.42, -0.5, Math.sin(a) * 0.42),
					offset(at, Math.cos(a + 1.1) * 0.36, 0.45, Math.sin(a + 1.1) * 0.36),
					seed + 300 + k,
					5,
					0.1,
				),
				0.03,
				0.03,
				VOLT_PALE,
				0.75 * left,
			);
		}
	}
	for (let i = 0; i < steps; i += 2) {
		const at = trunk[i];
		pen.ground([at[0], 0, at[2]], 0, 0.5, VOLT, 0.2 * fade * (i < cut ? 1 : 0));
	}
}

// Cone de frio ---------------------------------------------------------------
const CONE_HALF = 0.46;
/** Prisma de gelo em pé, com um lado claro e outro na sombra. */
function crystal(
	pen: FxPen,
	base: FxPoint,
	lean: number,
	tilt: number,
	height: number,
	width: number,
	alpha: number,
	turn: number,
) {
	const sides = 4;
	const belt = (high: number, wide: number) =>
		Array.from({ length: sides }, (_, i): FxPoint => {
			const a = turn + (i / sides) * TAU;
			return offset(
				base,
				Math.cos(lean) * height * tilt * high + Math.cos(a) * width * wide,
				height * high,
				Math.sin(lean) * height * tilt * high + Math.sin(a) * width * wide,
			);
		});
	const foot = belt(0, 0.8);
	const waist = belt(0.62, 1);
	const tip = polar(base, lean, height * tilt, height);
	for (let i = 0; i < sides; i++) {
		const next = (i + 1) % sides;
		const lit = 0.5 + 0.5 * Math.cos(turn + ((i + 0.5) / sides) * TAU - 2.2);
		const tint: FxColor = [
			mix(0.2, 0.86, lit),
			mix(0.46, 0.96, lit),
			mix(0.74, 1, lit),
		];
		pen.face(
			[foot[i], foot[next], waist[next], waist[i]],
			tint,
			alpha * 0.8,
			0.35,
		);
		pen.face([waist[i], waist[next], tip], tint, alpha * 0.92, 0.9);
	}
}

function coneOfCold(pen: FxPen, scene: FxScene, time: number) {
	const { origin, seed } = scene;
	const angle = heading(origin, aimOf(scene));
	const reach = coneReach(scene);
	const ground = floor(origin);
	const leave = 1 - smooth(span(time, 2050, 2750));
	// O fôlego é puxado para as mãos antes de sair.
	for (let i = 0; i < 12; i++) {
		const t = span(time, i * 8, 190 + i * 8);
		if (t <= 0 || t >= 1) continue;
		const a = angle + Math.PI + signed(seed, i, 40) * 1.7;
		const r = mix(0.95, 0.1, smooth(t));
		pen.stroke(
			[polar(origin, a, r + 0.22), polar(origin, a, r)],
			0.008,
			0.05,
			ICE,
			0.85 * envelope(t, 0.3, 0.2),
		);
	}
	pen.blob(
		origin,
		0.45,
		FROST,
		0.7 * envelope(span(time, 0, 900), 0.2, 0.5),
		"soft",
	);
	// Placas de geada no chão, soltas: nada de um setor de borda dura.
	for (let i = 0; i < 18; i++) {
		const depth = Math.sqrt((i + 2.6) / 20);
		const lane = signed(seed, i, 50) * CONE_HALF * 0.82;
		const grown = easeOut(span(time, 160 + depth * 640, 560 + depth * 760));
		pen.ground(
			polar(ground, angle + lane, reach * depth * 0.95),
			0,
			mix(0.4, 1.05, depth) * grown,
			FROST,
			0.3 * leave,
		);
	}
	// Frente da rajada: névoa rasteira empurrada em leque.
	for (let i = 0; i < 46; i++) {
		const lane = signed(seed, i) * CONE_HALF;
		const t = span(
			time,
			170 + noise(seed, i, 1) * 380,
			1000 + noise(seed, i, 1) * 700,
		);
		if (t <= 0 || t >= 1) continue;
		const far = reach * easeOut(t) * mix(0.7, 1.05, noise(seed, i, 2));
		pen.blob(
			polar(
				ground,
				angle + lane,
				far,
				mix(0.75, 0.22, t) + noise(seed, i, 3) * 0.3,
			),
			mix(0.2, 0.85, t),
			i % 3 ? ICE : FROST,
			0.5 * envelope(t, 0.1, 0.55),
			"mist",
			t,
			noise(seed, i, 4),
		);
	}
	// Agulhas de gelo riscam o ar na direção da rajada.
	for (let i = 0; i < 26; i++) {
		const lane = signed(seed, i, 10) * CONE_HALF * 0.95;
		const t = span(time, 150 + i * 20, 560 + i * 23);
		if (t <= 0 || t >= 1) continue;
		const needle = (k: number): FxPoint =>
			polar(ground, angle + lane, reach * k, mix(origin[1], 0.35, k));
		pen.stroke(
			[needle(Math.max(0, t - 0.12)), needle(t)],
			0.008,
			0.05,
			ICE,
			0.95 * envelope(t, 0.1, 0.25),
		);
	}
	// Cristais em touceiras: poucos e baixos perto da mão, uma onda alta no fim.
	const rows = 5;
	for (let row = 0; row < rows; row++) {
		const depth = (row + 1.25) / (rows + 0.25);
		const clumps = 1 + row;
		for (let c = 0; c < clumps; c++) {
			const id = row * 8 + c;
			const lane =
				((c + 0.5) / clumps - 0.5) * 2 * CONE_HALF * 0.92 +
				signed(seed, id, 20) * 0.06;
			const middle = polar(
				ground,
				angle + lane,
				reach * (depth - noise(seed, id, 21) * 0.1),
			);
			const shards = row < 2 ? 2 : 3;
			for (let i = 0; i < shards; i++) {
				const wait = 160 + depth * 620 + i * 45;
				const grown = easeOut(span(time, wait, wait + 260));
				if (grown <= 0) continue;
				const around = (i / shards) * TAU + noise(seed, id, 22) * TAU;
				// Um cristal central mais alto, os outros caídos em volta dele.
				const tall =
					mix(0.34, 1.15, depth ** 1.5) *
					(i ? mix(0.4, 0.68, noise(seed, id * 4 + i, 23)) : 1) *
					grown;
				crystal(
					pen,
					i ? polar(middle, around, 0.17 + depth * 0.1, 0.01) : middle,
					i ? around : angle + lane,
					i ? 0.55 : 0.22,
					tall * mix(0.35, 1, leave),
					mix(0.08, 0.17, depth) * (i ? 0.75 : 1) * grown,
					leave,
					noise(seed, id * 4 + i, 24) * TAU,
				);
			}
		}
	}
}

// Cura -----------------------------------------------------------------------
/** Cruz pequena que sobe: o sinal de cura que toda mesa reconhece. */
function mend(
	pen: FxPen,
	at: FxPoint,
	size: number,
	color: FxColor,
	alpha: number,
) {
	pen.stroke(
		[offset(at, -size, 0, 0), offset(at, size, 0, 0)],
		size * 0.42,
		size * 0.42,
		color,
		alpha,
	);
	pen.stroke(
		[offset(at, 0, -size, 0), offset(at, 0, size, 0)],
		size * 0.42,
		size * 0.42,
		color,
		alpha,
	);
}

function cureWounds(pen: FxPen, scene: FxScene, time: number) {
	const { seed } = scene;
	const at = scene.targets[0] ?? scene.origin;
	const ground = floor(at);
	// Primeiro a luz vem de fora e se recolhe no corpo.
	for (let i = 0; i < 26; i++) {
		const t = span(time, i * 16, 620 + i * 16);
		if (t <= 0 || t >= 1) continue;
		// Passo de 11 em 26: a roda inteira começa junta, sem varrer um lado só.
		const a0 = (((i * 11) % 26) / 26) * TAU;
		const path = (k: number): FxPoint => {
			const r = mix(1.5, 0.12, smooth(k));
			const a = a0 + k * 2.4;
			return offset(
				ground,
				Math.cos(a) * r,
				mix(0.08, 0.75, smooth(k)),
				Math.sin(a) * r,
			);
		};
		const trail = [0, 1, 2, 3, 4].map((k) => path(Math.max(0, t - k * 0.045)));
		pen.stroke(
			trail,
			0.055,
			0.008,
			i % 3 ? VITAL : GOLD,
			0.85 * envelope(t, 0.15, 0.12),
		);
	}
	const warm = envelope(span(time, 420, 2100), 0.28, 0.6);
	pen.blob(offset(at, 0, 0.05, 0), 0.95, VITAL, 0.36 * warm, "soft");
	pen.blob(offset(at, 0, 0.1, 0), 0.45, GOLD, 0.6 * warm, "soft");
	pen.ground(ground, 0.62, 0.7, GOLD, 0.7 * warm);
	// Duas fitas sobem em volta de quem foi tocado.
	const rise = span(time, 560, 1750);
	if (rise > 0 && rise < 1)
		for (const side of [0, Math.PI]) {
			const ribbon: FxPoint[] = [];
			for (let k = 0; k <= 18; k++) {
				const u = Math.max(0, smooth(rise) * 1.35 - k * 0.026);
				const a = side + u * 8.5;
				ribbon.push(
					offset(ground, Math.cos(a) * 0.56, u * 1.5, Math.sin(a) * 0.56),
				);
			}
			pen.stroke(
				ribbon,
				0.1,
				0.012,
				side ? GOLD : VITAL,
				0.9 * envelope(rise, 0.15, 0.35),
			);
		}
	for (let i = 0; i < 5; i++) {
		const t = span(time, 780 + i * 130, 1650 + i * 130);
		if (t <= 0 || t >= 1) continue;
		const a = (i / 5) * TAU + noise(seed, i, 9);
		mend(
			pen,
			offset(ground, Math.cos(a) * 0.44, 0.55 + t * 1.15, Math.sin(a) * 0.44),
			0.17,
			i % 2 ? GOLD : VITAL,
			0.95 * envelope(t, 0.2, 0.4),
		);
	}
}

const MASS_WAVE = 900;
function massCure(pen: FxPen, scene: FxScene, time: number) {
	const { seed } = scene;
	const blessed = scene.targets.length ? scene.targets : [scene.origin];
	const middle = floor(center(blessed));
	const reach =
		Math.max(1.8, ...blessed.map((at) => groundDistance(middle, at))) + 0.7;
	const wave = easeOut(span(time, 120, 120 + MASS_WAVE));
	const fade = 1 - smooth(span(time, 700, 1500));
	// A flor de luz no centro e a onda que sai dela.
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * TAU;
		const open = easeOut(span(time, 0, 520));
		const tip = (k: number, lift: number): FxPoint =>
			offset(
				middle,
				Math.cos(a + k * 0.5) * k * 1.25 * open,
				lift,
				Math.sin(a + k * 0.5) * k * 1.25 * open,
			);
		pen.stroke(
			[tip(0.1, 0.1), tip(0.4, 0.24), tip(0.75, 0.2), tip(1, 0.05)],
			0.14,
			0.01,
			i % 2 ? GOLD : VITAL,
			0.75 * envelope(span(time, 0, 1500), 0.2, 0.5),
		);
	}
	// A onda é uma roda de folhas deitadas que se afasta, não um limite no chão.
	const leaves = 18;
	for (let i = 0; i < leaves; i++) {
		const a = (i / leaves) * TAU + wave * 0.9;
		const r = reach * wave * (i % 2 ? 0.86 : 1.02);
		if (r < 0.3) continue;
		const at = polar(middle, a, r, 0.12 + 0.22 * Math.sin(wave * Math.PI));
		const size = 0.16 + wave * 0.16;
		taper(
			pen,
			[-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) =>
				polar(
					polar(at, a + 0.9, k * size),
					a + 0.9 + Math.PI / 2,
					k * k * 0.07,
				),
			),
			0.14,
			i % 2 ? GOLD : VITAL,
			0.95 * fade,
		);
	}
	for (const [i, at] of blessed.entries()) {
		const ground = floor(at);
		const distance = groundDistance(middle, ground);
		// O pulso de cada beneficiário começa quando a onda chega nele.
		const start =
			200 + MASS_WAVE * (1 - (1 - Math.min(1, distance / reach)) ** (1 / 3));
		const t = span(time, start, start + 1500);
		if (t <= 0 || t >= 1) continue;
		const live = envelope(t, 0.18, 0.5);
		pen.ground(
			ground,
			0.5 + easeOut(t) * 0.35,
			0.58 + easeOut(t) * 0.35,
			GOLD,
			0.85 * live,
		);
		pen.blob(offset(at, 0, 0.05, 0), 0.8, VITAL, 0.38 * live, "soft");
		for (let k = 0; k < 8; k++) {
			// Coluna de feixes: lê-se de longe quantas pessoas foram alcançadas.
			const a = (k / 8) * TAU;
			const x = Math.cos(a) * 0.46;
			const z = Math.sin(a) * 0.46;
			const top =
				1.75 * easeOut(clamp01(t * 2.2)) * mix(0.65, 1, noise(seed, k, i));
			pen.stroke(
				[offset(ground, x, top, z), offset(ground, x, 0.03, z)],
				0.015,
				0.085,
				k % 2 ? VITAL : GOLD,
				0.62 * live,
			);
		}
		mend(pen, offset(ground, 0, 1.35 + t * 0.6, 0), 0.22, GOLD, 0.95 * live);
	}
}

// Passo nebuloso -------------------------------------------------------------
const VANISH = 900;
function mistAt(
	pen: FxPen,
	ground: FxPoint,
	seed: number,
	t: number,
	arriving: boolean,
) {
	if (t <= 0 || t >= 1) return;
	// Na saída a névoa se fecha e sobe. Na chegada ela se abre e assenta.
	const flow = arriving ? 1 - t : t;
	for (let i = 0; i < 34; i++) {
		const a = noise(seed, i) * TAU + flow * (2.2 + noise(seed, i, 1) * 1.8);
		const r = mix(1.05, 0.22, smooth(flow)) * mix(0.35, 1, noise(seed, i, 2));
		pen.blob(
			offset(
				ground,
				Math.cos(a) * r,
				0.1 + noise(seed, i, 3) * mix(0.55, 1.75, flow),
				Math.sin(a) * r,
			),
			mix(0.36, 0.52, noise(seed, i, 4)),
			i % 3 ? SILVER : SILVER_DIM,
			0.42 * envelope(t, 0.25, 0.45),
			"mist",
			t * 0.75,
			noise(seed, i, 5),
		);
	}
	// Três véus enrolam o corpo e sobem com ele: é a névoa que leva a pessoa,
	// sem rastro entre os dois pontos.
	for (let k = 0; k < 3; k++) {
		const veil = Array.from({ length: 22 }, (_, i): FxPoint => {
			const u = i / 21;
			const a = (k / 3) * TAU + flow * 5.2 + u * 3.6;
			const r = mix(0.95, 0.2, smooth(flow)) * mix(1, 0.45, u);
			return offset(
				ground,
				Math.cos(a) * r,
				0.08 + u * mix(0.45, 1.9, flow),
				Math.sin(a) * r,
			);
		});
		pen.stroke(
			veil,
			0.17,
			0.01,
			k ? SILVER : SILVER_DIM,
			0.62 * envelope(t, 0.2, 0.4),
		);
	}
	for (let i = 0; i < 14; i++) {
		const rise = clamp01(flow * 1.5 - noise(seed, i, 12) * 0.5);
		const a = noise(seed, i, 13) * TAU;
		pen.blob(
			offset(
				ground,
				Math.cos(a) * 0.34,
				0.2 + rise * 2 + noise(seed, i, 14) * 0.5,
				Math.sin(a) * 0.34,
			),
			0.07,
			SILVER,
			0.8 * envelope(t, 0.15, 0.35),
			"spark",
		);
	}
	pen.ground(
		ground,
		0.55 + flow * 0.4,
		0.62 + flow * 0.4,
		SILVER,
		0.5 * envelope(t, 0.2, 0.5),
	);
}
function mistyStep(pen: FxPen, scene: FxScene, time: number) {
	mistAt(pen, floor(scene.origin), scene.seed, span(time, 0, VANISH), false);
	if (scene.destination)
		mistAt(
			pen,
			floor(scene.destination),
			scene.seed + 9,
			span(time, VANISH * 0.72, VANISH * 1.85),
			true,
		);
}

// Escudo ---------------------------------------------------------------------
const PLATES = (() => {
	const cells: { x: number; y: number; far: number }[] = [];
	for (let q = -4; q <= 4; q++)
		for (let r = -5; r <= 5; r++) {
			const x = q * 0.866;
			const y = r + q / 2;
			// Broquel largo: abraça meio corpo e continua legível visto de lado.
			if ((x / 3.7) ** 2 + (y / 2.3) ** 2 > 1) continue;
			cells.push({ x, y, far: Math.hypot(x, y) });
		}
	return cells;
})();
function shield(pen: FxPen, scene: FxScene, time: number) {
	const body = scene.origin;
	// Fica entre quem se protege e a ameaça. Sem ameaça escolhida, de frente.
	const threat = scene.targets[0];
	const facing = threat ? heading(body, threat) : Math.PI / 2;
	const cell = 0.335;
	const place = (x: number, y: number): FxPoint => {
		// Placas numa casca curva em volta do corpo.
		const turn = facing + x * 1.1;
		const high = y * 0.97;
		const r = 0.95 * Math.cos(high * 0.75);
		return [
			body[0] + Math.cos(turn) * r,
			Math.max(0.04, 0.78 + high),
			body[2] + Math.sin(turn) * r,
		];
	};
	const sweep = span(time, 520, 1250);
	for (const { x, y, far } of PLATES) {
		const grow = easeOut(span(time, far * 110, far * 110 + 260));
		const gone = smooth(span(time, 1650 + far * 130, 1980 + far * 130));
		const live = grow * (1 - gone);
		if (live <= 0) continue;
		const ring = Array.from({ length: 6 }, (_, i) => {
			const a = (i / 6) * TAU;
			return place(
				x * cell + Math.cos(a) * cell * 0.53 * grow,
				y * cell + Math.sin(a) * cell * 0.53 * grow,
			);
		});
		// Uma ondulação única mostra que o campo está ativo.
		const glint = Math.max(0, 1 - Math.abs(sweep * 3.4 - 0.4 - far) * 1.6);
		pen.face(ring, AEGIS, (0.2 + glint * 0.26) * live, 1);
		pen.stroke(
			[...ring, ring[0]],
			0.03,
			0.03,
			glint > 0.4 ? ICE : AEGIS,
			(0.8 + glint * 0.2) * live,
		);
	}
	const hold = envelope(span(time, 0, 2300), 0.12, 0.2);
	pen.ground(floor(body), 0.82, 0.9, AEGIS, 0.7 * hold, {
		angle: facing,
		spread: 1.3,
	});
}

export const OWN_FX: Record<SpellDirectionId, SpellFx> = {
	fireball: {
		label: "Bola de fogo",
		family: "burst",
		form: "conta de fogo que vira cúpula de chamas",
		trajectory: "arco baixo com cauda de brasas",
		impact: "explosão volumosa e fumaça",
		persistence: "fuligem e brasas breves no chão",
		duration: (scene) => fireballHit(scene) + 2500,
		still: (scene) => fireballHit(scene) + 330,
		draw: fireball,
	},
	"magic-missile": {
		label: "Mísseis mágicos",
		family: "volley",
		form: "dardos facetados",
		trajectory: "curvas separadas que fecham em cada alvo",
		impact: "um estalo em estrela por dardo",
		persistence: "nenhuma",
		duration: (scene) =>
			140 + (dartsOf(scene).length - 1) * DART_GAP + DART_FLIGHT + 440,
		still: (scene) => 140 + ((dartsOf(scene).length - 1) * DART_GAP) / 2 + 400,
		draw: magicMissile,
	},
	"lightning-bolt": {
		label: "Relâmpago",
		family: "beam",
		form: "traço quebrado com ramificações",
		trajectory: "linha reta instantânea que atravessa o alvo",
		impact: "arcos curtos presos ao corpo",
		persistence: "traço que apaga sem piscar",
		duration: () => STRIKE + 1500,
		still: () => STRIKE + 190,
		draw: lightning,
	},
	"cone-of-cold": {
		label: "Cone de frio",
		family: "cone",
		form: "touceiras de cristais que crescem com a distância",
		trajectory: "frente que avança a partir das mãos",
		impact: "cristais brotam conforme a frente passa",
		persistence: "gelo de pé até se recolher",
		duration: () => 2750,
		still: () => 1250,
		draw: coneOfCold,
	},
	"cure-wounds": {
		label: "Curar ferimentos",
		family: "heal",
		form: "luz em espiral e fitas",
		trajectory: "de fora para dentro do alvo",
		impact: "calor concentrado num corpo só",
		persistence: "cruzes que sobem e somem",
		duration: () => 2250,
		still: () => 1180,
		draw: cureWounds,
	},
	"mass-cure": {
		label: "Cura coletiva",
		family: "heal",
		form: "flor central e colunas de luz",
		trajectory: "onda que sai do meio do grupo",
		impact: "um pulso por beneficiário, quando a onda chega",
		persistence: "colunas que se apagam uma a uma",
		duration: () => 200 + MASS_WAVE + 1500,
		still: () => 1150,
		draw: massCure,
	},
	"misty-step": {
		label: "Passo nebuloso",
		family: "teleport",
		form: "silhueta em tiras dentro de névoa",
		trajectory: "nenhuma: some de um ponto e surge no outro",
		impact: "névoa que se abre no destino já validado",
		persistence: "nenhuma",
		duration: (scene) => VANISH * (scene.destination ? 1.85 : 1),
		still: (scene) => VANISH * (scene.destination ? 0.86 : 0.45),
		draw: mistyStep,
	},
	shield: {
		label: "Escudo",
		family: "ward",
		form: "placas hexagonais em casca curva",
		trajectory: "nenhuma: surge diante de quem se protege",
		impact: "ondulação única pelas placas",
		persistence: "fica de pé e se desfaz do centro para fora",
		duration: () => 2400,
		still: () => 900,
		draw: shield,
	},
	...ATTACK_FX,
	...FIELD_FX,
	...AID_FX,
};
