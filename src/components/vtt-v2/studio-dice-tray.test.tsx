// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import StudioDiceTray from "./studio-dice-tray";

const physics = vi.hoisted(() => ({ simulate: vi.fn() }));
vi.mock("./studio-dice-physics", async (importOriginal) => ({
	...(await importOriginal<typeof import("./studio-dice-physics")>()),
	simulateDiceTray: physics.simulate,
}));

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it("adianta a rolagem em preparação e mantém o total e os d20 visíveis até fechar", () => {
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(500);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
	physics.simulate.mockImplementation(() => new Promise(() => {}));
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

	fireEvent.click(screen.getByRole("button", { name: "Ver resultado" }));
	expect(screen.getByText("Resultado: 23")).toBeTruthy();
	expect(screen.getByText("18 mantido")).toBeTruthy();
	expect(screen.getByText(/4 descartado/)).toBeTruthy();
	expect(settle).toHaveBeenCalledOnce();
	expect(close).not.toHaveBeenCalled();

	fireEvent.click(screen.getByRole("button", { name: "Fechar rolagem" }));
	expect(close).toHaveBeenCalledOnce();
	expect(settle).toHaveBeenCalledOnce();
});
