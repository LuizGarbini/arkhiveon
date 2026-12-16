import { assert, describe, expect, it } from "vitest";
import {
	planOpeningViewport,
	planZoomFloor,
	resizePlanViewport,
	sceneOverviewViewport,
	VTT_TOOLBAR_INSET_PX,
	viewportCenteredOn,
	zoomFreeCenter,
} from "./viewport";

const map = { width: 2048, height: 1920, mapScale: 1 };
const phone = { width: 390, height: 844 };
const wide = { width: 844, height: 390 };
const phoneBars = { top: 110, right: 0, bottom: 130, left: 62 };
const wideBars = { top: 110, right: 0, bottom: 128, left: 62 };
const own = { x: 992, y: 992 };
const base = { map, cell: 64, focus: own, pieces: [] };

const at = (
	view: { x: number; y: number; scale: number },
	point: { x: number; y: number },
) => ({ x: view.x + point.x * view.scale, y: view.y + point.y * view.scale });

describe("mapa inteiro", () => {
	it.each([
		phone,
		wide,
		{ width: 320, height: 665 },
		{ width: 1440, height: 900 },
	])("cabe fora das barras em $width × $height", (screen) => {
		const view = sceneOverviewViewport(map, screen, null);
		assert(view);
		expect(view.x).toBeGreaterThanOrEqual(VTT_TOOLBAR_INSET_PX);
		expect(view.y).toBeGreaterThanOrEqual(132);
		expect(view.x + map.width * view.scale).toBeLessThanOrEqual(
			screen.width - 16 + 1e-6,
		);
		expect(view.y + map.height * view.scale).toBeLessThanOrEqual(
			screen.height - 76 + 1e-6,
		);
	});
});

describe("abertura da planta", () => {
	it.each([
		{ name: "em pé", screen: phone, insets: phoneBars },
		{ name: "deitado", screen: wide, insets: wideBars },
	])(
		"$name, o jogador vê a própria peça grande e no meio da parte livre",
		({ screen, insets }) => {
			const view = planOpeningViewport({ ...base, screen, insets });
			assert(view);
			expect(64 * view.scale).toBeGreaterThanOrEqual(36);
			expect(at(view, own)).toEqual({
				x: (insets.left + screen.width) / 2,
				y: (insets.top + screen.height - insets.bottom) / 2,
			});
		},
	);

	it.each([
		{ width: 1440, height: 900 },
		{ width: 768, height: 1024 },
	])("em $width px a sala aparece em volta da peça", (screen) => {
		const insets = { top: 108, right: 0, bottom: 140, left: 62 };
		const view = planOpeningViewport({ ...base, screen, insets });
		assert(view);
		expect(64 * view.scale).toBeGreaterThanOrEqual(32);
		// Uma peça a nove casas, na mesma sala, continua na tela.
		expect(at(view, { x: 928, y: 416 }).y).toBeGreaterThan(insets.top);
	});

	it("quem conduz vê todas as peças, com a menor casa ainda legível", () => {
		const pieces = [own, { x: 1120, y: 864 }, { x: 800, y: 1376 }];
		const opens = { ...base, screen: phone, insets: phoneBars, pieces };
		const view = planOpeningViewport(opens);
		assert(view);
		for (const piece of pieces) {
			const { x, y } = at(view, piece);
			expect(x).toBeGreaterThan(phoneBars.left);
			expect(x).toBeLessThan(phone.width);
			expect(y).toBeGreaterThan(phoneBars.top);
			expect(y).toBeLessThan(phone.height - phoneBars.bottom);
		}
		// Espalhadas demais, ficam legíveis em volta do grupo em vez de minúsculas.
		const far = planOpeningViewport({
			...opens,
			pieces: [own, { x: 20, y: 20 }, { x: 2000, y: 1900 }],
		});
		assert(far);
		expect(64 * far.scale).toBeCloseTo(28);
		expect(at(far, own).x).toBeCloseTo((phoneBars.left + phone.width) / 2);
	});

	it("se todas as peças cabem sem folga, nenhuma some atrás das barras", () => {
		const small = { width: 375, height: 667 };
		const insets = { top: 110, right: 0, bottom: 66, left: 62 };
		const pieces = [own, { x: 928, y: 416 }, { x: 800, y: 1376 }];
		const view = planOpeningViewport({
			...base,
			screen: small,
			insets,
			pieces,
		});
		assert(view);
		for (const piece of pieces) {
			expect(at(view, piece).y - 14).toBeGreaterThanOrEqual(insets.top);
			expect(at(view, piece).y + 14).toBeLessThanOrEqual(601);
		}
	});

	it("mostra inteiro o mapa pequeno que já cabe legível", () => {
		const small = { width: 320, height: 320, mapScale: 1 };
		const input = { ...base, map: small, screen: phone, insets: phoneBars };
		expect(planOpeningViewport(input)).toEqual(
			sceneOverviewViewport(small, phone, phoneBars),
		);
	});

	it("sem peça nem chegada, vale o mapa; sem mapa, a casa padrão", () => {
		const input = { ...base, focus: null, screen: phone, insets: null };
		expect(planOpeningViewport(input)).toEqual(
			sceneOverviewViewport(map, phone, null),
		);
		expect(planOpeningViewport({ ...input, map: null })).toBeNull();
	});
});

describe("zoom e giro do aparelho", () => {
	const chosen = { x: -107, y: -483, scale: 2 };

	it("ao girar, mantém o zoom escolhido e o que estava no meio da parte livre", () => {
		const before = { screen: phone, insets: phoneBars };
		const after = { screen: wide, insets: wideBars };
		const view = resizePlanViewport(chosen, before, after);
		assert(view);
		expect(view.scale).toBe(2);
		const middle = {
			x: ((phoneBars.left + phone.width) / 2 - chosen.x) / 2,
			y: ((phoneBars.top + phone.height - phoneBars.bottom) / 2 - chosen.y) / 2,
		};
		expect(view).toEqual(viewportCenteredOn(middle, 2, wide, wideBars));
		expect(resizePlanViewport(view, after, before)).toEqual(chosen);
	});

	it("ignora tela inalterada ou sem dimensões", () => {
		const same = { screen: phone, insets: null };
		const none = { screen: { width: 0, height: 310 }, insets: null };
		expect(resizePlanViewport(chosen, same, same)).toBeNull();
		expect(resizePlanViewport(chosen, same, none)).toBeNull();
	});

	it("os botões aproximam o que está no meio da parte livre", () => {
		const before = viewportCenteredOn(own, 1, phone, phoneBars);
		expect(zoomFreeCenter(before, 2, phone, phoneBars)).toEqual(
			viewportCenteredOn(own, 2, phone, phoneBars),
		);
	});

	it("um painel que cobre a tela toda não conta como área livre", () => {
		const covered = { ...phoneBars, right: 390 };
		expect(viewportCenteredOn({ x: 0, y: 0 }, 1, phone, covered).x).toBe(195);
	});

	it("a pinça afasta até um pouco além do mapa inteiro", () => {
		const overview = sceneOverviewViewport(map, phone, null);
		assert(overview);
		const floor = planZoomFloor(map, phone);
		expect(floor).toBeLessThan(overview.scale);
		expect(floor).toBeGreaterThan(overview.scale / 2);
	});
});
