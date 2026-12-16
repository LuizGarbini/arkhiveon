// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyVisualPreview } from "./visual-preview";

function loadPage(query = "") {
	window.history.replaceState(null, "", `/dashboard${query}`);
	applyVisualPreview();
	return document.documentElement.dataset.visual;
}

afterEach(() => {
	vi.restoreAllMocks();
	window.sessionStorage.clear();
	delete document.documentElement.dataset.visual;
});

describe("Prévia visual da interface", () => {
	it("usa o visual padrão até a adesão e permite desfazer na mesma aba", () => {
		expect(loadPage()).toBeUndefined();
		expect(loadPage("?visual=invalido")).toBeUndefined();
		expect(loadPage("?visual=suave")).toBe("suave");
		expect(loadPage()).toBe("suave");
		expect(loadPage("?visual=atual")).toBeUndefined();
		expect(loadPage()).toBeUndefined();
	});
	it("permite comparar os estilos mesmo com armazenamento bloqueado", () => {
		vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
			throw new Error("bloqueado");
		});
		expect(loadPage("?visual=suave")).toBe("suave");
		expect(loadPage("?visual=atual")).toBeUndefined();
	});
});
