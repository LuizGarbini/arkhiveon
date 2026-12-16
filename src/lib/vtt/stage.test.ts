import { describe, expect, it } from "vitest";
import { bottomOrder, boxesCross, stackOffsets, stageSides } from "./stage";

const box = (left: number, right: number, top = 116, bottom = 800) => ({
	left,
	right,
	top,
	bottom,
});
const high = { top: 0, bottom: 240 };

describe("palco da mesa", () => {
	it("cada peça começa onde a anterior termina, e quem falta não ocupa lugar", () => {
		const heights = new Map([
			["bar", 100],
			["dice", 46],
			["notice", 80],
		]);
		const at = stackOffsets(["bar", "tools", "dice", "notice"], heights);
		expect([...at.values()]).toEqual([0, 108, 108, 162]);
	});

	it("o centro livre fica entre a ficha, à esquerda, e o painel, à direita", () => {
		expect(stageSides([box(80, 460), box(980, 1428)], 1440, high)).toEqual({
			left: 468,
			right: 468,
		});
	});

	it("sem largura para os dois lados, a ficha arrastável cede", () => {
		expect(stageSides([box(80, 460), box(820, 1268)], 1280, high)).toEqual({
			left: 468,
			right: 468,
		});
		expect(stageSides([box(80, 460), box(640, 1012)], 1024, high)).toEqual({
			left: 0,
			right: 392,
		});
	});

	it("no celular deitado, o teste de morte vem antes dos botões da cena", () => {
		const place = (height: number, name: string) =>
			bottomOrder(height).indexOf(name);
		expect(place(390, "follow")).toBe(place(390, "bar") + 1);
		expect(place(390, "follow")).toBeLessThan(place(390, "tools"));
		expect(place(844, "follow")).toBeGreaterThan(place(844, "tools"));
		expect(new Set(bottomOrder(390))).toEqual(new Set(bottomOrder(844)));
	});

	it("só há cruzamento quando as caixas dividem área, não ao encostar", () => {
		const tool = box(183, 719, 177, 355);
		expect(boxesCross(tool, box(280, 622, 261, 318))).toBe(true);
		expect(boxesCross(tool, box(280, 622, 355, 400))).toBe(false);
		expect(boxesCross(tool, box(754, 833, 209, 253))).toBe(false);
	});

	it("ignora o que está fora da faixa e, no celular, o painel cobre tudo", () => {
		expect(stageSides([box(80, 460, 700)], 1280, high).left).toBe(0);
		expect(stageSides([box(12, 378)], 390, high)).toEqual({
			left: 0,
			right: 0,
		});
	});
});
