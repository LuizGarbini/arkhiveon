// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ListLayout } from "./list-layout";

vi.mock("@/lib/use-shortcut-viewport", () => ({
	useShortcutViewport: () => false,
}));

afterEach(cleanup);

describe("ListLayout", () => {
	it("mostra somente a busca quando não existem filtros", () => {
		render(<ListLayout filterGroups={[]} />);
		expect(screen.getByRole("searchbox")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
	});

	it("preserva as ações da listagem quando não há filtros", () => {
		render(<ListLayout toolbarEnd={<button type="button">Lista</button>} />);
		expect(screen.getByRole("button", { name: "Lista" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
	});

	it("abre os filtros em um popover e permite limpar as opções ativas", async () => {
		const onClearFilters = vi.fn();
		const { container } = render(
			<ListLayout
				activeFilters={{ classe: "ladino" }}
				filterGroups={[
					{
						id: "classe",
						label: "Classe",
						options: [{ value: "ladino", label: "Ladino" }],
					},
				]}
				onClearFilters={onClearFilters}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: /Filtros/ }));
		const panel = await screen.findByRole("dialog", { name: "Filtros" });
		expect(container.contains(panel)).toBe(false);
		fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
		expect(onClearFilters).toHaveBeenCalledOnce();
	});
});
