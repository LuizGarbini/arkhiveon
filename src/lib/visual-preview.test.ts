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
	it("ativa o visual suave apenas no painel durante a navegação", () => {
		expect(loadPage()).toBe("suave");
		expect(loadPage("?visual=invalido")).toBe("suave");
		applyVisualPreview("/characters", "");
		expect(document.documentElement.dataset.visual).toBeUndefined();
		applyVisualPreview("/dashboard/", "");
		expect(document.documentElement.dataset.visual).toBe("suave");
		expect(window.sessionStorage.length).toBe(0);
	});
	it("mantém a escolha explícita na mesma aba", () => {
		expect(loadPage("?visual=atual")).toBeUndefined();
		expect(loadPage()).toBeUndefined();
		expect(loadPage("?visual=suave")).toBe("suave");
		expect(loadPage()).toBe("suave");
		expect(loadPage("?visual=atual")).toBeUndefined();
		expect(loadPage()).toBeUndefined();
	});
	it("permite comparar os estilos mesmo com armazenamento bloqueado", () => {
		vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
			throw new Error("bloqueado");
		});
		expect(loadPage()).toBe("suave");
		expect(loadPage("?visual=suave")).toBe("suave");
		expect(loadPage("?visual=atual")).toBeUndefined();
	});
});
