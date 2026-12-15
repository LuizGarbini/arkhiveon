import { assert, describe, expect, it } from "vitest";
import { cameraCenteredOn } from "./camera-pull";
import {
	resizePlanViewport,
	sceneOverviewViewport,
	VTT_TOOLBAR_INSET_PX,
} from "./viewport";

const map = { width: 1152, height: 768, mapScale: 1 };
const phone = { width: 390, height: 844 };
const wide = { width: 844, height: 390 };
const fit = sceneOverviewViewport(map, phone, true);
assert(fit);
describe("redimensionamento da planta", () => {
	it.each([wide, { width: 320, height: 665 }, { width: 1440, height: 900 }])(
		"mantém o mapa completo e fora da barra de ferramentas em $width × $height",
		(after) => {
			const view = resizePlanViewport(fit, phone, after, map);
			assert(view);
			expect(view).toEqual(sceneOverviewViewport(map, after, true));
			expect(view.x).toBeGreaterThanOrEqual(VTT_TOOLBAR_INSET_PX);
			expect(view.y).toBeGreaterThanOrEqual(132);
			expect(view.x + map.width * view.scale).toBeLessThanOrEqual(
				after.width - 16,
			);
			expect(view.y + map.height * view.scale).toBeLessThanOrEqual(
				after.height - 76,
			);
			expect(resizePlanViewport(view, after, phone, map)).toEqual(fit);
		},
	);
	it("conserva o foco puxado pelo mestre mesmo quando o zoom equivale ao mapa inteiro", () => {
		const focus = { x: 110, y: 680 };
		const from = cameraCenteredOn(focus, fit.scale, phone);
		expect(resizePlanViewport(from, phone, wide, map)).toEqual(
			cameraCenteredOn(focus, fit.scale, wide),
		);
	});
	it("não reposiciona um mapa vazio sem gestos e respeita o pan depois do primeiro gesto", () => {
		const initial = { x: VTT_TOOLBAR_INSET_PX, y: 132, scale: 1 };
		expect(resizePlanViewport(initial, phone, wide, null)).toBeNull();
		const from = { x: -107, y: -483, scale: 2 };
		expect(resizePlanViewport(from, phone, wide, null)).toEqual({
			x: 120,
			y: -710,
			scale: 2,
		});
	});
	it("ignora tela inalterada ou sem dimensões", () => {
		expect(resizePlanViewport(fit, phone, phone, map)).toBeNull();
		expect(
			resizePlanViewport(fit, phone, { width: 0, height: 310 }, map),
		).toBeNull();
	});
});
