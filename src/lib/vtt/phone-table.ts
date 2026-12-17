/**
 * A mesa no telefone: o botão Voltar fecha o que está aberto, em vez de sair do
 * jogo, e o teclado não cobre o campo. Entra com `ref={phoneTable}` na raiz.
 */

/** Abaixo disto é a barra do navegador encolhendo, não o teclado. */
const KEYBOARD_MIN = 120;

type Viewport = Pick<VisualViewport, "height" | "offsetTop" | "scale">;

/** Altura que o teclado cobre no fim da tela. Com a lupa do aparelho, nenhuma. */
export function keyboardHeight(
	viewport: Viewport | null | undefined,
	tableHeight: number,
	typing: boolean,
) {
	if (!viewport || !typing || viewport.scale > 1.01) return 0;
	const covered = tableHeight - viewport.height - viewport.offsetTop;
	// No iPhone a página desliza junto: o teclado é a altura que sumiu.
	return tableHeight - viewport.height > KEYBOARD_MIN
		? Math.max(0, Math.round(covered))
		: 0;
}

const TYPES_NOTHING =
	/^(button|checkbox|color|file|image|radio|range|reset|submit)$/;

function typingField() {
	const field = document.activeElement;
	if (field instanceof HTMLTextAreaElement) return field;
	if (field instanceof HTMLInputElement && !TYPES_NOTHING.test(field.type))
		return field;
	return field instanceof HTMLElement && field.isContentEditable ? field : null;
}

/** Quanto o teclado cobre, em `--vtt-keyboard`. O lugar de cada um é do CSS. */
function watchKeyboard(table: HTMLElement) {
	const root = document.documentElement;
	const viewport = window.visualViewport;
	if (!viewport) return () => {};
	let shown = 0;
	const update = () => {
		const field = typingField();
		// O iPhone desliza a tela antes de avisar do teclado e não a devolve depois.
		// Sem isto, a conta dá zero, a folha não sobe e o cabeçalho some.
		if (
			viewport.scale <= 1.01 &&
			(window.scrollY > 0 || viewport.offsetTop > 0)
		)
			window.scrollTo(0, 0);
		const height = keyboardHeight(
			viewport,
			// `innerHeight` encolhe no iPhone bem na hora do aviso; a mesa, não.
			table.offsetHeight,
			Boolean(field),
		);
		if (height === shown) return;
		const opened = shown === 0;
		shown = height;
		root.toggleAttribute("data-vtt-keyboard", height > 0);
		root.style.setProperty("--vtt-keyboard", `${height}px`);
		if (!height) return;
		if (opened)
			requestAnimationFrame(() => field?.scrollIntoView({ block: "nearest" }));
	};
	viewport.addEventListener("resize", update);
	viewport.addEventListener("scroll", update);
	document.addEventListener("focusout", update);
	return () => {
		viewport.removeEventListener("resize", update);
		viewport.removeEventListener("scroll", update);
		document.removeEventListener("focusout", update);
		root.removeAttribute("data-vtt-keyboard");
		root.style.removeProperty("--vtt-keyboard");
	};
}

/** Folhas, diálogos e menus: já fecham com Esc. O resto marca o seu botão. */
const CLOSED_BY_ESCAPE = ["dialog", "alertdialog", "menu", "listbox"]
	.map((role) => `[role="${role}"]:not([data-closed])`)
	.join(", ");
const CLOSE_BUTTON = "[data-vtt-back]:not(:disabled)";

const shown = (element: HTMLElement) =>
	element.getClientRects().length > 0 && !element.closest("[inert]");
const topmost = (selector: string) =>
	[...document.querySelectorAll<HTMLElement>(selector)].filter(shown).at(-1);

/** Fecha só o que está por cima. `false`: não há nada aberto. */
export function closeTopmost() {
	const layer = topmost(CLOSED_BY_ESCAPE);
	if (layer) {
		const focused = document.activeElement;
		const target = focused && layer.contains(focused) ? focused : layer;
		target.dispatchEvent(
			new KeyboardEvent("keydown", {
				key: "Escape",
				bubbles: true,
				cancelable: true,
			}),
		);
		return true;
	}
	const button = topmost(CLOSE_BUTTON);
	button?.click();
	return Boolean(button);
}

const GUARD = "vttGuard";
const guarded = (state: unknown) =>
	Boolean(state && typeof state === "object" && GUARD in state);

/**
 * Guarda um passo a mais no histórico, com o mesmo endereço. Voltar gasta esse
 * passo: se há algo aberto, fecha e guarda outro; se não há, sai da mesa.
 */
function watchBack() {
	if (!window.matchMedia?.("(pointer: coarse)").matches) return () => {};
	const path = window.location.pathname;
	let armed = guarded(window.history.state);
	let tries = { same: 0, open: 0 };
	let closing = false;
	const arm = () => {
		if (window.location.pathname !== path) return;
		armed = guarded(window.history.state);
		if (armed) return;
		// O protótipo evita avisar o roteador: o endereço não mudou.
		History.prototype.pushState.call(
			window.history,
			{ ...window.history.state, [GUARD]: true },
			"",
		);
		armed = true;
	};
	const onPop = (event: PopStateEvent) => {
		const spent = armed;
		armed = guarded(event.state);
		if (window.location.pathname !== path || (!spent && !armed)) return;
		event.stopImmediatePropagation();
		if (armed) return;
		// Se algo se recusa a fechar, a pessoa não pode ficar presa na mesa.
		const open = document.querySelectorAll(
			`${CLOSED_BY_ESCAPE}, ${CLOSE_BUTTON}`,
		).length;
		tries = { same: open === tries.open ? tries.same + 1 : 0, open };
		closing = true;
		const closed = tries.same < 3 && closeTopmost();
		closing = false;
		if (closed) arm();
		else window.history.back();
	};
	// Só depois de um toque: o navegador ignora passos criados sem a pessoa.
	const onTouch = () => {
		// O clique que o próprio Voltar dá no botão de fechar não conta como toque.
		if (closing) return;
		tries = { same: 0, open: 0 };
		arm();
	};
	window.addEventListener("popstate", onPop, true);
	document.addEventListener("click", onTouch, true);
	return () => {
		window.removeEventListener("popstate", onPop, true);
		document.removeEventListener("click", onTouch, true);
	};
}

export function phoneTable(root: HTMLElement | null) {
	if (!root) return;
	document.documentElement.setAttribute("data-vtt-table", "");
	const stop = [watchKeyboard(root), watchBack()];
	return () => {
		document.documentElement.removeAttribute("data-vtt-table");
		for (const end of stop) end();
	};
}
