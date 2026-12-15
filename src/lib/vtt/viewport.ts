import type { ScreenSize } from "./camera-pull";

/** Borda direita da barra de ferramentas da mesa (left-3 + w-14) + folga. */
export const VTT_TOOLBAR_INSET_PX = 12 + 56 + 8;

type Viewport = { x: number; y: number; scale: number };

export function clampPlanZoom(scale: number): number {
	return Math.min(5, Math.max(0.01, scale));
}

export function sceneOverviewViewport(
	scene: { width: number; height: number; mapScale: number },
	screen: ScreenSize,
	hasToolbar: boolean,
): Viewport | null {
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	if (!(width > 0 && height > 0 && screen.width > 0 && screen.height > 0))
		return null;

	const left = hasToolbar ? VTT_TOOLBAR_INSET_PX : 16;
	const top = 132;
	const availableWidth = Math.max(1, screen.width - left - 16);
	const availableHeight = Math.max(1, screen.height - top - 76);
	const scale = clampPlanZoom(
		Math.min(availableWidth / width, availableHeight / height),
	);
	return {
		x: left + (availableWidth - width * scale) / 2,
		y: top + (availableHeight - height * scale) / 2,
		scale,
	};
}

// Os recuos da barra e do zoom são fixos. Ao redimensionar, o centro da
// área jogável se desloca pela metade da variação de cada dimensão.
export function resizePlanViewport(
	current: Viewport,
	before: ScreenSize,
	after: ScreenSize,
	scene: Parameters<typeof sceneOverviewViewport>[0] | null,
): Viewport | null {
	if (
		!(
			before.width > 0 &&
			before.height > 0 &&
			after.width > 0 &&
			after.height > 0
		) ||
		(before.width === after.width && before.height === after.height)
	)
		return null;
	if (scene) {
		const fit = sceneOverviewViewport(scene, before, true);
		if (
			fit &&
			fit.x === current.x &&
			fit.y === current.y &&
			fit.scale === current.scale
		)
			return sceneOverviewViewport(scene, after, true);
	} else if (
		current.x === VTT_TOOLBAR_INSET_PX &&
		current.y === 132 &&
		current.scale === 1
	) {
		return null;
	}
	return {
		x: current.x + (after.width - before.width) / 2,
		y: current.y + (after.height - before.height) / 2,
		scale: current.scale,
	};
}
