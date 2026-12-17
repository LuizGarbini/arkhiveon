// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Campaign, Character } from "@/lib/store/types";
import VTTNewCharacter from "./vtt-new-character";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "mestra" } }) }));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));
afterEach(cleanup);

const campaign = (system: string) =>
	useRPGStore.setState({
		campaigns: [{ id: "mesa", system }] as Campaign[],
		characters: [],
	});

it("cria um personagem pronto na mesa e, ao repetir, reaproveita o id", async () => {
	campaign("dnd5e");
	const create = vi
		.fn()
		.mockRejectedValueOnce(new Error("A conexão caiu."))
		.mockResolvedValue(undefined);
	useRPGStore.setState({ createCharacter: create });
	render(<VTTNewCharacter campaignId="mesa" empty />);
	const use = screen.getByRole("button", { name: "Usar Marta Cordame" });
	await act(async () => fireEvent.click(use));
	expect(screen.getByRole("alert").textContent).toBe("A conexão caiu.");
	await act(async () => fireEvent.click(use));
	expect(screen.queryByRole("alert")).toBeNull();
	const [first, second] = create.mock.calls;
	expect(second[0]).toBe(first[0]);
	expect(second[1]).toMatchObject({
		characterName: "Marta Cordame",
		level: 1,
		createdBy: "mestra",
	});
});

it("esconde quem já está na campanha e só oferece prontos no D&D 5e", () => {
	campaign("dnd5e");
	useRPGStore.setState({
		characters: [{ characterName: "Marta Cordame" }] as Character[],
	});
	render(<VTTNewCharacter campaignId="mesa" empty={false} />);
	fireEvent.click(screen.getByRole("button", { name: "Novo personagem" }));
	expect(
		screen.queryByRole("button", { name: "Usar Marta Cordame" }),
	).toBeNull();
	expect(screen.getAllByRole("button", { name: /^Usar/ }).length).toBe(3);
	cleanup();
	campaign("ordem_paranormal");
	render(<VTTNewCharacter campaignId="mesa" empty />);
	expect(screen.queryByRole("button", { name: /^Usar/ })).toBeNull();
	expect(screen.getByText("Criar personagem")).toBeTruthy();
});
