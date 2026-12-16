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
import { aimOf, coneReach, dartsOf } from "./own";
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
const floor = (at: FxPoint): FxPoint => [at[0], 0, at[2]];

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
