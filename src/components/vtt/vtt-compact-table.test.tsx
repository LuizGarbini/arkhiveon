// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { COMPACT_TABLE } from "./use-compact-table";
import { VTTToolbar } from "./vtt-toolbar";
import { VTTZoomControls } from "./vtt-zoom-controls";

const PHONE = "(max-width: 639px)";

function phone(upright: boolean) {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query === COMPACT_TABLE || (upright && query === PHONE),
		media: query,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	}));
}

beforeEach(() => {
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
	useVTTStore.setState({ isGM: true, isCoGM: false, activeTool: "select" });
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	useVTTStore.setState({ isGM: false, activeTool: "select", scenes: [] });
});

const open = () =>
	fireEvent.click(
		screen.getByRole("button", { name: /^Ferramentas\. Em uso/ }),
	);

const everywhere = [
	"Selecionar e mover vários",
	"Mover a câmera com o botão direito",
	"Régua de Medição",
	"Moldes de magia",
	"Ponteiro Laser (Ping)",
	"Névoa de Guerra",
	"Notas",
	"Movimentos dos tokens",
	"Configurações do Grid",
	"Camada do Mapa",
	"Camada de Tokens",
	"Camada do Mestre",
];

it("no celular em pé, toda ferramenta do mestre continua a um toque", async () => {
	phone(true);
	render(<VTTToolbar />);
	expect(screen.getByRole("button", { name: "Combate" })).toBeTruthy();
	expect(screen.getByRole("button", { name: /Rolagens e chat/ })).toBeTruthy();
	open();
	for (const name of everywhere)
		expect(await screen.findByRole("button", { name })).toBeTruthy();
	expect(screen.queryByRole("button", { name: "Parede" })).toBeNull();
});

it("deitado, Luz e Parede continuam disponíveis", async () => {
	phone(false);
	render(<VTTToolbar />);
	open();
	expect(await screen.findByRole("button", { name: "Luz" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "Parede" })).toBeTruthy();
});

it("escolher troca a ferramenta e o botão diz qual está em uso", async () => {
	phone(true);
	render(<VTTToolbar />);
	open();
	fireEvent.click(
		await screen.findByRole("button", { name: "Régua de Medição" }),
	);
	expect(useVTTStore.getState().activeTool).toBe("ruler");
	expect(
		screen.getByRole("button", { name: "Ferramentas. Em uso: Régua" }),
	).toBeTruthy();
});

it("com o painel aberto, o toque que o fecha não chega ao mapa", async () => {
	phone(true);
	render(<VTTToolbar />);
	expect(document.querySelector("[data-base-ui-inert]")).toBeNull();
	open();
	await screen.findByRole("button", { name: "Notas" });
	expect(
		document.querySelector('[role="presentation"][data-base-ui-inert]'),
	).toBeTruthy();
});

it("o jogador não vê no painel o que é do mestre", async () => {
	phone(true);
	useVTTStore.setState({ isGM: false });
	render(<VTTToolbar />);
	open();
	expect(await screen.findByRole("button", { name: "Notas" })).toBeTruthy();
	for (const name of ["Névoa de Guerra", "Camada do Mestre"])
		expect(screen.queryByRole("button", { name })).toBeNull();
});

it("os ajustes da câmera abrem e fecham sem sumir com nenhum", () => {
	phone(true);
	useVTTStore.setState({
		scenes: [{ id: "cena", name: "Cena", width: 800, height: 600 }] as never,
		activeSceneId: "cena",
	});
	render(
		<div className="vtt-surface">
			<VTTZoomControls />
		</div>,
	);
	expect(screen.queryByRole("button", { name: "Aumentar zoom" })).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Ajustes da câmera" }));
	for (const name of ["Enquadrar mapa", "Diminuir zoom", "Aumentar zoom"])
		expect(screen.getByRole("button", { name })).toBeTruthy();
});
