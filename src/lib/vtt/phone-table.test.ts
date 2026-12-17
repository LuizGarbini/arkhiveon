// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeTopmost, keyboardHeight, phoneTable } from "./phone-table";

describe("altura do teclado", () => {
	const view = (height: number, offsetTop = 0, scale = 1) => ({
		height,
		offsetTop,
		scale,
	});
	it("conta só o que cobre, e só com alguém digitando", () => {
		expect(keyboardHeight(view(510), 844, true)).toBe(334);
		expect(keyboardHeight(view(510), 844, false)).toBe(0);
		expect(keyboardHeight(null, 844, true)).toBe(0);
	});
	it("ignora a barra do navegador e a lupa", () => {
		expect(keyboardHeight(view(780), 844, true)).toBe(0);
		expect(keyboardHeight(view(420, 0, 2), 844, true)).toBe(0);
	});
	it("desconta o quanto o iPhone empurrou a página", () => {
		expect(keyboardHeight(view(510, 100), 844, true)).toBe(234);
	});
});

it("no iPhone, desfaz o empurrão e mede pela mesa, não pela janela encolhida", () => {
	const viewport = Object.assign(new EventTarget(), {
		height: 714,
		offsetTop: 0,
		scale: 1,
	});
	vi.stubGlobal("visualViewport", viewport);
	vi.stubGlobal("innerHeight", 384);
	const back = vi.fn(() => {
		viewport.offsetTop = 0;
	});
	vi.stubGlobal("scrollTo", back);
	const table = document.createElement("div");
	Object.defineProperty(table, "offsetHeight", { value: 714 });
	const field = document.createElement("input");
	field.scrollIntoView = vi.fn();
	document.body.append(table, field);
	const leave = phoneTable(table);
	const root = document.documentElement;
	field.focus();
	Object.assign(viewport, { height: 384, offsetTop: 330 });
	viewport.dispatchEvent(new Event("resize"));
	expect(back).toHaveBeenCalledWith(0, 0);
	expect(root.style.getPropertyValue("--vtt-keyboard")).toBe("330px");
	field.blur();
	Object.assign(viewport, { height: 714, offsetTop: 40 });
	viewport.dispatchEvent(new Event("resize"));
	expect(back).toHaveBeenCalledTimes(2);
	expect(root.hasAttribute("data-vtt-keyboard")).toBe(false);
	leave?.();
	document.body.replaceChildren();
	vi.unstubAllGlobals();
});

describe("botão Voltar", () => {
	// O jsdom não mede nada: tudo o que está na página conta como à vista.
	beforeEach(() => {
		vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
			{},
		] as unknown as DOMRectList);
		vi.stubGlobal("matchMedia", () => ({ matches: true }));
	});
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		document.body.replaceChildren();
		window.history.replaceState(null, "");
	});

	const closable = () => {
		const button = document.createElement("button");
		button.dataset.vttBack = "";
		const onClick = vi.fn(() => button.remove());
		button.addEventListener("click", onClick);
		document.body.append(button);
		return onClick;
	};

	it("fecha primeiro o que está por cima", () => {
		expect(closeTopmost()).toBe(false);
		const under = closable();
		const dialog = document.createElement("div");
		dialog.setAttribute("role", "dialog");
		dialog.addEventListener("keydown", ({ key }) => {
			if (key === "Escape") dialog.remove();
		});
		document.body.append(dialog);
		expect(closeTopmost()).toBe(true);
		expect(dialog.isConnected).toBe(false);
		expect(under).not.toHaveBeenCalled();
		expect(closeTopmost()).toBe(true);
		expect(under).toHaveBeenCalledOnce();
	});

	it("não prende a pessoa quando o que está aberto não fecha", () => {
		const back = vi.spyOn(window.history, "back").mockReturnValue();
		const stuck = document.createElement("button");
		stuck.dataset.vttBack = "";
		const root = document.createElement("div");
		document.body.append(stuck, root);
		const leave = phoneTable(root);
		document.body.click();
		for (let press = 0; press < 4; press++)
			window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
		expect(back).toHaveBeenCalledOnce();
		leave?.();
	});

	it("com algo aberto fecha e fica; sem nada aberto sai", () => {
		const back = vi.spyOn(window.history, "back").mockReturnValue();
		const root = document.createElement("div");
		document.body.append(root);
		const leave = phoneTable(root);
		const router = vi.fn();
		window.addEventListener("popstate", router);
		const press = () =>
			window.dispatchEvent(new PopStateEvent("popstate", { state: null }));

		const onClick = closable();
		document.body.click();
		expect(window.history.state).toHaveProperty("vttGuard");
		press();
		expect(onClick).toHaveBeenCalledOnce();
		expect(back).not.toHaveBeenCalled();
		press();
		expect(back).toHaveBeenCalledOnce();
		expect(router).not.toHaveBeenCalled();

		window.removeEventListener("popstate", router);
		leave?.();
		expect(document.documentElement.hasAttribute("data-vtt-table")).toBe(false);
	});
});

it('mirando a magia com o celular deitado, "Colocar área" do 3D continua à vista', () => {
	const css = readFileSync("src/components/vtt/vtt.css", "utf8");
	const hidden = /has\(\[data-vtt-spell-aim\]\)\s*(:is\([\s\S]*?\))\s*\{/.exec(
		css,
	)?.[1];
	const bar = document.createElement("div");
	bar.dataset.vttStage = "bar";
	expect(bar.matches(hidden as string)).toBe(true);
	bar.dataset.vttAreaBar = "";
	expect(bar.matches(hidden as string)).toBe(false);
});
