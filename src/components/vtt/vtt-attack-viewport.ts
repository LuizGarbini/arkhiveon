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

// A vista geral da campanha usa o espaço livre do celular. O editor do
// Studio tem controles externos ao canvas e mantém seu quadro completo.
export function campaignOverviewInsets(board: HTMLElement) {
	const width = board.clientWidth;
	const height = board.clientHeight;
	if (width >= 640 && height > 500) return;
	const surface = board.closest(".vtt-surface");
	if (!surface) return;
	const rect = board.getBoundingClientRect();
	const measure = (selector: string) => {
		const box = surface.querySelector(selector)?.getBoundingClientRect();
		return box?.width && box.height ? box : undefined;
	};
	// No celular a barra de ferramentas é deitada: fica na linha do zoom.
	const tools = measure(
		'[data-slot="vtt-toolbar"], [data-slot="vtt-immersive-tools"]',
	);
	const bar = tools && tools.height > tools.width ? tools : undefined;
	const header = measure('[data-slot="vtt-scene-header"]');
	const zoom = measure('[data-slot="vtt-zoom-controls"]');
	const left = Math.max(0, (bar?.right ?? rect.left) - rect.left) + 8;
	const top = Math.max(0, (header?.bottom ?? rect.top) - rect.top) + 8;
	const bottom = Math.max(0, rect.bottom - (zoom?.top ?? rect.bottom)) + 8;
	if (width - left - 8 < width * 0.5 || height - top - bottom < height * 0.3)
		return;
	return { left, top, bottom, right: 8 };
}
