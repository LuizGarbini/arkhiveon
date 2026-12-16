import type { ScreenSize } from "./camera-pull";

/** Borda direita da barra de ferramentas da mesa (left-3 + w-14) + folga. */
export const VTT_TOOLBAR_INSET_PX = 12 + 56 + 8;

type Viewport = { x: number; y: number; scale: number };
type Point = { x: number; y: number };
type MapSize = { width: number; height: number; mapScale: number };

/** O que as barras e os painéis cobrem de cada lado do mapa, em px de tela. */
export type ScreenInsets = {
	top: number;
	right: number;
	bottom: number;
	left: number;
};

const NO_INSETS: ScreenInsets = { top: 0, right: 0, bottom: 0, left: 0 };
/** Cabeçalho, ferramentas e zoom, para quando não dá para medir a mesa. */
const USUAL_INSETS: ScreenInsets = {
	top: 132,
	right: 16,
	bottom: 76,
	left: VTT_TOOLBAR_INSET_PX,
};
/** Respiro entre o mapa inteiro e as barras medidas. */
const BREATH = 8;
/** Casa na tela, em px: menor que isto as iniciais e o dedo já não acertam. */
const CELL_LEGIBLE = 28;
/** Para quem joga: a própria peça grande e umas oito casas do lado curto. */
const CELL_PLAY = { min: 36, max: 46, across: 8 };
/** No tablete e no computador sobra tela: a peça encolhe e a sala aparece. */
const CELL_WIDE = { min: 32, max: 46, across: 20 };
const WIDE_AREA_PX = 480;
/** Folga em volta das peças quando a câmera abraça todas, em casas. */
const AROUND_CELLS = 1.5;

function freeArea(screen: ScreenSize, insets: ScreenInsets) {
	// Um painel que cobre quase tudo não deixa área útil: vale a tela inteira.
	const width = screen.width - insets.left - insets.right;
	const height = screen.height - insets.top - insets.bottom;
	const wide = width >= 80;
	const tall = height >= 80;
	return {
		left: wide ? insets.left : 0,
		top: tall ? insets.top : 0,
		width: wide ? width : screen.width,
		height: tall ? height : screen.height,
	};
}

/** Câmera que põe o ponto no meio da parte do mapa que se vê de fato. */
export function viewportCenteredOn(
	point: Point,
	scale: number,
	screen: ScreenSize,
	insets: ScreenInsets | null,
): Viewport {
	const area = freeArea(screen, insets ?? NO_INSETS);
	return {
		x: area.left + area.width / 2 - point.x * scale,
		y: area.top + area.height / 2 - point.y * scale,
		scale,
	};
}

/** Muda o zoom mantendo parado o que está sob `anchor` (px de tela). */
export function zoomAround(
	view: Viewport,
	anchor: Point,
	scale: number,
): Viewport {
	const next = clampPlanZoom(scale);
	return {
		x: anchor.x - ((anchor.x - view.x) / view.scale) * next,
		y: anchor.y - ((anchor.y - view.y) / view.scale) * next,
		scale: next,
	};
}

/** O mesmo, no meio da parte livre: é o que os botões de zoom fazem. */
export function zoomFreeCenter(
	view: Viewport,
	scale: number,
	screen: ScreenSize,
	insets: ScreenInsets | null,
) {
	const area = freeArea(screen, insets ?? NO_INSETS);
	return zoomAround(
		view,
		{ x: area.left + area.width / 2, y: area.top + area.height / 2 },
		scale,
	);
}

export function sameInsets(a: ScreenInsets | null, b: ScreenInsets | null) {
	if (!a || !b) return a === b;
	return (["top", "right", "bottom", "left"] as const).every(
		(side) => Math.abs(a[side] - b[side]) < 4,
	);
}

/** Dois enquadramentos iguais na tela, sem contar o arredondamento. */
export function sameViewport(a: Viewport, b: Viewport) {
	return (
		Math.abs(a.x - b.x) < 0.5 &&
		Math.abs(a.y - b.y) < 0.5 &&
		Math.abs(a.scale - b.scale) < 1e-4
	);
}

export function clampPlanZoom(scale: number): number {
	return Math.min(5, Math.max(0.01, scale));
}

export function sceneOverviewViewport(
	scene: MapSize,
	screen: ScreenSize,
	insets: ScreenInsets | null,
): Viewport | null {
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	if (!(width > 0 && height > 0 && screen.width > 0 && screen.height > 0))
		return null;

	const area = freeArea(
		screen,
		insets
			? {
					top: insets.top + BREATH,
					right: insets.right + BREATH,
					bottom: insets.bottom + BREATH,
					left: insets.left + BREATH,
				}
			: USUAL_INSETS,
	);
	const scale = clampPlanZoom(
		Math.min(area.width / width, area.height / height),
	);
	return {
		x: area.left + (area.width - width * scale) / 2,
		y: area.top + (area.height - height * scale) / 2,
		scale,
	};
}

export type PlanOpening = {
	/** Mapa da cena, quando há imagem. */
	map: MapSize | null;
	/** Lado da casa, em unidades do mapa. */
	cell: number;
	screen: ScreenSize;
	insets: ScreenInsets | null;
	/** A peça de quem olha, alguém do grupo ou o ponto de chegada. */
	focus: Point | null;
	/** Quem conduz vê a cena: as peças que a câmera tenta abraçar. */
	pieces: readonly Point[];
};

/**
 * Enquadramento de abertura. Quem joga vê a própria peça em tamanho de jogo com
 * o entorno; quem conduz vê todas as peças da cena, até o limite em que ainda
 * dá para reconhecê-las. Um mapa pequeno, que cabe legível, aparece inteiro.
 */
export function planOpeningViewport({
	map,
	cell,
	screen,
	insets,
	focus,
	pieces,
}: PlanOpening): Viewport | null {
	if (!(screen.width > 0 && screen.height > 0)) return null;
	const overview = map && sceneOverviewViewport(map, screen, insets);
	const size = cell > 0 ? cell : 70;
	const area = freeArea(screen, insets ?? NO_INSETS);

	if (pieces.length > 0) {
		const xs = pieces.map(({ x }) => x);
		const ys = pieces.map(({ y }) => y);
		const box = {
			left: Math.min(...xs),
			right: Math.max(...xs),
			top: Math.min(...ys),
			bottom: Math.max(...ys),
		};
		const around = AROUND_CELLS * 2 * size;
		const fit = Math.min(
			area.width / (box.right - box.left + around),
			area.height / (box.bottom - box.top + around),
		);
		const scale = clampPlanZoom(
			Math.min(Math.max(fit, CELL_LEGIBLE / size), CELL_PLAY.max / size),
		);
		if (overview && overview.scale >= scale) return overview;
		const middle = {
			x: (box.left + box.right) / 2,
			y: (box.top + box.bottom) / 2,
		};
		// Todas cabem, ainda que sem folga? Então nenhuma fica de fora.
		const fits =
			(box.right - box.left + size) * scale <= area.width &&
			(box.bottom - box.top + size) * scale <= area.height;
		return viewportCenteredOn(
			fits || !focus ? middle : focus,
			scale,
			screen,
			insets,
		);
	}
	if (!focus) return overview;
	const short = Math.min(area.width, area.height);
	const cells = short >= WIDE_AREA_PX ? CELL_WIDE : CELL_PLAY;
	const onScreen = Math.min(
		Math.max(short / cells.across, cells.min),
		cells.max,
	);
	const scale = clampPlanZoom(onScreen / size);
	return overview && overview.scale >= scale
		? overview
		: viewportCenteredOn(focus, scale, screen, insets);
}

/** Até onde a pinça afasta: um pouco além do mapa inteiro, nunca até sumir. */
export function planZoomFloor(map: MapSize | null, screen: ScreenSize) {
	const overview = map && sceneOverviewViewport(map, screen, null);
	return overview ? overview.scale * 0.6 : 0.1;
}

/**
 * A tela mudou de tamanho e a pessoa tinha escolhido esta vista: o zoom fica, e
 * o que estava no meio da parte livre continua no meio dela.
 */
export function resizePlanViewport(
	current: Viewport,
	before: { screen: ScreenSize; insets: ScreenInsets | null },
	after: { screen: ScreenSize; insets: ScreenInsets | null },
): Viewport | null {
	if (
		!(
			before.screen.width > 0 &&
			before.screen.height > 0 &&
			after.screen.width > 0 &&
			after.screen.height > 0
		) ||
		(before.screen.width === after.screen.width &&
			before.screen.height === after.screen.height)
	)
		return null;
	const from = freeArea(before.screen, before.insets ?? NO_INSETS);
	const to = freeArea(after.screen, after.insets ?? NO_INSETS);
	return {
		x: current.x + to.left + to.width / 2 - from.left - from.width / 2,
		y: current.y + to.top + to.height / 2 - from.top - from.height / 2,
		scale: current.scale,
	};
}
