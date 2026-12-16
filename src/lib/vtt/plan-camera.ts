import { type CameraViewport, cameraAt, type ScreenSize } from "./camera-pull";
import { prefersReducedMotion } from "./step-tween";
import type { ScreenInsets } from "./viewport";
import { useVTTStore } from "./vtt-store";

/** Quantas casas de respiro a peça mantém até a borda útil do mapa. */
export const FOLLOW_CELLS = 2;
const GLIDE_MS = 180;

/**
 * Menor deslocamento que devolve o ponto à área útil, com folga de `margin`
 * (px de tela). `null` quando ele já está dentro: a câmera não se mexe à toa.
 */
export function viewportKeeping(
	world: { x: number; y: number },
	viewport: CameraViewport,
	screen: ScreenSize,
	insets: ScreenInsets,
	margin: number,
): CameraViewport | null {
	const shift = (at: number, start: number, end: number) => {
		const free = end - start;
		if (!(free > 0)) return 0;
		// De perto, duas casas não cabem dos dois lados: a folga encolhe.
		const gap = Math.min(margin, free * 0.35);
		return Math.min(Math.max(at, start + gap), end - gap) - at;
	};
	const dx = shift(
		viewport.x + world.x * viewport.scale,
		insets.left,
		screen.width - insets.right,
	);
	const dy = shift(
		viewport.y + world.y * viewport.scale,
		insets.top,
		screen.height - insets.bottom,
	);
	if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return null;
	return { ...viewport, x: viewport.x + dx, y: viewport.y + dy };
}

/** O que cabeçalho, ferramentas, faixa do personagem e painéis cobrem do mapa. */
export function planInsets(board: HTMLElement): ScreenInsets {
	const insets = { top: 0, right: 0, bottom: 0, left: 0 };
	const surface = board.closest(".vtt-surface");
	if (!surface) return insets;
	const rect = board.getBoundingClientRect();
	const boxes = (selector: string) =>
		[...surface.querySelectorAll(selector)]
			.map((element) => element.getBoundingClientRect())
			.filter(({ width, height }) => width > 0 && height > 0);
	for (const box of boxes(
		'[data-slot="vtt-scene-header"], [data-vtt-stage="turn"]',
	))
		insets.top = Math.max(insets.top, box.bottom - rect.top);
	// No celular a barra de ferramentas é deitada e só ocupa a borda de baixo.
	const tools = boxes('[data-slot="vtt-toolbar"]');
	for (const box of tools)
		if (box.height > box.width)
			insets.left = Math.max(insets.left, box.right - rect.left);
	for (const box of [
		...tools.filter(({ width, height }) => width >= height),
		...boxes('[data-slot="vtt-zoom-controls"], [data-vtt-action-bar]'),
	])
		insets.bottom = Math.max(insets.bottom, rect.bottom - box.top);
	// Só painel lateral: um que tome a tela toda não deixa área útil para medir.
	for (const box of boxes("[data-vtt-overlay], aside"))
		if (box.left > rect.left + rect.width / 2)
			insets.right = Math.max(insets.right, rect.right - box.left);
	return insets;
}

/** As mesmas margens para quem só conhece a página: `null` sem mesa montada. */
export function readPlanInsets(): ScreenInsets | null {
	const board = document.querySelector<HTMLElement>("[data-vtt-canvas]");
	return board && planInsets(board);
}

type ChosenView = {
	view: CameraViewport;
	screen: ScreenSize;
	insets: ScreenInsets | null;
	arrival: string | null;
};
/** A vista que a pessoa escolheu em cada cena, para achá-la igual ao voltar. */
const chosenViews = new Map<string, ChosenView>();

export function keepPlanView(sceneId: string, chosen: ChosenView | null) {
	if (chosen) chosenViews.set(sceneId, chosen);
	else chosenViews.delete(sceneId);
}

/** Uma chegada nova (passagem, publicação) vale mais que a vista guardada. */
export function keptPlanView(sceneId: string, arrival: string | null) {
	const kept = chosenViews.get(sceneId);
	return kept?.arrival === arrival ? kept : undefined;
}

let glide = 0;

/**
 * Leva a câmera da planta até `destination`. Para se a pessoa mexer no mapa no
 * meio do caminho; com movimento reduzido, chega direto.
 */
export function glidePlanCamera(
	destination: CameraViewport,
	interrupted: () => boolean = () => false,
) {
	cancelAnimationFrame(glide);
	const { viewport: from, setViewport } = useVTTStore.getState();
	if (prefersReducedMotion()) {
		setViewport(destination);
		return () => {};
	}
	const startedAt = performance.now();
	let last = from;
	let frame = 0;
	const step = (now: number) => {
		if (interrupted() || useVTTStore.getState().viewport !== last) return;
		const progress = (now - startedAt) / GLIDE_MS;
		setViewport(cameraAt(from, destination, progress));
		last = useVTTStore.getState().viewport;
		if (progress < 1) glide = frame = requestAnimationFrame(step);
	};
	glide = frame = requestAnimationFrame(step);
	return () => cancelAnimationFrame(frame);
}
