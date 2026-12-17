// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	besideMapEnd,
	bottomOrder,
	boxesCross,
	crowdedOut,
	isLying,
	type StagePiece,
	stackOffsets,
	stage,
	stageSides,
} from "./stage";

const box = (left: number, right: number, top = 116, bottom = 800) => ({
	left,
	right,
	top,
	bottom,
});
const high = { top: 0, bottom: 240 };

afterEach(() => vi.unstubAllGlobals());

describe("palco da mesa", () => {
	it("o quadro aberto acima da faixa também ocupa lugar na pilha", () => {
		vi.stubGlobal(
			"ResizeObserver",
			class {
				observe() {}
				disconnect() {}
			},
		);
		const surface = document.createElement("div");
		surface.className = "vtt-surface";
		const put = (name: StagePiece, height: number) => {
			const piece = document.createElement("div");
			piece.dataset.vttStage = name;
			Object.defineProperty(piece, "offsetHeight", { value: height });
			surface.append(piece);
			const leave = stage(name).ref(piece);
			return { piece, leave: () => leave?.() };
		};
		const bar = put("bar", 56);
		const fallen = put("follow", 80);
		const at = () => fallen.piece.style.getPropertyValue("--at");
		expect(at()).toBe("64px");
		const result = put("over", 140);
		expect(at()).toBe("212px");
		result.leave();
		expect(at()).toBe("64px");
		fallen.leave();
		bar.leave();
	});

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

	it("celular em pé encolhido pelo teclado não vira celular deitado", () => {
		expect(isLying(844, 390)).toBe(true);
		expect(isLying(568, 320)).toBe(true);
		expect(isLying(390, 480)).toBe(false);
		expect(isLying(360, 420)).toBe(false);
		expect(isLying(1440, 480)).toBe(false);
	});

	it("o painel ao lado do mapa não cobre a vez no celular deitado", () => {
		const view = (width: number, height: number) => {
			vi.stubGlobal("innerWidth", width);
			vi.stubGlobal("innerHeight", height);
		};
		view(667, 375);
		expect(besideMapEnd(290)).toBe(298);
		view(1440, 900);
		expect(besideMapEnd(290)).toBe(1428);
		vi.unstubAllGlobals();
	});

	it("o CSS do celular deitado usa o mesmo corte", () => {
		const css = readFileSync("src/components/vtt/vtt.css", "utf8");
		const [, query] = css.match(/CELULAR DEITADO:[^@]*@media ([^{]+) \{/) ?? [];
		expect(query).toBe(
			"(min-width: 540px) and (max-width: 1023px) and (max-height: 500px)",
		);
	});

	it("sem altura, os botões esperam antes da faixa, e os testes nunca", () => {
		const heights = new Map([
			["saves", 206],
			["bar", 56],
			["corner", 44],
			["follow", 112],
		]);
		expect(crowdedOut(heights, 500)).toEqual([]);
		expect(crowdedOut(heights, 400)).not.toContain("bar");
		expect(crowdedOut(heights, 400)).toContain("corner");
		expect(crowdedOut(heights, 340)).toContain("bar");
		expect(crowdedOut(heights, 100)).not.toContain("follow");
		expect(crowdedOut(new Map([["bar", 56]]), 10)).toEqual([]);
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
