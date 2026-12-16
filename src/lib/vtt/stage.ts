/**
 * O palco da mesa: quem aparece sobre o mapa, onde e em que ordem.
 *
 * Duas pilhas, e cada peça começa onde a anterior termina. Em cima, abaixo do
 * cabeçalho, a vez vem primeiro. Embaixo, acima do zoom, o que fica (faixa do
 * personagem, botões) vem antes do que passa (dados, avisos). Nada se sobrepõe,
 * e o que chega nunca empurra o que a pessoa está usando.
 *
 * Uma peça nova entra com `{...stage("nome")}` e uma palavra na lista certa. As
 * margens e os painéis laterais são descontados em `vtt.css`.
 *
 * No celular as ferramentas e a câmera descem para os cantos de baixo, ao
 * alcance do polegar. Deitado, sobram duas linhas: em cima, o cabeçalho e a vez
 * lado a lado; embaixo, ferramentas, personagem e câmera. Quem cai numa dessas
 * linhas (`data-vtt-row`) fica entre os cantos; o resto usa a largura toda.
 */
const TOP = ["turn", "connection", "tool", "recap", "moment"] as const;
const BOTTOM = [
	"saves",
	"bar",
	"master",
	"corner",
	"tools",
	"passages",
	"alert",
	"ready",
	"ruler",
	"follow",
	"dice",
	"notice",
	"arrival",
] as const;

export type StagePiece =
	| (typeof TOP)[number]
	| (typeof BOTTOM)[number]
	// Ocupam um lado inteiro, e as duas pilhas se centralizam no que sobra.
	| "panel"
	| "sheet"
	// Os cantos do celular: cabeçalho, ferramentas e câmera.
	| "head"
	| "dock"
	| "camera"
	// Abre acima da faixa, preso a ela: o que vem depois começa mais alto.
	| "over";

/** Quem só informa espera quando a tela não tem altura para todos. */
const PATIENT = new Set<string>(["notice", "arrival"]);
/** Com o celular deitado, os botões da cena cedem à vez e à ferramenta aberta. */
const SCENE_BUTTONS = new Set<string>([
	"master",
	"corner",
	"tools",
	"passages",
]);

const GAP = 8;
/** Celular deitado: só cabem três linhas entre o cabeçalho e o zoom. */
const SHORT = 500;
/** Mais estreito que isto é um celular em pé, encolhido pelo teclado aberto. */
const LYING_WIDTH = 540;
/** Abaixo disto o painel cobre quase tudo: não há lado para onde desviar. */
const SIDE_BY_SIDE = 768;
/** As salvaguardas saem do canto e entram na pilha (o mesmo corte do CSS). */
const SAVES_STACK = 832;
/** Abaixo disto a fila de turnos desce para uma segunda linha. */
const WIDE_TURN = 640;
/** Daqui para cima, as opções à esquerda não disputam o centro da pilha. */
const LEFT_TOOL = 1024;
/** Largura mínima para a faixa do personagem caber em duas linhas. */
const MIN_STAGE = 340;
/** O mesmo, no celular deitado, onde o painel divide a tela com o mapa. */
const LYING = { sideBySide: 600, minStage: 300 };

type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

/** Margens que os painéis abertos tomam de uma faixa horizontal da tela. */
export function stageSides(
	boxes: readonly Box[],
	width: number,
	band: { top: number; bottom: number },
	{ sideBySide, minStage } = {
		sideBySide: SIDE_BY_SIDE,
		minStage: MIN_STAGE,
	},
) {
	let left = 0;
	let right = 0;
	if (width < sideBySide) return { left, right };
	for (const box of boxes) {
		if (box.right <= box.left) continue;
		if (box.bottom <= band.top || box.top >= band.bottom) continue;
		if ((box.left + box.right) / 2 < width / 2)
			left = Math.max(left, box.right + GAP);
		else right = Math.max(right, width - box.left + GAP);
	}
	// A ficha é arrastável e cede primeiro; o painel da direita é fixo.
	if (width - left - right < minStage) left = 0;
	if (width - right < minStage) right = 0;
	return { left, right };
}

/**
 * A pilha de baixo. No celular deitado, o próximo passo da luta ("Rolar contra
 * a morte") passa à frente dos botões da cena, que esperam se faltar altura.
 */
export function bottomOrder(height: number): readonly string[] {
	if (height > SHORT) return BOTTOM;
	const rest: string[] = BOTTOM.filter((name) => name !== "follow");
	rest.splice(rest.indexOf("bar") + 1, 0, "follow");
	return rest;
}

/**
 * Quem espera para que as salvaguardas e o teste de morte caibam abaixo da vez:
 * primeiro os botões da cena, por último a faixa do personagem.
 */
export function crowdedOut(
	heights: ReadonlyMap<string, number>,
	space: number,
): readonly string[] {
	const urgent = ["saves", "follow"].filter((name) => heights.get(name));
	if (urgent.length === 0) return [];
	const total = (out: readonly string[]) =>
		[...urgent, "bar", ...SCENE_BUTTONS].reduce((sum, name) => {
			const height = out.includes(name) ? 0 : (heights.get(name) ?? 0);
			return height > 0 ? sum + height + GAP : sum;
		}, 0);
	const buttons = [...SCENE_BUTTONS];
	if (total([]) <= space) return [];
	return total(buttons) <= space ? buttons : [...buttons, "bar"];
}

/** Celular deitado: o mesmo corte de "CELULAR DEITADO" em `vtt.css`. */
export function isLying(width: number, height: number) {
	return height <= SHORT && width >= LYING_WIDTH && width < LEFT_TOOL;
}

/** Onde cada peça começa, dada a altura das que vêm antes dela. */
export function stackOffsets(
	order: readonly string[],
	heights: ReadonlyMap<string, number>,
) {
	const offsets = new Map<string, number>();
	let at = 0;
	for (const name of order) {
		offsets.set(name, at);
		const height = heights.get(name) ?? 0;
		if (height > 0) at += height + GAP;
	}
	return offsets;
}

export function boxesCross(a: Box, b: Box) {
	return (
		Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
		Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)
	);
}

/** A caixa já parada: medir durante a animação de entrada erraria a margem. */
function settledBox(piece: HTMLElement): Box {
	const base = piece.offsetParent?.getBoundingClientRect();
	const left = (base?.left ?? 0) + piece.offsetLeft;
	const top = (base?.top ?? 0) + piece.offsetTop;
	return {
		left,
		top,
		right: left + piece.offsetWidth,
		bottom: top + piece.offsetHeight,
	};
}

const pieces = new Set<HTMLElement>();

function arrange() {
	const root = document.documentElement;
	const height = window.innerHeight;
	const width = window.innerWidth;
	const heights = new Map<string, number>();
	// Celular deitado: as duas linhas descritas no alto deste arquivo.
	const lying = isLying(width, height);
	const limits = lying ? LYING : undefined;
	const corner = (name: string) => {
		for (const piece of pieces)
			if (piece.dataset.vttStage === name && piece.offsetHeight > 0)
				return piece.getBoundingClientRect();
	};
	const side: Box[] = [];
	const low: Box[] = [];
	let over = 0;
	for (const piece of pieces) {
		const name = piece.dataset.vttStage ?? "";
		if (name === "panel") side.push(settledBox(piece));
		else if (name === "sheet") side.push(piece.getBoundingClientRect());
		else if (name === "over") over = Math.max(over, piece.offsetHeight);
		else if (name === "saves" && (width > SAVES_STACK || lying))
			low.push(settledBox(piece));
		else if (
			name !== "tool" ||
			piece.dataset.vttLeft === undefined ||
			width < LEFT_TOOL
		)
			heights.set(name, Math.max(heights.get(name) ?? 0, piece.offsetHeight));
	}
	if (over > 0) heights.set("bar", (heights.get("bar") ?? 0) + GAP + over);
	const put = (name: string, value: number) =>
		root.style.setProperty(`--vtt-stage-${name}`, `${Math.round(value)}px`);
	const top = stageSides(side, width, { top: 0, bottom: height * 0.3 }, limits);
	const bottom = stageSides(
		[...side, ...low],
		width,
		{ top: height * (lying ? 0.5 : 0.72), bottom: height },
		limits,
	);
	const whole = { top: 0, bottom: height };
	put("panel", stageSides(side, width, whole, limits).right);
	put("top-left", top.left);
	put("top-right", top.right);
	put("low-left", bottom.left);
	put("low-right", bottom.right);
	const turn = heights.get("turn") ?? 0;
	put("turn", turn > 0 ? turn + GAP : 0);
	const head = corner("head");
	const dock = corner("dock");
	const camera = corner("camera");
	put("headline", head ? head.bottom + GAP : 0);
	put("head-left", head ? head.right + GAP : 0);
	put("dock-left", dock ? dock.right + GAP : 0);
	put("dock-right", camera ? width - camera.left + GAP : 0);
	put("dock-row", Math.max(dock?.height ?? 0, camera?.height ?? 0) + GAP);

	// Em pé, o chão da pilha é o topo da câmera; o teto é o fim da vez.
	const floorLine = document
		.querySelector('.vtt-surface [data-slot="vtt-zoom-controls"]')
		?.getBoundingClientRect().top;
	const crowded =
		dock && floorLine && !lying
			? crowdedOut(
					heights,
					floorLine - GAP - (head?.bottom ?? 0) - GAP - turn - GAP,
				)
			: [];
	const firmHeights = new Map(heights);
	for (const name of crowded) firmHeights.delete(name);

	const offsets = new Map([
		...stackOffsets(TOP, heights),
		...stackOffsets(bottomOrder(height), firmHeights),
	]);
	for (const piece of pieces) {
		const at = offsets.get(piece.dataset.vttStage ?? "");
		if (at !== undefined) piece.style.setProperty("--at", `${at}px`);
		if (piece.dataset.vttStage === "turn")
			piece.toggleAttribute(
				"data-vtt-narrow",
				!lying && width - top.left - top.right < WIDE_TURN,
			);
	}
	// Na linha dos cantos, a peça fica entre eles.
	const rowTop = Math.min(dock?.top ?? height, camera?.top ?? height);
	for (const piece of pieces) {
		const name = piece.dataset.vttStage ?? "";
		const above = (TOP as readonly string[]).includes(name);
		if (!above && !offsets.has(name)) continue;
		const start = piece.offsetTop;
		piece.toggleAttribute(
			"data-vtt-row",
			lying &&
				(above
					? start < (head?.bottom ?? 0)
					: start + piece.offsetHeight > rowTop),
		);
	}

	// Empurrada para cima por outra peça, a faixa larga do celular desvia da
	// barra de ferramentas.
	const tools = dock
		? undefined
		: document
				.querySelector('.vtt-surface [data-slot="vtt-toolbar"]')
				?.getBoundingClientRect();
	for (const piece of pieces)
		if (piece.dataset.vttBarWide !== undefined)
			piece.toggleAttribute(
				"data-vtt-beside",
				width < 1024 && piece.offsetTop < (tools?.bottom ?? 0),
			);

	// Primeiro o resumo cede ao que está embaixo; depois os avisos cedem ao que
	// ficou em cima.
	const visible = [...pieces].filter(({ offsetHeight }) => offsetHeight > 0);
	const boxOf = (name: string) => {
		const piece = visible.find(({ dataset }) => dataset.vttStage === name);
		return piece && settledBox(piece);
	};
	const tool = boxOf("tool");
	const myTurn = boxOf("turn");
	const panels = visible
		.filter(({ dataset }) => lying && dataset.vttStage === "panel")
		.map(settledBox);
	for (const piece of visible) {
		const name = piece.dataset.vttStage ?? "";
		// Deitado e estreito, o painel que a pessoa abriu cobre os testes.
		if (name === "saves") {
			const box = settledBox(piece);
			piece.toggleAttribute(
				"data-vtt-waiting",
				panels.some((panel) => boxesCross(panel, box)),
			);
			continue;
		}
		const buttons = SCENE_BUTTONS.has(name);
		// A faixa do personagem nunca some na vez: é com ela que se ataca.
		if (!buttons && name !== "bar") continue;
		const box = settledBox(piece);
		piece.toggleAttribute(
			"data-vtt-waiting",
			Boolean(
				crowded.includes(name) ||
					(tool && boxesCross(tool, box)) ||
					(buttons && panels.some((panel) => boxesCross(panel, box))) ||
					(buttons &&
						myTurn &&
						(box.top < myTurn.top || boxesCross(myTurn, box))),
			),
		);
	}
	const firm = visible.filter(
		({ dataset }) =>
			(BOTTOM as readonly string[]).includes(dataset.vttStage ?? "") &&
			!PATIENT.has(dataset.vttStage ?? "") &&
			dataset.vttWaiting === undefined,
	);
	const floor = Math.min(height, ...firm.map(({ offsetTop }) => offsetTop));
	let ceiling = 0;
	for (const piece of visible) {
		const name = piece.dataset.vttStage ?? "";
		if (!(TOP as readonly string[]).includes(name)) continue;
		const end = piece.offsetTop + piece.offsetHeight;
		const waits = name === "recap" && end > floor;
		piece.toggleAttribute("data-vtt-waiting", waits);
		if (!waits) ceiling = Math.max(ceiling, end);
	}
	for (const piece of visible)
		if (PATIENT.has(piece.dataset.vttStage ?? ""))
			piece.toggleAttribute("data-vtt-waiting", piece.offsetTop < ceiling);
}

/** Margem direita ocupada por um painel, para quem é desenhado fora da mesa. */
function stageRight() {
	const value = document.documentElement.style.getPropertyValue(
		"--vtt-stage-top-right",
	);
	return Number.parseFloat(value) || 0;
}

/**
 * Onde termina um painel aberto ao lado do mapa. Fica à direita; no celular
 * deitado ali está "Encerrar turno", então ele vai para a esquerda.
 */
export function besideMapEnd(panelWidth: number) {
	const { innerWidth: width, innerHeight: height } = window;
	if (!isLying(width, height)) return width - Math.max(12, stageRight());
	// O cabeçalho já desconta o entalhe.
	const head = document.querySelector('[data-slot="vtt-scene-header"]');
	return Math.max(GAP, head?.getBoundingClientRect().left ?? 0) + panelWidth;
}

function enter(piece: HTMLElement | null) {
	// No menu "Cena" do celular, os mesmos botões viram uma lista comum.
	const surface = piece?.closest(".vtt-surface");
	if (!piece || !surface || typeof ResizeObserver === "undefined") return;
	pieces.add(piece);
	arrange();
	const resized = new ResizeObserver(arrange);
	// A área segura muda a margem interna, e não o conteúdo, ao girar.
	resized.observe(piece, { box: "border-box" });
	resized.observe(surface);
	// A ficha é arrastada mudando só a posição, sem mudar de tamanho.
	const moved =
		piece.dataset.vttStage === "sheet" ? new MutationObserver(arrange) : null;
	moved?.observe(piece, { attributeFilter: ["style"] });
	return () => {
		resized.disconnect();
		moved?.disconnect();
		pieces.delete(piece);
		arrange();
	};
}

/** Põe o elemento no palco: `<div {...stage("dice")}>`. */
export function stage(piece: StagePiece) {
	return { "data-vtt-stage": piece, ref: enter } as const;
}
