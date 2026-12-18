// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { VTTInitiativeStrip } from "./vtt-initiative-strip";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const point = { x: 10, y: 20 };
const tokens: StudioToken[] = [
	{
		id: "elara",
		name: "Elara",
		point,
		identityPortrait: "/elara.png",
		figure: "scout",
	},
	{ id: "lobo", name: "Lobo", point, figure: "wolf" },
	{ id: "nara", name: "Nara", point },
	{
		id: "secret",
		name: "Rei oculto",
		point,
		viewerHidden: true,
		portrait: "/segredo.png",
	},
];
function props() {
	return {
		tokens,
		round: 2,
		tokenId: "elara",
		isGM: false,
		onSelect: vi.fn(),
		onLocate: vi.fn(),
		combatants: tokens.map(({ id }, i) => ({
			id: `c-${id}`,
			tokenId: id,
			dex: null,
			initiative: [100, 0, -5, null][i],
			sortKey: i,
		})),
	};
}

it("mantém o retrato quando há miniatura e usa a figura ou iniciais quando a imagem falha", () => {
	const urls: string[] = [];
	vi.stubGlobal(
		"Image",
		class {
			onload?: () => void;
			onerror?: () => void;
			set src(url: string) {
				urls.push(url);
				if (url === "/elara.png") this.onload?.();
				else this.onerror?.();
			}
		},
	);
	const options = props();
	const { rerender } = render(<VTTInitiativeStrip {...options} />);
	const hero = screen.getByRole("button", {
		name: "Enquadrar Elara, iniciativa 100",
	});
	expect(hero.querySelector("img")?.getAttribute("src")).toBe("/elara.png");
	expect(urls).toEqual(["/elara.png"]);
	expect(screen.getByText("NA")).toBeTruthy();
	expect(screen.getByText("0")).toBeTruthy();
	expect(screen.getByText("-5")).toBeTruthy();
	rerender(
		<VTTInitiativeStrip
			{...options}
			tokens={[{ ...tokens[0], identityPortrait: "/erro.png" }]}
		/>,
	);
	expect(hero.querySelector("img")).toBeNull();
	expect(
		hero
			.querySelector("[data-slot=avatar-fallback] span")
			?.getAttribute("style"),
	).toContain("background-position");
});

it("separa o turno da seleção e permite navegar sem mudar a câmera ou roubar o foco", () => {
	const options = props();
	const { rerender } = render(
		<VTTInitiativeStrip {...options} selection={["lobo"]} />,
	);
	const hero = screen.getByRole("button", { name: /Enquadrar Elara/ });
	const wolf = screen.getByRole("button", { name: /Enquadrar Lobo/ });
	expect(wolf.getAttribute("aria-pressed")).toBe("true");
	expect(hero.closest("li")?.getAttribute("aria-current")).toBe("step");
	hero.focus();
	fireEvent.keyDown(hero, { key: "ArrowRight" });
	expect(document.activeElement).toBe(wolf);
	expect(options.onSelect).not.toHaveBeenCalled();
	fireEvent.click(wolf);
	expect(options.onSelect).toHaveBeenCalledWith("lobo");
	fireEvent.click(
		screen.getByRole("button", { name: "Vez de Elara. Localizar no mapa" }),
	);
	expect(options.onLocate).toHaveBeenCalledWith("elara");
	wolf.focus();
	rerender(<VTTInitiativeStrip {...options} tokenId="nara" />);
	expect(document.activeElement).toBe(wolf);
	expect(screen.getByText("Vez de Nara")).toBeTruthy();
});

it("retira a identidade secreta ao trocar para a prévia e mantém a fila apenas para leitura", () => {
	const options = { ...props(), tokenId: "secret" };
	const { container, rerender } = render(
		<VTTInitiativeStrip {...options} isGM />,
	);
	const hidden = screen.getByRole("button", {
		name: "Enquadrar Rei oculto, oculto para jogadores",
	});
	expect(hidden.textContent).toContain("–");
	rerender(<VTTInitiativeStrip {...options} disableSelection />);
	expect(container.innerHTML).not.toMatch(/Rei oculto|segredo\.png/);
	expect(screen.getByText("Vez do mestre")).toBeTruthy();
	expect(container.querySelector("[aria-current]")).toBeNull();
	expect(screen.queryByRole("button", { name: "Próximo turno" })).toBeNull();
	expect(screen.queryByRole("button", { name: "Seguir turnos" })).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: /Enquadrar Elara/ }));
	expect(options.onSelect).not.toHaveBeenCalled();
});

it("permite ao mestre corrigir a vez e indica a passagem de rodada", () => {
	const options = props();
	const previous = vi
		.spyOn(useCombatStore.getState(), "previous")
		.mockResolvedValue(true);
	const next = vi
		.spyOn(useCombatStore.getState(), "next")
		.mockResolvedValue(true);
	const { rerender } = render(
		<VTTInitiativeStrip {...options} isGM round={1} />,
	);
	const back = screen.getByRole("button", { name: "Turno anterior" });
	const forward = screen.getByRole("button", { name: "Próximo turno" });
	expect(back.hasAttribute("disabled")).toBe(true);
	expect(forward.textContent).toContain("Lobo");
	rerender(<VTTInitiativeStrip {...options} isGM tokenId="secret" />);
	expect(forward.textContent).toContain("Rodada 3");
	expect(forward.textContent).toContain("Elara");
	expect(back.getAttribute("title")).toContain("Nara");
	fireEvent.click(back);
	fireEvent.click(forward);
	expect(previous).toHaveBeenCalledOnce();
	expect(next).toHaveBeenCalledOnce();
	expect(options.onSelect).not.toHaveBeenCalled();
});
it("omite o próximo adversário secreto e as duas ações do mestre ao entrar na prévia", () => {
	const options = { ...props(), tokenId: "nara" };
	const { container, rerender } = render(
		<VTTInitiativeStrip {...options} isGM />,
	);
	expect(
		screen.getByRole("button", { name: "Próximo turno" }).textContent,
	).toContain("Rei oculto");
	rerender(<VTTInitiativeStrip {...options} disableSelection />);
	expect(container.innerHTML).not.toMatch(/Rei oculto|segredo.png/);
	expect(screen.queryByRole("button", { name: "Turno anterior" })).toBeNull();
	expect(screen.queryByRole("button", { name: "Próximo turno" })).toBeNull();
});
