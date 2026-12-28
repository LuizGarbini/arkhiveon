// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { setRailWide } from "@/lib/vtt/toolbar-rail";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTToolbar } from "./vtt-toolbar";

afterEach(() => {
	cleanup();
	setRailWide(true);
	useVTTStore.setState({ isGM: false, activeTool: "select" });
});

describe("barra de ferramentas com nomes", () => {
	it("mostra o nome e o grupo de cada controle", () => {
		useVTTStore.setState({ isGM: true });
		render(<VTTToolbar />);
		for (const text of [
			"Ferramentas",
			"Preparar o mapa",
			"Painéis",
			"Camada em edição",
			"Mover mapa",
			"Áreas de magia",
			"Sinalizar",
			"Paredes",
			"Grade",
			"Mestre",
		])
			expect(screen.getByText(text)).toBeTruthy();
	});

	it("o jogador não vê os grupos do mestre", () => {
		render(<VTTToolbar />);
		expect(screen.queryByText("Preparar o mapa")).toBeNull();
		expect(screen.queryByText("Camada em edição")).toBeNull();
		expect(screen.getByText("Régua")).toBeTruthy();
	});

	it("recolhe para só ícones e volta, sem perder os nomes acessíveis", () => {
		useVTTStore.setState({ isGM: true });
		render(<VTTToolbar />);
		fireEvent.click(
			screen.getByRole("button", { name: "Recolher os controles" }),
		);
		expect(screen.queryByText("Preparar o mapa")).toBeNull();
		expect(
			screen.getByRole("button", { name: "Régua de Medição" }),
		).toBeTruthy();
		expect(localStorage.getItem("arkhiveon:vtt-rail")).toBe("narrow");
		fireEvent.click(
			screen.getByRole("button", { name: "Mostrar o nome dos controles" }),
		);
		expect(screen.getByText("Preparar o mapa")).toBeTruthy();
	});

	it("escolher um controle troca a ferramenta", () => {
		render(<VTTToolbar />);
		fireEvent.click(screen.getByRole("button", { name: "Régua de Medição" }));
		expect(useVTTStore.getState().activeTool).toBe("ruler");
	});
});
