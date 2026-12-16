import { type Application, UPDATE_PRIORITY } from "pixi.js";
import { cssVarColor } from "@/lib/vtt/status-icon-texture";

type Point = { x: number; y: number };

const RADIUS = 52;
/** Da peça ao centro da lupa: passa da ponta do dedo. */
const LIFT = 96;
const MAGNIFY = 1.25;
const LABEL_HEIGHT = 48;

/** Amplia a peça pequena e reduz a grande: a casa e a volta cabem na lupa. */
export function loupeZoom(size: number) {
	return Math.min(MAGNIFY, (RADIUS * 1.1) / Math.max(size, 1));
}

/** Onde a lupa e a distância ficam sem sair da tela nem cair sob o dedo. */
export function loupePlace(piece: Point, width: number, top: number) {
	const above = piece.y - LIFT - RADIUS >= top + 4;
	// À direita, se couber: à esquerda fica a barra de ferramentas.
	const side = piece.x + LIFT + RADIUS + 4 <= width ? 1 : -1;
	const center = {
		x: above
			? Math.min(Math.max(piece.x, RADIUS + 4), width - RADIUS - 4)
			: piece.x + side * LIFT,
		y: above ? piece.y - LIFT : Math.max(piece.y, top + RADIUS + 4),
	};
	const over = center.y - RADIUS - 6;
	return {
		...center,
		// A distância vai acima da lupa; sem altura, encosta na borda de baixo.
		labelBottom: over - LABEL_HEIGHT >= top ? over : center.y + RADIUS + 18,
	};
}

/**
 * O dedo cobre justamente a casa onde a peça vai cair. Enquanto ele arrasta, uma
 * lupa acima mostra esse pedaço do mapa, com a casa de destino marcada.
 *
 * Copia o quadro que o Pixi acabou de desenhar: nada é renderizado de novo.
 */
export function attachDragLoupe(
	app: Application,
	canvas: HTMLCanvasElement,
	read: () => {
		piece: Point;
		/** Centro da casa em que ela cai se a pessoa soltar agora. */
		landing: Point;
		/** Lado da peça, em px de tela. */
		size: number;
		top: number;
	} | null,
) {
	const context = canvas.getContext("2d");
	const tick = () => {
		const drag = read();
		canvas.hidden = !drag;
		if (!drag || !context) return;
		const density = app.renderer.resolution;
		const side = RADIUS * 2;
		if (canvas.width !== side * density) {
			canvas.width = side * density;
			canvas.height = side * density;
		}
		const place = loupePlace(drag.piece, app.screen.width, drag.top);
		canvas.style.transform = `translate(${place.x - RADIUS}px, ${place.y - RADIUS}px)`;
		const zoom = loupeZoom(drag.size);
		const seen = side / zoom;
		context.setTransform(1, 0, 0, 1, 0, 0);
		context.clearRect(0, 0, canvas.width, canvas.height);
		context.drawImage(
			app.canvas,
			(drag.piece.x - seen / 2) * density,
			(drag.piece.y - seen / 2) * density,
			seen * density,
			seen * density,
			0,
			0,
			canvas.width,
			canvas.height,
		);
		context.setTransform(density, 0, 0, density, 0, 0);
		const box = drag.size * zoom;
		const color = cssVarColor("--primary", 0xa855f7);
		context.strokeStyle = `#${color.toString(16).padStart(6, "0")}`;
		context.lineWidth = 2.5;
		context.strokeRect(
			RADIUS + (drag.landing.x - drag.piece.x) * zoom - box / 2,
			RADIUS + (drag.landing.y - drag.piece.y) * zoom - box / 2,
			box,
			box,
		);
	};
	// Depois do desenho do Pixi (LOW), na mesma volta: o quadro ainda está lá.
	app.ticker.add(tick, undefined, UPDATE_PRIORITY.UTILITY);
	return () => {
		app.ticker?.remove(tick);
		canvas.hidden = true;
	};
}
