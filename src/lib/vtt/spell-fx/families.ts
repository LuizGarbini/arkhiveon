/**
 * Um desenho por família, usado por magias que ainda não têm direção própria.
 * O elemento só muda a cor, e por isso o relatório não conta como própria.
 */
import {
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
import {
	aimOf,
	arc,
	coneReach,
	dartsOf,
	floor,
	polar,
	struck,
	taper,
} from "./scene";
import type {
	FxColor,
	FxPen,
	FxPoint,
	FxScene,
	SpellFamily,
	SpellFx,
	SpellTone,
} from "./types";

const TONES: Record<SpellTone, readonly [strong: FxColor, pale: FxColor]> = {
	arcane: [
		[0.55, 0.5, 1],
		[0.87, 0.85, 1],
	],
	fire: [
		[1, 0.48, 0.14],
		[1, 0.82, 0.5],
	],
	cold: [
		[0.45, 0.78, 1],
		[0.85, 0.96, 1],
	],
	lightning: [
		[0.4, 0.6, 1],
		[0.88, 0.94, 1],
	],
	acid: [
		[0.62, 0.9, 0.2],
		[0.9, 1, 0.6],
	],
	poison: [
		[0.35, 0.75, 0.3],
		[0.75, 0.95, 0.6],
	],
	radiant: [
		[1, 0.8, 0.35],
		[1, 0.96, 0.8],
	],
	necrotic: [
		[0.5, 0.28, 0.62],
		[0.78, 0.66, 0.85],
	],
	nature: [
		[0.42, 0.78, 0.36],
		[0.8, 0.95, 0.62],
	],
};
const colors = (scene: FxScene) => TONES[scene.tone ?? "arcane"];

function beam(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const { origin } = scene;
	const target = aimOf(scene);
	const angle = heading(origin, target);
	const distance = groundDistance(origin, target) + 1.4;
	const grow = easeOut(span(time, 160, 420));
	const close = 1 - smooth(span(time, 900, 1350));
	const at = (k: number, side = 0, high = 0): FxPoint => [
		origin[0] + Math.cos(angle) * distance * k - Math.sin(angle) * side,
		mix(origin[1], 0.6, k) + high,
		origin[2] + Math.sin(angle) * distance * k + Math.cos(angle) * side,
	];
	pen.blob(origin, 0.45, strong, 0.6 * span(time, 0, 160) * close, "soft");
	if (grow <= 0) return;
	// Feixe contínuo e liso: duas ondas se cruzam em volta do núcleo.
	pen.stroke(
		[at(0), at(grow)],
		0.42 * close,
		0.42 * close,
		strong,
		0.3 * close,
	);
	pen.stroke([at(0), at(grow)], 0.13 * close, 0.13 * close, pale, 0.95 * close);
	for (const side of [0, Math.PI]) {
		const coil = Array.from({ length: 40 }, (_, i) => {
			const k = (i / 39) * grow;
			const turn = side + k * distance * 3.2 - time / 130;
			return at(k, Math.sin(turn) * 0.17, Math.cos(turn) * 0.17);
		});
		pen.stroke(coil, 0.04, 0.04, strong, 0.85 * close);
	}
}

function burst(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const { origin, seed } = scene;
	const target = aimOf(scene);
	const hit = 520;
	if (time < hit) {
		const t = span(time, 120, hit);
		const head = offset(
			lerp(origin, target, t),
			0,
			Math.sin(Math.PI * t) * 0.4,
			0,
		);
		pen.blob(head, 0.36, strong, 0.8, "soft");
		pen.blob(head, 0.13, pale, 1, "soft");
		return;
	}
	const t = span(time, hit, hit + 900);
	const open = easeOut(t);
	const fade = 1 - smooth(t);
	const ground = floor(target);
	// Anéis e estilhaços retos. A cúpula de chamas é só da bola de fogo.
	for (const lag of [0, 0.16])
		pen.ground(
			ground,
			Math.max(0, 1.9 * easeOut(Math.max(0, t - lag)) - 0.16),
			1.9 * easeOut(Math.max(0, t - lag)),
			lag ? strong : pale,
			0.7 * fade,
		);
	pen.blob(target, 0.5 + open * 0.8, strong, 0.5 * fade, "soft");
	for (let i = 0; i < 26; i++) {
		const a = (i / 26) * TAU + noise(seed, i) * 0.2;
		const far = mix(1.1, 2, noise(seed, i, 1)) * open;
		const high =
			0.5 + noise(seed, i, 2) * 0.8 * Math.sin(Math.PI * Math.min(1, open));
		const tip = (k: number): FxPoint =>
			offset(ground, Math.cos(a) * k, high * (k / 2) + 0.3, Math.sin(a) * k);
		pen.stroke(
			[tip(Math.max(0, far - 0.4 * fade)), tip(far)],
			0.01,
			0.05,
			i % 2 ? pale : strong,
			0.9 * fade,
		);
	}
}

function volley(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	for (const { target, start } of dartsOf(scene)) {
		// Riscos retos e quase juntos, sem a curva dos mísseis mágicos.
		const t = span(time, start, start + 360);
		if (t > 0 && t < 1)
			pen.stroke(
				[
					lerp(scene.origin, target, Math.max(0, t - 0.22)),
					lerp(scene.origin, target, t),
				],
				0.02,
				0.12,
				pale,
				0.95,
			);
		const hit = span(time, start + 360, start + 760);
		if (hit > 0 && hit < 1) {
			pen.ground(floor(target), hit * 0.6, hit * 0.6 + 0.08, strong, 1 - hit);
			pen.blob(target, 0.3 + hit * 0.3, strong, 0.7 * (1 - hit), "soft");
		}
	}
}

function cone(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const { origin, seed } = scene;
	const angle = heading(origin, aimOf(scene));
	const reach = coneReach(scene);
	const ground = floor(origin);
	const half = 0.46;
	const fade = 1 - smooth(span(time, 800, 1350));
	pen.ground(
		ground,
		0.3,
		Math.max(0.31, reach * easeOut(span(time, 60, 700))),
		strong,
		0.28 * fade,
		{
			angle,
			spread: half,
		},
	);
	// Arcos sucessivos varrem o leque.
	for (let i = 0; i < 4; i++) {
		const t = span(time, 60 + i * 150, 760 + i * 150);
		if (t <= 0 || t >= 1) continue;
		const far = reach * easeOut(t);
		pen.ground(
			ground,
			Math.max(0, far - 0.2),
			far,
			pale,
			0.75 * envelope(t, 0.1, 0.5),
			{
				angle,
				spread: half,
			},
		);
	}
	for (let i = 0; i < 40; i++) {
		const t = span(time, 60 + i * 16, 560 + i * 18);
		if (t <= 0 || t >= 1) continue;
		const lane = angle + signed(seed, i) * half;
		const at = (k: number): FxPoint =>
			offset(
				ground,
				Math.cos(lane) * reach * k,
				mix(0.8, 0.35, k),
				Math.sin(lane) * reach * k,
			);
		pen.stroke(
			[at(Math.max(0, t - 0.16)), at(t)],
			0.01,
			0.06,
			i % 2 ? pale : strong,
			0.8 * envelope(t, 0.1, 0.4),
		);
	}
}

function heal(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors({
		...scene,
		tone: scene.tone === "arcane" ? "radiant" : scene.tone,
	});
	for (const target of scene.targets.length ? scene.targets : [scene.origin]) {
		const ground = floor(target);
		// Anéis sobem pelo corpo como uma respiração.
		for (let i = 0; i < 4; i++) {
			const t = span(time, i * 260, 900 + i * 260);
			if (t <= 0 || t >= 1) continue;
			const ring = Array.from({ length: 25 }, (_, k): FxPoint => {
				const a = (k / 24) * TAU;
				const r = 0.62 - t * 0.12;
				return offset(ground, Math.cos(a) * r, 0.05 + t * 1.4, Math.sin(a) * r);
			});
			pen.stroke(
				ring,
				0.06,
				0.06,
				i % 2 ? pale : strong,
				0.9 * envelope(t, 0.15, 0.45),
			);
		}
		pen.blob(
			target,
			0.8,
			strong,
			0.3 * envelope(span(time, 0, 1700), 0.3, 0.5),
			"soft",
		);
	}
}

function teleport(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const gate = (ground: FxPoint, t: number) => {
		if (t <= 0 || t >= 1) return;
		// Um portal estreito: o círculo fecha enquanto o feixe sobe.
		const shut = Math.sin(Math.PI * t);
		pen.ground(ground, 0.72 * shut, 0.72 * shut + 0.07, pale, 0.9 * shut);
		for (let i = 0; i < 10; i++) {
			const a = (i / 10) * TAU + t * 1.5;
			const foot = offset(
				ground,
				Math.cos(a) * 0.6 * shut,
				0.02,
				Math.sin(a) * 0.6 * shut,
			);
			pen.stroke(
				[foot, offset(foot, 0, 1.9 * shut, 0)],
				0.05,
				0.005,
				i % 2 ? pale : strong,
				0.75 * shut,
			);
		}
	};
	gate(floor(scene.origin), span(time, 0, 800));
	if (scene.destination) gate(floor(scene.destination), span(time, 560, 1400));
}

function ward(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	for (const target of scene.targets.length ? scene.targets : [scene.origin]) {
		const ground = floor(target);
		const live = envelope(span(time, 0, 2000), 0.16, 0.25);
		// Seis lâminas em volta do corpo inteiro, abertas por cima.
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * TAU + time / 2600;
			const b = a + TAU / 7.5;
			const foot = (angle: number, y: number): FxPoint =>
				offset(ground, Math.cos(angle) * 0.72, y, Math.sin(angle) * 0.72);
			const top = 1.25 * easeOut(span(time, i * 60, 380 + i * 60));
			pen.face(
				[foot(a, 0.04), foot(b, 0.04), foot(b, top), foot(a, top)],
				strong,
				0.2 * live,
				0.9,
			);
			pen.stroke([foot(a, top), foot(b, top)], 0.035, 0.035, pale, 0.85 * live);
		}
		pen.ground(ground, 0.74, 0.8, pale, 0.8 * live);
	}
}

function field(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const { seed } = scene;
	const ground = floor(aimOf(scene));
	const reach = 1.9 * easeOut(span(time, 0, 600));
	const live = envelope(span(time, 0, 4200), 0.12, 0.18);
	// Começo, manutenção e fim visíveis. O limite fica parado no chão.
	pen.ground(ground, 0, reach, strong, 0.2 * live);
	pen.ground(ground, Math.max(0, reach - 0.07), reach, pale, 0.85 * live);
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * TAU + time / 5200;
		const at = (r: number): FxPoint =>
			offset(ground, Math.cos(a) * r, 0.04, Math.sin(a) * r);
		pen.stroke(
			[at(reach * 0.84), at(reach * 0.95)],
			0.05,
			0.05,
			pale,
			0.8 * live,
		);
	}
	for (let i = 0; i < 22; i++) {
		const cycle = 1800 + noise(seed, i) * 1200;
		const t = ((time + noise(seed, i, 1) * cycle) % cycle) / cycle;
		const a = noise(seed, i, 2) * TAU;
		const r = reach * Math.sqrt(noise(seed, i, 3)) * 0.9;
		pen.blob(
			offset(ground, Math.cos(a) * r, 0.08 + t * 0.7, Math.sin(a) * r),
			0.06,
			pale,
			0.8 * envelope(t, 0.25, 0.4) * live,
			"spark",
		);
	}
}

/** Um golpe só: lança curta que voa reta e espirra para a frente. */
function bolt(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const { origin, seed } = scene;
	const target = aimOf(scene);
	const angle = heading(origin, target);
	const t = span(time, 160, 430);
	if (time < 200) {
		const draw = span(time, 0, 160);
		pen.blob(
			origin,
			0.42 * draw,
			strong,
			0.7 * envelope(span(time, 0, 200), 0.5, 0.2),
			"soft",
		);
	}
	if (t > 0 && t < 1) {
		const body = [0, 0.25, 0.5, 0.75, 1].map((k) =>
			lerp(origin, target, Math.max(0, t - 0.3 * (1 - k))),
		);
		taper(pen, body, 0.34, strong, 0.7, false, 0.75);
		taper(pen, body, 0.13, pale, 1, false, 0.75);
	}
	const since = time - 430;
	if (since < 0) return;
	const hit = span(since, 0, 620);
	const fade = 1 - smooth(hit);
	pen.blob(target, 0.3 + easeOut(hit) * 0.3, strong, 0.8 * fade, "soft");
	// Respingo em leque, na direção do golpe.
	for (let i = 0; i < 9; i++) {
		const a = angle + signed(seed, i) * 0.8;
		const far = easeOut(hit) * mix(0.5, 1.15, noise(seed, i, 1));
		taper(
			pen,
			[0.35, 0.6, 1].map((k) =>
				polar(
					target,
					a,
					far * k,
					Math.sin(k * Math.PI) * 0.18 - 0.35 * hit * k,
				),
			),
			0.09,
			i % 2 ? pale : strong,
			0.95 * fade,
		);
	}
}

/** Painéis que sobem do chão, atravessados no caminho. */
function wall(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const { origin, seed } = scene;
	const ground = floor(aimOf(scene));
	const across = heading(origin, ground) + Math.PI / 2;
	const slabs = 7;
	const wide = 0.66;
	const gone = smooth(span(time, 2700, 3250));
	const base = (k: number): FxPoint => polar(ground, across, k);
	const run = easeOut(span(time, 0, 420));
	const half = (slabs * wide) / 2;
	pen.stroke(
		[base(-half * run), base(half * run)],
		0.08,
		0.08,
		pale,
		0.8 * (1 - gone),
	);
	for (let i = 0; i < slabs; i++) {
		const from = Math.abs(i - (slabs - 1) / 2) * 90 + 160;
		const up = easeOut(span(time, from, from + 380)) * (1 - gone);
		if (up <= 0.01) continue;
		const left = (i - slabs / 2) * wide;
		const high = mix(1.05, 1.5, noise(seed, i)) * up;
		const slope = signed(seed, i, 1) * 0.14 * up;
		// Dobrada como biombo: tem largura até quando é vista de ponta.
		const fold = (k: number) => (k % 2 ? 0.26 : -0.26);
		const ahead = across - Math.PI / 2;
		const a = polar(base(left), ahead, fold(i));
		const b = polar(base(left + wide), ahead, fold(i + 1));
		const top = [
			offset(a, 0, high - slope, 0),
			offset(b, 0, high + slope, 0),
		] as const;
		pen.face([a, b, top[1], top[0]], i % 2 ? strong : pale, 0.5, 0.5);
		pen.stroke([a, top[0], top[1], b], 0.04, 0.04, pale, 0.8);
	}
}

/** Um sinal no chão se abre e fios tecem um casulo, que se desfaz em volta. */
function summon(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const ground = floor(aimOf(scene));
	const leave = 1 - smooth(span(time, 1750, 2300));
	const trace = smooth(span(time, 0, 620));
	const turn = time / 2400;
	pen.stroke(
		arc(ground, 1.05, 0.03, 30, turn, turn + TAU * trace),
		0.05,
		0.05,
		pale,
		0.85 * leave,
	);
	for (let i = 0; i < 3; i++) {
		const side = span(time, 160 + i * 130, 420 + i * 130);
		if (side <= 0) continue;
		const a = polar(ground, turn + (i / 3) * TAU, 1.05, 0.03);
		const b = polar(ground, turn + ((i + 1) / 3) * TAU, 1.05, 0.03);
		pen.stroke([a, lerp(a, b, side)], 0.045, 0.045, strong, 0.85 * leave);
	}
	const weave = smooth(span(time, 560, 1250));
	const burst = easeOut(span(time, 1350, 1900));
	if (weave <= 0 || burst >= 1) return;
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * TAU + turn;
		pen.stroke(
			Array.from({ length: 10 }, (_, p) => {
				const k = (p / 9) * weave;
				return polar(
					ground,
					a + k * 2.2,
					Math.sin(k * Math.PI) * 0.52 + 0.04 + burst * (0.3 + k * 0.9),
					k * 1.7 * (1 - burst * 0.4),
				);
			}),
			0.06,
			0.02,
			i % 2 ? pale : strong,
			0.9 * (1 - burst),
		);
	}
	pen.blob(
		offset(ground, 0, 0.7, 0),
		0.75 * weave + burst * 0.5,
		strong,
		0.5 * weave * (1 - burst),
		"soft",
	);
}

/** Divisas que sobem pelo corpo: força que entra. */
function boon(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const targets = scene.targets.length ? struck(scene) : [scene.origin];
	for (const [n, at] of targets.entries()) {
		const ground = floor(at);
		const clock = time - n * 50;
		for (let i = 0; i < 3; i++) {
			const t = span(clock, i * 230, 950 + i * 230);
			if (t <= 0 || t >= 1) continue;
			const live = envelope(t, 0.18, 0.4);
			const high = 0.1 + easeOut(t) * 1.25;
			// Meio de pé, meio deitada, como o olho da percepção: a divisa
			// aponta para cima tanto na mesa 3D quanto na planta.
			const mark = (x: number, up: number) =>
				offset(ground, x, high + up, 0.2 - up * 0.7);
			const wing = 0.62 - i * 0.07;
			for (const way of [-1, 1])
				pen.stroke(
					[mark(0, 0.2), mark(way * wing, -0.2)],
					0.16,
					0.05,
					i % 2 ? pale : strong,
					0.95 * live,
				);
		}
		const crown = span(clock, 700, 1500);
		pen.blob(
			offset(ground, 0, 0.7, 0),
			0.75,
			strong,
			0.4 * envelope(crown, 0.3, 0.6),
			"soft",
		);
	}
}

/** Uma espiral fecha sobre a cabeça e fios escorrem dela. */
function hex(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const { seed } = scene;
	for (const [n, at] of struck(scene).entries()) {
		const ground = floor(at);
		const clock = time - n * 50;
		const coil = smooth(span(clock, 0, 620));
		const leave = 1 - smooth(span(clock, 1350, 1850));
		if (coil <= 0 || leave <= 0) continue;
		const crown = offset(ground, 0, 1.45, 0);
		const spin = -clock / 520;
		pen.stroke(
			Array.from({ length: 26 }, (_, p) => {
				const k = (p / 25) * coil;
				return polar(
					crown,
					spin + k * TAU * 2.2,
					0.78 * (1 - k) + 0.03,
					-k * 0.16,
				);
			}),
			0.03,
			0.1,
			strong,
			0.95 * leave,
		);
		pen.blob(crown, 0.3 * coil, pale, 0.5 * leave, "soft");
		for (let i = 0; i < 7; i++) {
			const t = easeOut(span(clock, 420 + i * 55, 1000 + i * 55));
			if (t <= 0) continue;
			const a = (i / 7) * TAU + noise(seed, i, n);
			const r = mix(0.34, 0.56, noise(seed, i, n + 9));
			const drop = (k: number) =>
				polar(
					ground,
					a + Math.sin(k * 5 + clock / 240) * 0.1,
					r * (0.75 + k * 0.4),
					1.4 - k * t * 1.3,
				);
			pen.stroke(
				[0, 0.25, 0.5, 0.75, 1].map(drop),
				0.015,
				0.065,
				i % 2 ? pale : strong,
				0.85 * leave,
			);
		}
	}
}

/** Um olho se abre acima de quem conjura e a visão corre em volta. */
function sense(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const ground = floor(scene.origin);
	const open =
		smooth(span(time, 0, 420)) * (1 - smooth(span(time, 1350, 1700)));
	const live = envelope(span(time, 0, 1750), 0.1, 0.18);
	const heart = offset(ground, 0, 1.55, 0);
	const wide = 0.8;
	const lid = (way: number) =>
		Array.from({ length: 13 }, (_, p) => {
			const k = (p / 12) * 2 - 1;
			// Meio de pé, meio deitado: legível na mesa 3D e na planta.
			const rise = (1 - k * k) * 0.42 * open * way;
			return offset(heart, k * wide, rise * 0.8, -rise * 0.6);
		});
	for (const way of [1, -1]) taper(pen, lid(way), 0.11, pale, 0.95 * live);
	const look = Math.sin(time / 260) * 0.2;
	const iris = Array.from({ length: 17 }, (_, p) => {
		const a = (p / 16) * TAU;
		return offset(
			heart,
			look + Math.cos(a) * 0.25 * open,
			Math.sin(a) * 0.25 * 0.8 * open,
			-Math.sin(a) * 0.25 * 0.6 * open,
		);
	});
	pen.stroke(iris, 0.07, 0.07, strong, 0.95 * live);
	pen.blob(offset(heart, look, 0, 0), 0.14 * open, pale, live, "spark");
	for (let i = 0; i < 3; i++) {
		const t = span(time, 380 + i * 240, 1200 + i * 240);
		if (t <= 0 || t >= 1) continue;
		const r = 0.4 + easeOut(t) * 2.4;
		// Arcos soltos: um círculo inteiro pareceria o limite de uma área.
		for (let p = 0; p < 4; p++) {
			const a = (p / 4) * TAU + i * 0.5 + t * 0.4;
			taper(
				pen,
				arc(ground, r, 0.05, 8, a, a + 0.8),
				0.07,
				strong,
				0.75 * envelope(t, 0.1, 0.6),
			);
		}
	}
}

/** Lascas giram em volta do corpo, juntam-se e se abrem em outra forma. */
function shift(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = colors(scene);
	const { seed } = scene;
	const targets = scene.targets.length ? struck(scene) : [scene.origin];
	for (const [n, at] of targets.entries()) {
		const ground = floor(at);
		const clock = time - n * 50;
		const close = smooth(span(clock, 0, 760));
		const open = easeOut(span(clock, 820, 1400));
		const live = envelope(span(clock, 0, 1500), 0.12, 0.3);
		if (live <= 0) continue;
		const shards = targets.length > 4 ? 10 : 20;
		for (let i = 0; i < shards; i++) {
			const k = (i + 0.5) / shards;
			const a = k * TAU * 2 + close * 4.5 + (i % 2) * Math.PI;
			const r = mix(0.95, 0.4, close) + open * mix(0.4, 0.95, noise(seed, i));
			const high = 0.1 + k * 1.3 + open * 0.2;
			const size = mix(0.13, 0.22, noise(seed, i, 1));
			const middle = polar(ground, a, r, high);
			// Quadrada ao entrar, pontuda ao sair.
			const point = mix(1, 2.1, open);
			pen.face(
				[
					polar(middle, a + Math.PI / 2, size),
					offset(middle, 0, size * point, 0),
					polar(middle, a - Math.PI / 2, size),
					offset(middle, 0, -size, 0),
				],
				i % 2 ? pale : strong,
				0.75 * live,
				0.6,
			);
		}
		pen.blob(
			offset(ground, 0, 0.7, 0),
			0.8,
			pale,
			0.55 * envelope(span(clock, 620, 1150), 0.35, 0.5),
			"soft",
		);
	}
}

/** Pendência declarada: um orbe neutro, sem fingir identidade. */
function generic(pen: FxPen, scene: FxScene, time: number) {
	const [strong, pale] = TONES.arcane;
	const targets = scene.targets.length ? scene.targets : [scene.origin];
	for (const target of targets) {
		const t = scene.targets.length ? span(time, 100, 520) : 1;
		const head = lerp(scene.origin, target, smooth(t));
		const ring = span(time, 520, 1000);
		if (ring <= 0) {
			pen.blob(head, 0.38, strong, 0.6 * smooth(span(time, 0, 100)), "soft");
			pen.blob(head, 0.13, pale, 0.9 * smooth(span(time, 0, 100)), "soft");
		} else
			pen.ground(
				floor(target),
				ring * 0.7,
				ring * 0.7 + 0.06,
				strong,
				0.8 * (1 - ring),
			);
	}
}

const at = (ms: number) => () => ms;

export const FAMILY_FX: Record<SpellFamily, SpellFx> = {
	beam: {
		label: "Raio em linha",
		family: "beam",
		form: "feixe liso com duas ondas",
		trajectory: "linha reta contínua",
		impact: "atravessa",
		persistence: "fecha em silêncio",
		duration: at(1350),
		still: at(700),
		draw: beam,
	},
	burst: {
		label: "Projétil com explosão",
		family: "burst",
		form: "orbe que vira anéis e estilhaços",
		trajectory: "arco curto",
		impact: "dois anéis no chão",
		persistence: "nenhuma",
		duration: at(1450),
		still: at(760),
		draw: burst,
	},
	volley: {
		label: "Projéteis divididos",
		family: "volley",
		form: "riscos retos",
		trajectory: "um por alvo, em sequência",
		impact: "anel pequeno",
		persistence: "nenhuma",
		duration: (scene) => 140 + dartsOf(scene).length * 95 + 760,
		still: at(400),
		draw: volley,
	},
	cone: {
		label: "Cone",
		family: "cone",
		form: "arcos e riscos em leque",
		trajectory: "varredura a partir das mãos",
		impact: "ondas sucessivas",
		persistence: "nenhuma",
		duration: at(1400),
		still: at(560),
		draw: cone,
	},
	heal: {
		label: "Pulso de cura",
		family: "heal",
		form: "anéis que sobem",
		trajectory: "dos pés à cabeça",
		impact: "brilho no corpo",
		persistence: "nenhuma",
		duration: at(1700),
		still: at(760),
		draw: heal,
	},
	teleport: {
		label: "Teleporte",
		family: "teleport",
		form: "portal de feixes verticais",
		trajectory: "nenhuma",
		impact: "círculo que fecha",
		persistence: "nenhuma",
		duration: (scene) => (scene.destination ? 1400 : 800),
		still: (scene) => (scene.destination ? 680 : 400),
		draw: teleport,
	},
	ward: {
		label: "Proteção",
		family: "ward",
		form: "lâminas em volta do corpo",
		trajectory: "sobe do chão",
		impact: "fecha o círculo",
		persistence: "gira devagar e se apaga",
		duration: at(2000),
		still: at(900),
		draw: ward,
	},
	field: {
		label: "Área persistente",
		family: "field",
		form: "círculo com marcas no limite",
		trajectory: "abre a partir do centro",
		impact: "preenche o chão",
		persistence: "mantém o limite parado até encerrar",
		duration: at(4200),
		still: at(1800),
		draw: field,
	},
	bolt: {
		label: "Golpe à distância",
		family: "bolt",
		form: "lança curta",
		trajectory: "reta, de uma vez",
		impact: "respingo na direção do golpe",
		persistence: "nenhuma",
		duration: at(1050),
		still: at(560),
		draw: bolt,
	},
	wall: {
		label: "Muralha",
		family: "wall",
		form: "painéis em fila",
		trajectory: "sobem do chão, do meio para as pontas",
		impact: "atravessam o caminho",
		persistence: "ficam de pé até afundar",
		duration: at(3250),
		still: at(1400),
		draw: wall,
	},
	summon: {
		label: "Invocação",
		family: "summon",
		form: "sinal riscado e casulo de fios",
		trajectory: "os fios sobem tecendo",
		impact: "o casulo se abre",
		persistence: "o sinal demora a apagar",
		duration: at(2300),
		still: at(1150),
		draw: summon,
	},
	boon: {
		label: "Fortalecimento",
		family: "boon",
		form: "divisas em V",
		trajectory: "sobem pelo corpo",
		impact: "brilho no peito",
		persistence: "nenhuma",
		duration: (scene) => 1500 + (struck(scene).length - 1) * 50,
		still: at(720),
		draw: boon,
	},
	hex: {
		label: "Aflição",
		family: "hex",
		form: "espiral sobre a cabeça",
		trajectory: "fecha girando",
		impact: "fios escorrem pelo corpo",
		persistence: "os fios demoram a sumir",
		duration: (scene) => 1850 + (struck(scene).length - 1) * 50,
		still: at(1100),
		draw: hex,
	},
	sense: {
		label: "Percepção",
		family: "sense",
		form: "olho que se abre",
		trajectory: "olha para os lados",
		impact: "arcos soltos correm pelo chão",
		persistence: "o olho se fecha",
		duration: at(1750),
		still: at(800),
		draw: sense,
	},
	shift: {
		label: "Transformação",
		family: "shift",
		form: "lascas em volta do corpo",
		trajectory: "giram e fecham",
		impact: "abrem pontudas",
		persistence: "nenhuma",
		duration: (scene) => 1500 + (struck(scene).length - 1) * 50,
		still: at(700),
		draw: shift,
	},
};

export const GENERIC_FX: SpellFx = {
	label: "Genérica",
	family: "generic",
	form: "orbe neutro",
	trajectory: "reta",
	impact: "anel",
	persistence: "nenhuma",
	duration: at(1000),
	still: at(420),
	draw: generic,
};
