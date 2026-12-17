import { describe, expect, it, vi } from "vitest";
import {
	COMPACT_VISIBLE_CONDITIONS,
	canSeeTokenStatus,
	summarizeConditions,
	toggleCondition,
} from "./conditions";
import {
	createStatusLongPress,
	STATUS_LONG_PRESS_MS,
} from "./status-long-press";
import { sceneOverviewViewport, VTT_TOOLBAR_INSET_PX } from "./viewport";

describe("status compacto (celular)", () => {
	it("mantém todos os discos ativos visíveis ao redor do anel sem '+N'", () => {
		const s = summarizeConditions(
			["envenenado", "caido", "cego"],
			COMPACT_VISIBLE_CONDITIONS,
		);
		expect(s.visible.map((c) => c.id)).toEqual(["envenenado", "caido", "cego"]);
		expect(s.overflow).toBe(0);
	});
	it("um status só: sem '+N'", () => {
		expect(summarizeConditions(["cego"], 1).overflow).toBe(0);
	});
});

describe("toggleCondition / canSeeTokenStatus", () => {
	it("liga e desliga sem repetir", () => {
		expect(toggleCondition(["a", "a"], "b")).toEqual(["a", "b"]);
		expect(toggleCondition(["a", "b"], "a")).toEqual(["b"]);
		expect(toggleCondition(null, "a")).toEqual(["a"]);
	});
	it("jogador não vê oculto nem camada do mestre; mestre vê tudo", () => {
		expect(canSeeTokenStatus({ layer: "token", isHidden: false }, false)).toBe(
			true,
		);
		expect(canSeeTokenStatus({ layer: "token", isHidden: true }, false)).toBe(
			false,
		);
		expect(canSeeTokenStatus({ layer: "gm", isHidden: false }, false)).toBe(
			false,
		);
		expect(canSeeTokenStatus({ layer: "gm", isHidden: true }, true)).toBe(true);
	});
});

describe("toque longo", () => {
	it("dispara após 500ms parado e avisa no fim do toque", () => {
		vi.useFakeTimers();
		const fire = vi.fn();
		const lp = createStatusLongPress(fire);
		lp.start("t1", 10, 10);
		lp.move(13, 12);
		vi.advanceTimersByTime(STATUS_LONG_PRESS_MS);
		expect(fire).toHaveBeenCalledWith("t1");
		expect(lp.end()).toBe(true);
		expect(lp.end()).toBe(false);
		vi.useRealTimers();
	});
	it("arrastar ou soltar antes cancela", () => {
		vi.useFakeTimers();
		const fire = vi.fn();
		const lp = createStatusLongPress(fire);
		lp.start("t1", 10, 10);
		lp.move(40, 10);
		vi.advanceTimersByTime(1000);
		lp.start("t1", 10, 10);
		vi.advanceTimersByTime(200);
		expect(lp.end()).toBe(false);
		vi.advanceTimersByTime(1000);
		expect(fire).not.toHaveBeenCalled();
		vi.useRealTimers();
	});
});

describe("enquadramento do mapa", () => {
	it("encaixa as dimensões com escala entre as ferramentas no celular", () => {
		const map = { width: 4000, height: 3000, mapScale: 2 };
		const frame = sceneOverviewViewport(map, { width: 390, height: 844 }, null);
		expect(frame?.x).toBeCloseTo(VTT_TOOLBAR_INSET_PX);
		expect(frame?.scale).toBeLessThan(0.1);
		expect((frame?.x ?? 0) + 8000 * (frame?.scale ?? 0)).toBeCloseTo(374);
	});

	it("centraliza a vista do jogador e aguarda uma área de desenho válida", () => {
		const map = { width: 1200, height: 800, mapScale: 1 };
		const none = { top: 0, right: 0, bottom: 0, left: 0 };
		const frame = sceneOverviewViewport(
			map,
			{ width: 1440, height: 900 },
			none,
		);
		expect((frame?.x ?? 0) + 600 * (frame?.scale ?? 0)).toBeCloseTo(720);
		expect(
			sceneOverviewViewport(map, { width: 0, height: 0 }, none),
		).toBeNull();
	});
});
