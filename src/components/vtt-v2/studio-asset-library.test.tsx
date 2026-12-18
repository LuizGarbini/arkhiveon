// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AssetLibrary } from "./studio-controls";

afterEach(cleanup);

it("abre um pacote, lista só as peças dele e volta às outras coleções", () => {
	const onPick = vi.fn();
	render(<AssetLibrary onPick={onPick} picked="crypt-bell" />);
	expect(screen.queryByRole("button", { name: "Sino de bronze" })).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: /Abrir coleção Cripta/ }));
	expect(document.activeElement).toBe(
		screen.getByRole("heading", { name: "Cripta" }),
	);
	const bell = screen.getByRole("button", { name: "Sino de bronze" });
	expect(bell.getAttribute("aria-pressed")).toBe("true");
	expect(screen.queryByRole("button", { name: "Mesa da taverna" })).toBeNull();
	fireEvent.click(bell);
	expect(onPick).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({ id: "crypt-bell" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Voltar às coleções" }));
	expect(
		screen.getByRole("button", { name: /Abrir coleção Taverna/ }),
	).toBeTruthy();
});

it("busca por nome sem acento e mostra os objetos no pacote correspondente", async () => {
	render(<AssetLibrary onPick={vi.fn()} picked={null} />);
	fireEvent.change(screen.getByRole("searchbox", { name: "Buscar objetos" }), {
		target: { value: "sarcofago" },
	});
	const crypt = await screen.findByRole("region", { name: "Cripta" });
	expect(within(crypt).getByRole("button", { name: "Sarcófago" })).toBeTruthy();
	expect(screen.queryByRole("button", { name: /Abrir coleção/ })).toBeNull();
	expect(screen.queryByRole("button", { name: "Mesa da taverna" })).toBeNull();
});

it("continua destacando a primeira peça no tutorial", () => {
	render(<AssetLibrary onPick={vi.fn()} picked={null} guided />);
	const first = screen.getByRole("button", { name: "Mesa da taverna" });
	expect(first.getAttribute("data-guide-highlight")).toBe("control");
	expect(screen.getByRole("region", { name: "Taverna" }).contains(first)).toBe(
		true,
	);
});
