// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CampaignLetter } from "@/lib/vtt/campaign-letters";
import { VTTJournal } from "./vtt-journal";

const api = vi.hoisted(() => ({
	watch: vi.fn(),
	stop: vi.fn(),
	store: vi.fn(),
	role: "viewer",
	closeSession: vi.fn(),
}));
vi.mock("@/lib/vtt/campaign-letters", () => ({
	watchCampaignLetters: api.watch,
}));
vi.mock("@/lib/store", () => ({
	useRPGStore: api.store,
	useActiveCampaignRole: () => api.role,
}));
vi.mock("@/lib/vtt/close-session-store", () => ({
	useCloseSession: Object.assign(
		(selector: (state: unknown) => unknown) => selector({ campaignId: null }),
		{ getState: () => ({ open: api.closeSession }) },
	),
}));
vi.mock("./vtt-close-session", () => ({ VTTCloseSession: () => null }));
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

const HOUR = 3600_000;
const store = {
	sessions: [
		{
			id: "s1",
			number: 1,
			title: "Crônica antiga",
			createdAt: Date.now() - HOUR,
		},
		{
			id: "s2",
			number: 2,
			title: "A noite no farol",
			summary: "O grupo subiu a escada.",
			cliffhanger: "A luz se apagou.",
			dmNotes: "Segredo do mestre",
			createdAt: Date.now() - 24 * HOUR,
		},
	],
	characters: [
		{ characterName: "Odila", health: 9, healthMax: 24, createdBy: "outra" },
	],
	quests: [],
	campaigns: [],
	activeCampaignId: "mesa",
	isLoadingRemote: false,
};

beforeEach(() => {
	localStorage.clear();
	api.role = "viewer";
	api.store.mockImplementation((selector) => selector(store));
	api.watch.mockReturnValue(api.stop);
});
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});
const openLetters = () =>
	fireEvent.click(screen.getByRole("button", { name: "Cartas" }));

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

it("o jogador consulta cartas compartilhadas e busca inclusive no corpo sem acento", async () => {
	api.watch.mockReturnValue(api.stop);
	const { rerender } = render(view());
	openLetters();
	await screen.findByText("Carregando cartas…");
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

it("todos leem onde paramos, sem as notas do mestre, e só ele encerra a sessão", async () => {
	const { rerender } = render(view());
	await screen.findByText("A noite no farol");
	expect(screen.getByText("A luz se apagou.")).toBeTruthy();
	expect(screen.queryByText("Segredo do mestre")).toBeNull();
	expect(api.watch).not.toHaveBeenCalled();
	const close = { name: "Encerrar a sessão de hoje" };
	expect(screen.queryByRole("button", close)).toBeNull();

	// O segundo mestre conduz a mesa, mas não grava a crônica.
	rerender(view(true));
	expect(screen.queryByRole("button", close)).toBeNull();
	api.role = "owner";
	rerender(view(true));
	fireEvent.click(screen.getByRole("button", close));
	expect(api.closeSession).toHaveBeenCalledWith("mesa");

	openLetters();
	expect(screen.queryByText("A noite no farol")).toBeNull();
	send([second]);
	rerender(view(false, "outra"));
	expect(api.stop).toHaveBeenCalledTimes(1);
	expect(screen.queryByText(second.title)).toBeNull();
	expect(api.watch).toHaveBeenLastCalledWith("outra", expect.any(Function));
});

it("na volta à mesa, mostra onde paramos uma vez por crônica", () => {
	const card = () => screen.queryByRole("region", { name: "Onde paramos" });
	const { unmount, rerender } = render(view(false, "mesa", false));
	expect(card()?.textContent).toContain("A luz se apagou.");
	// A vida de outra pessoa não aparece para o jogador.
	expect(card()?.textContent).not.toContain("Odila");
	rerender(view(true, "mesa", false));
	expect(card()?.textContent).toContain("Odila (9 de 24 PV)");
	fireEvent.click(screen.getByRole("button", { name: "Fechar onde paramos" }));
	expect(card()).toBeNull();
	unmount();
	render(view(false, "mesa", false));
	expect(card()).toBeNull();
});

it("não recapitula a sessão que acabou de terminar", () => {
	const [old, latest] = store.sessions;
	api.store.mockImplementation((selector) =>
		selector({
			...store,
			sessions: [old, { ...latest, createdAt: Date.now() - HOUR }],
		}),
	);
	render(view(false, "mesa", false));
	expect(screen.queryByRole("region", { name: "Onde paramos" })).toBeNull();
});

it("sinaliza uma falha, permite tentar de novo e distingue um Diário vazio", async () => {
	api.watch.mockReturnValue(api.stop);
	render(view());
	openLetters();
	await screen.findByText("Carregando cartas…");
	send(null);
	expect(screen.getByRole("alert")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
	expect(api.stop).toHaveBeenCalledTimes(1);
	expect(api.watch).toHaveBeenCalledTimes(2);
	send([]);
	expect(screen.getByText("Nenhuma carta compartilhada")).toBeTruthy();
});
