// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LandingProductPreview } from "./landing-product-preview";

afterEach(cleanup);

function demo() {
	render(<LandingProductPreview />);
	return within(
		screen.getByRole("region", {
			name: "Demonstração interativa do Arkhiveon",
		}),
	);
}

function openFromMenu(ui: ReturnType<typeof demo>, label: string) {
	const menu = ui.getByRole("navigation", { name: "Menu da demonstração" });
	fireEvent.click(within(menu).getByRole("button", { name: label }));
}

describe("LandingProductPreview (demo interativa)", () => {
	it("abre na dashboard e o menu troca de tela", () => {
		const ui = demo();
		expect(
			ui.getByText("Crônicas de Vellmora", { selector: "h3" }),
		).toBeTruthy();
		openFromMenu(ui, "Sessões");
		expect(ui.getByText("A biblioteca que respira")).toBeTruthy();
		const menu = ui.getByRole("navigation", { name: "Menu da demonstração" });
		expect(
			within(menu)
				.getByRole("button", { name: "Sessões" })
				.getAttribute("aria-current"),
		).toBe("page");
	});

	it("dano no grupo aparece na barra de vida e não passa de zero", () => {
		const ui = demo();
		openFromMenu(ui, "Personagens");
		const hit = ui.getByRole("button", { name: "Aplicar 5 de dano em Sael" });
		fireEvent.click(hit);
		expect(ui.getByText("35/45")).toBeTruthy();
		for (let i = 0; i < 10; i++) fireEvent.click(hit);
		expect(ui.getByText("0/45")).toBeTruthy();
		expect((hit as HTMLButtonElement).disabled).toBe(true);
	});

	it("concluir uma missão tira ela das ativas da dashboard", () => {
		const ui = demo();
		expect(ui.getByText("3 ativas")).toBeTruthy();
		openFromMenu(ui, "Missões");
		fireEvent.click(ui.getAllByRole("button", { name: "Concluir" })[0]);
		openFromMenu(ui, "Dashboard");
		expect(ui.getByText("2 ativas")).toBeTruthy();
	});

	it("registrar sessão cria um rascunho no topo do diário", () => {
		const ui = demo();
		fireEvent.click(ui.getByRole("button", { name: "Registrar Sessão" }));
		expect(ui.getByText("Sessão 13 · sem título")).toBeTruthy();
		expect(ui.getByText("Rascunho")).toBeTruthy();
	});

	it("a busca do mundo filtra os registros", () => {
		const ui = demo();
		openFromMenu(ui, "NPCs");
		fireEvent.change(ui.getByPlaceholderText("Buscar em NPCs…"), {
			target: { value: "ravena" },
		});
		expect(ui.getByText("Capitã Ravena")).toBeTruthy();
		expect(ui.queryByText("Barão Aldric")).toBeNull();
	});
});
