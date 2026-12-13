// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import StudioDiceTray from "./studio-dice-tray";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it("adianta a rolagem em preparação e mantém o total e os d20 visíveis até fechar", async () => {
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(500);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
	const postMessage = vi.fn();
	const terminate = vi.fn();
	vi.stubGlobal(
		"Worker",
		class {
			postMessage = postMessage;
			terminate = terminate;
		},
	);
	const close = vi.fn();
	const settle = vi.fn();
	render(
		<StudioDiceTray
			dice={[
				{ sides: 20, landed: 4, keep: "discarded" },
				{ sides: 20, landed: 18, keep: "kept" },
			]}
			total={23}
			seed={1}
			onClose={close}
			onSettle={settle}
		/>,
	);

	expect(postMessage).toHaveBeenCalledWith(
		expect.objectContaining({
			seed: 1,
			dice: expect.arrayContaining([{ sides: 20, landed: 18, keep: "kept" }]),
		}),
	);
	fireEvent.click(screen.getByRole("button", { name: "Ver resultado" }));
	await Promise.resolve();
	expect(terminate).toHaveBeenCalledOnce();
	expect(screen.getByText("Resultado: 23")).toBeTruthy();
	expect(screen.getByText("18 mantido")).toBeTruthy();
	expect(screen.getByText(/4 descartado/)).toBeTruthy();
	expect(settle).toHaveBeenCalledOnce();
	expect(close).not.toHaveBeenCalled();

	fireEvent.click(screen.getByRole("button", { name: "Fechar rolagem" }));
	expect(close).toHaveBeenCalledOnce();
	expect(settle).toHaveBeenCalledOnce();
});

it("mostra a fórmula e o total mesmo sem peças físicas para o dado", () => {
	const settle = vi.fn();
	render(
		<StudioDiceTray
			dice={[]}
			total={7}
			seed={1}
			context={{ formula: "1d7", shownCount: 0, rolledCount: 1 }}
			onClose={vi.fn()}
			onSettle={settle}
		/>,
	);
	expect(screen.getByText("Resultado: 7")).toBeTruthy();
	expect(screen.getByText("1d7")).toBeTruthy();
	expect(settle).toHaveBeenCalledOnce();
});
