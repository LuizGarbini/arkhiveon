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
