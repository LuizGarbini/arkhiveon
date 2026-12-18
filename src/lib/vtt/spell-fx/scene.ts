/** O que os desenhos perguntam à cena: para onde, quantos e até onde. */
import { groundDistance, offset, TAU } from "./math";
import type { FxColor, FxPen, FxPoint, FxScene } from "./types";

/** Sem alvo escolhido, a magia sai para a frente e não aponta ninguém. */
export function aimOf(scene: FxScene): FxPoint {
	return scene.targets[0] ?? offset(scene.origin, 3.5, -0.3, 0);
}
export const floor = (at: FxPoint): FxPoint => [at[0], 0, at[2]];

/** Teto de alvos desenhados um a um: acima disso a mesa vira confete. */
export const MAX_MARKED = 12;
/** Quem recebe. Magia de ataque sem alvo vai para a frente. */
export const struck = (scene: FxScene): readonly FxPoint[] =>
	scene.targets.length ? scene.targets.slice(0, MAX_MARKED) : [aimOf(scene)];
/** Quem recebe. Magia de apoio sem alvo volta para quem conjura. */
export const aided = (scene: FxScene): readonly FxPoint[] =>
	scene.targets.length ? scene.targets.slice(0, MAX_MARKED) : [scene.origin];

export function coneReach(scene: FxScene) {
	const origin = scene.origin;
	const far = Math.max(
		0,
		...scene.targets.map((at) => groundDistance(origin, at)),
	);
	return Math.min(9, Math.max(3.6, far + 0.9));
}

export const DART_GAP = 95;
export function dartsOf(scene: FxScene) {
	const targets = scene.targets.length ? scene.targets : [aimOf(scene)];
	const count = Math.min(
		20,
		Math.max(targets.length, scene.projectiles ?? targets.length),
	);
	return Array.from({ length: count }, (_, i) => ({
		target: targets[i % targets.length],
		start: 140 + i * DART_GAP,
		lane: i - (count - 1) / 2,
	}));
}

/** Arco horizontal em volta de um ponto. Sem `from` e `to`, a volta inteira. */
export function arc(
	at: FxPoint,
	radius: number,
	height: number,
	steps: number,
	from = 0,
	to = TAU,
): FxPoint[] {
	return Array.from({ length: steps + 1 }, (_, i) => {
		const a = from + ((to - from) * i) / steps;
		return [
			at[0] + Math.cos(a) * radius,
			at[1] + height,
			at[2] + Math.sin(a) * radius,
		];
	});
}
/** Ponto a `far` do centro, na direção `angle`, na altura `high`. */
export const polar = (
	at: FxPoint,
	angle: number,
	far: number,
	high = 0,
): FxPoint => [
	at[0] + Math.cos(angle) * far,
	at[1] + high,
	at[2] + Math.sin(angle) * far,
];

/** Traço que nasce fino, engorda no meio e termina em ponta: sem corte reto. */
export function taper(
	pen: FxPen,
	points: readonly FxPoint[],
	width: number,
	color: FxColor,
	alpha: number,
	matte?: boolean,
	middle = 0.5,
) {
	const turn = Math.max(
		1,
		Math.min(points.length - 2, Math.round((points.length - 1) * middle)),
	);
	pen.stroke(points.slice(0, turn + 1), 0.006, width, color, alpha, matte);
	pen.stroke(points.slice(turn), width, 0.006, color, alpha, matte);
}
