import { type Container, Graphics } from "pixi.js";

/**
 * Para o jogador, as peças ficam debaixo da névoa, que guarda o que ele não vê.
 * Quem conduz já vê tudo: as peças, as barras e o anel da vez sobem acima do
 * véu e do realce de explorado, e continuam nítidos.
 */
export function stackPlanTokens(
	world: Container,
	layers: readonly (Container | null)[],
	anchors: { fog: Container | null; staffTop: Container | null },
	staff: boolean,
) {
	const anchor = staff ? anchors.staffTop : anchors.fog;
	if (!anchor) return;
	const moving = layers.filter((layer) => layer !== null);
	for (const layer of moving) world.removeChild(layer);
	const start = world.getChildIndex(anchor) + (staff ? 1 : 0);
	moving.forEach((layer, index) => {
		world.addChildAt(layer, start + index);
	});
}

const DASHES = 14;

/** Contorno tracejado: a peça existe, mas os jogadores ainda não a veem. */
export function dashedRing(radius: number, width: number, color: number) {
	const ring = new Graphics();
	const step = (Math.PI * 2) / DASHES;
	for (let index = 0; index < DASHES; index++) {
		const start = index * step;
		ring
			.moveTo(Math.cos(start) * radius, Math.sin(start) * radius)
			.arc(0, 0, radius, start, start + step * 0.58);
	}
	ring.stroke({ width, color, cap: "round" });
	return ring;
}

/** Olho cortado no canto da peça oculta. */
export function hiddenBadge(
	tokenRadius: number,
	scale: number,
	colors: { background: number; foreground: number },
) {
	const badge = new Graphics();
	badge.position.set(tokenRadius * 0.7, -tokenRadius * 0.7);
	badge.scale.set(scale);
	badge
		.circle(0, 0, 10)
		.fill({ color: colors.background })
		.stroke({ width: 1.5, color: colors.foreground })
		.moveTo(-6, 0)
		.quadraticCurveTo(0, -6.5, 6, 0)
		.quadraticCurveTo(0, 6.5, -6, 0)
		.stroke({ width: 1.4, color: colors.foreground })
		.circle(0, 0, 1.7)
		.fill({ color: colors.foreground })
		.moveTo(-5, 5)
		.lineTo(5, -5)
		.stroke({ width: 1.6, color: colors.foreground, cap: "round" });
	return badge;
}
