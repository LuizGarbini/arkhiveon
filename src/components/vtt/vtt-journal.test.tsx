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
import type { CampaignLetter } from "@/lib/vtt/campaign-letters";
import { VTTJournal } from "./vtt-journal";

const api = vi.hoisted(() => ({
	watch: vi.fn(),
	stop: vi.fn(),
	store: vi.fn(),
}));
vi.mock("@/lib/vtt/campaign-letters", () => ({
	watchCampaignLetters: api.watch,
}));
vi.mock("@/lib/store", () => ({ useRPGStore: api.store }));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/components/entity-links", () => ({
	EntityLinkChips: ({
		links,
		hideMissing,
		openInNewTab,
	}: {
		links: unknown[];
		hideMissing: boolean;
		openInNewTab: boolean;
	}) =>
		hideMissing && openInNewTab && links.length ? (
			<span>Referência disponível</span>
		) : null,
}));

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

const letter: CampaignLetter = {
	id: "1",
	title: "À capitã",
	body: "Procure a vigília.\nTraga o sino.",
	entity_links: [{ id: "a", entityKind: "location", entityId: "b" }],
	shared_at: "2026-12-04T14:00:00.000Z",
};
const second = {
	...letter,
	id: "2",
	title: "Outro recado",
	body: "No farol.",
	shared_at: null,
};
function view(isGM = false, campaignId = "mesa", open = true) {
	return (
		<VTTJournal
			isGM={isGM}
			campaignId={campaignId}
			open={open}
			onOpenChange={vi.fn()}
		/>
	);
}
function send(letters: CampaignLetter[] | null) {
	act(() => api.watch.mock.calls.at(-1)?.[1](letters));
}

it("o jogador só consulta cartas compartilhadas e busca inclusive no corpo sem acento", async () => {
	api.watch.mockReturnValue(api.stop);
	const { rerender } = render(view());
	await screen.findByText("Carregando cartas…");
	expect(api.store).not.toHaveBeenCalled();
	expect(screen.queryByText("Onde paramos")).toBeNull();
	expect(api.watch).toHaveBeenCalledWith("mesa", expect.any(Function));
	send([letter, second]);
	const search = screen.getByRole("searchbox", {
		name: "Cartas compartilhadas",
	});
	fireEvent.change(search, { target: { value: "VIGILIA" } });
	expect(screen.getByText("1 de 2")).toBeTruthy();
	expect(screen.queryByText(second.title)).toBeNull();
	const button = screen.getByRole("button", { name: letter.title });
	fireEvent.click(button);
	expect(button.getAttribute("aria-expanded")).toBe("true");
	expect(screen.getByRole("article").textContent).toContain(letter.body);
	expect(screen.getByText("Referência disponível")).toBeTruthy();
	send([second, letter]);
	expect(screen.getByRole("article")).toBeTruthy();
	send([second]);
	expect(screen.queryByRole("article")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
	expect(screen.getByText(second.title)).toBeTruthy();
	rerender(view(false, "mesa", false));
	expect(api.stop).toHaveBeenCalledTimes(1);
});

it("o mestre mantém o resumo reservado, e a aba de cartas acompanha a sessão", async () => {
	api.store.mockImplementation((selector) =>
		selector({
			sessions: [{ title: "Segredo do mestre" }],
			quests: [],
			campaigns: [],
			activeCampaignId: "mesa",
		}),
	);
	api.watch.mockReturnValue(api.stop);
	const { rerender } = render(view(true));
	await screen.findByText("Segredo do mestre");
	expect(api.watch).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Cartas" }));
	expect(screen.queryByText("Segredo do mestre")).toBeNull();
	send([]);
	expect(screen.getByText("Nenhuma carta compartilhada")).toBeTruthy();
	send([second]);
	expect(screen.getByText(second.title)).toBeTruthy();
	rerender(view(false, "outra"));
	expect(api.stop).toHaveBeenCalledTimes(1);
	expect(screen.queryByText(second.title)).toBeNull();
	expect(screen.queryByRole("button", { name: "Resumo" })).toBeNull();
	expect(api.watch).toHaveBeenLastCalledWith("outra", expect.any(Function));
});

it("sinaliza uma falha, permite tentar de novo e distingue um Diário vazio", async () => {
	api.watch.mockReturnValue(api.stop);
	render(view());
	await screen.findByText("Carregando cartas…");
	send(null);
	expect(screen.getByRole("alert")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
	expect(api.stop).toHaveBeenCalledTimes(1);
	expect(api.watch).toHaveBeenCalledTimes(2);
	send([]);
	expect(screen.getByText("Nenhuma carta compartilhada")).toBeTruthy();
});
