// Medição feita só ao enquadrar. A barra de resumo tem 44 px de toque,
// mais a borda, o respiro e o botão de restaurar a câmera em 3D.
export function mobileAttackViewport(
	board: HTMLElement,
	restoreCamera: boolean,
) {
	const surface = board.closest(".vtt-surface");
	if (!surface || board.clientWidth >= 640 || !board.clientHeight) return null;
	const height = board.clientHeight;
	const rect = board.getBoundingClientRect();
	const header = surface
		.querySelector(":scope > header")
		?.getBoundingClientRect();
	const zoom = surface
		.querySelector('[data-slot="vtt-zoom-controls"]')
		?.getBoundingClientRect();
	const top = Math.max(0, (header?.bottom ?? rect.top) - rect.top);
	const bottom =
		Math.max(0, rect.bottom - (zoom?.top ?? rect.bottom)) +
		72 +
		(restoreCamera ? 48 : 0);
	const available = height - top - bottom;
	if (available < height * 0.3) return null;
	return { height: available, offsetY: (top - bottom) / 2 };
}
