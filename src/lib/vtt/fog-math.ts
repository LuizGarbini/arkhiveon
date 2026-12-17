import { Container, Graphics } from "pixi.js";
import { brushOutline, type Point2D } from "./fog-brush";
import type { VTTFogPath } from "./types";

export { brushOutline, type Point2D } from "./fog-brush";

/**
 * Névoa da mesa: véu escuro e pincel com ponta redonda.
 * O véu do mestre só indica o que os jogadores não veem: quem conduz precisa ler
 * o mapa inteiro, e as peças dele ficam acima do véu (plan-token-layers.ts).
 */
export const GM_FOG_COLOR = 0x10131c;
export const GM_FOG_ALPHA = 0.42;
export const PLAYER_FOG_COLOR = 0x090a0f;

/**
 * Returns a 4-point convex polygon bounding box for a thick line segment between p1 and p2 with radius r.
 */
export function getThickLinePolygon(
	p1: Point2D,
	p2: Point2D,
	radius: number,
): Point2D[] {
	const dx = p2.x - p1.x;
	const dy = p2.y - p1.y;
	const len = Math.hypot(dx, dy);

	if (len === 0) {
		return [
			{ x: p1.x - radius, y: p1.y - radius },
			{ x: p1.x + radius, y: p1.y - radius },
			{ x: p1.x + radius, y: p1.y + radius },
			{ x: p1.x - radius, y: p1.y + radius },
		];
	}

	const nx = (-dy / len) * radius;
	const ny = (dx / len) * radius;

	return [
		{ x: p1.x + nx, y: p1.y + ny },
		{ x: p2.x + nx, y: p2.y + ny },
		{ x: p2.x - nx, y: p2.y - ny },
		{ x: p1.x - nx, y: p1.y - ny },
	];
}

/**
 * Desenha uma forma de névoa preenchida. Não usa `cut`: o buraco do Pixi
 * herda o ponto (0, 0) e o revelar vira um triângulo no canto do mapa.
 */
export function drawFogGeometry(
	graphics: Graphics,
	path: VTTFogPath,
	isCut: boolean,
	color: number,
	alpha: number,
) {
	const paint = (draw: () => void) => {
		graphics.beginPath();
		draw();
		if (isCut) graphics.cut();
		else graphics.fill({ color, alpha });
	};

	if (
		path.type === "rect" &&
		path.x !== undefined &&
		path.y !== undefined &&
		path.width !== undefined &&
		path.height !== undefined
	) {
		paint(() => {
			graphics.rect(
				path.x ?? 0,
				path.y ?? 0,
				path.width ?? 0,
				path.height ?? 0,
			);
		});
	} else if (
		path.type === "circle" &&
		path.x !== undefined &&
		path.y !== undefined &&
		path.radius !== undefined
	) {
		paint(() => {
			graphics.circle(path.x ?? 0, path.y ?? 0, path.radius ?? 0);
		});
	} else if (path.type === "brush" && path.points && path.points.length > 0) {
		const outline = brushOutline(path.points, path.brushRadius || 40);
		if (outline.length < 3) return;
		paint(() => {
			graphics.poly(outline, true);
		});
	}
}

/**
 * Véu branco e, por cima, cada gesto na ordem: revelar apaga, esconder pinta.
 * O apagar usa o blend `erase`, então pincel, quadrado e círculo furam só a névoa.
 */
export function buildFogComposite(input: {
	width: number;
	height: number;
	paths: VTTFogPath[];
}): Container {
	const root = new Container();
	const veil = new Graphics();
	veil.rect(0, 0, input.width, input.height).fill({ color: 0xffffff });
	root.addChild(veil);
	for (const path of input.paths) {
		const shape = new Graphics();
		if (path.mode === "reveal") shape.blendMode = "erase";
		drawFogGeometry(shape, path, false, 0xffffff, 1);
		root.addChild(shape);
	}
	return root;
}
