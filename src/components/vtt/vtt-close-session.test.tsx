// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Character, PartyLootItem, Session } from "@/lib/store/types";
import { useCloseSession } from "@/lib/vtt/close-session-store";
import { useRollStore } from "@/lib/vtt/roll-store";
import { VTTCloseSession } from "./vtt-close-session";

const api = vi.hoisted(() => ({ close: vi.fn() }));
vi.mock("@/lib/vtt/close-session", () => ({
	closeSession: api.close,
	loadSessionFindings: async () => [],
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

beforeEach(() => {
	sessionStorage.clear();
	api.close.mockReset();
	useRPGStore.setState({
		activeCampaignId: "mesa",
		groupRecordsStatus: "ready",
		sessions: [{ id: "s7", number: 7, createdAt: 1 } as Session],
		characters: [
			{
				id: "lia",
				characterName: "Lia",
				system: "dnd5e",
				level: 1,
				xp: 250,
				createdBy: "u1",
			},
			{
				id: "bento",
				characterName: "Bento",
				system: "dnd5e",
				level: 1,
				xp: 0,
				createdBy: "u2",
			},
		] as Character[],
		partyLoot: [
			{ id: "po", name: "Peças de ouro", quantity: 41, coin: "PO" },
			{ id: "antigo", name: "Anel", quantity: 1, isClaimed: true },
		] as PartyLootItem[],
	});
});
afterEach(() => {
	act(() => useCloseSession.setState({ saving: false }));
	act(() => useCloseSession.getState().close());
	cleanup();
});
const button = (name: string) => screen.getByRole("button", { name });

async function reachReview() {
	render(<VTTCloseSession campaignId="mesa" />);
	await act(() => useCloseSession.getState().open("mesa"));
	fireEvent.change(await screen.findByLabelText("Título"), {
		target: { value: "A noite no farol" },
	});
	expect((screen.getByLabelText("Sessão nº") as HTMLInputElement).value).toBe(
		"8",
	);
	fireEvent.click(button("Continuar"));
	fireEvent.change(screen.getByLabelText("XP para cada um"), {
		target: { value: "100" },
	});
	fireEvent.change(screen.getByLabelText("XP de Bento"), {
		target: { value: "0" },
	});
	expect(screen.getByText("Já alcança o nível 2")).toBeTruthy();
	expect(screen.queryByText("Anel")).toBeNull();
	act(() => useCloseSession.getState().patch({ loot: { po: "dividir" } }));
	expect(screen.getByText("Sobra 1 PO na mochila.")).toBeTruthy();
	fireEvent.click(button("Continuar"));
}

it("leva crônica, XP e tesouro para uma revisão e grava uma vez só", async () => {
	let finish: (value: unknown) => void = () => {};
	api.close.mockReturnValue(
		new Promise((resolve) => {
			finish = resolve;
		}),
	);
	await reachReview();
	// O grupo lê os acontecimentos: eles passam pela revisão como o resto.
	act(() =>
		useCloseSession.getState().patch({ events: "• Lia achou a carta" }),
	);
	expect(screen.getByText("• Lia achou a carta")).toBeTruthy();
	expect(screen.getByText("+100 XP · 20 PO")).toBeTruthy();
	fireEvent.click(button("Encerrar e gravar"));
	fireEvent.click(button("Gravando…"));
	expect(api.close).toHaveBeenCalledTimes(1);
	const [campaignId, session, awards, deliveries] = api.close.mock.calls[0];
	expect(campaignId).toBe("mesa");
	expect(session).toMatchObject({
		number: 8,
		title: "A noite no farol",
		attendees: "Lia, Bento",
		xpAwarded: "100 XP para Lia",
		dmNotes: "",
	});
	expect(awards).toEqual([{ characterId: "lia", xp: 100 }]);
	expect(deliveries).toHaveLength(2);
	await act(async () => finish({ ok: true, number: 8 }));
	expect(screen.getByText(/A crônica nº 8 foi gravada/)).toBeTruthy();
});

it("depois de uma falha, guarda o rascunho e repete com a mesma crônica", async () => {
	api.close.mockResolvedValueOnce({ ok: false, message: "A conexão caiu." });
	await reachReview();
	fireEvent.click(button("Encerrar e gravar"));
	await waitFor(() =>
		expect(screen.getByRole("alert").textContent).toBe("A conexão caiu."),
	);
	act(() => useCloseSession.getState().close());
	await act(() => useCloseSession.getState().open("mesa"));
	expect(screen.getByText(/Rascunho retomado/)).toBeTruthy();
	api.close.mockResolvedValueOnce({ ok: true, number: 8 });
	await act(() => useCloseSession.getState().submit());
	const [first, second] = api.close.mock.calls;
	expect(second[1].id).toBe(first[1].id);
});

it("sem a atualização do servidor, avisa e grava só a crônica", async () => {
	useRPGStore.setState({ groupRecordsStatus: "local" });
	api.close.mockResolvedValue({ ok: true, number: 8 });
	render(<VTTCloseSession campaignId="mesa" />);
	await act(() => useCloseSession.getState().open("mesa"));
	act(() => useCloseSession.getState().patch({ title: "X", xp: "100" }));
	fireEvent.click(button("Continuar"));
	expect(screen.getByText(/só a crônica será gravada/)).toBeTruthy();
	await act(() => useCloseSession.getState().submit());
	expect(api.close.mock.calls[0][2]).toEqual([]);
	expect(api.close.mock.calls[0][3]).toEqual([]);
});

it("se outra aba já encerrou, mostra a crônica e não deixa gravar de novo", async () => {
	useRollStore.setState({ sessionId: "conversa" });
	api.close.mockResolvedValue({
		ok: false,
		message: "Esta sessão já foi encerrada. Nada foi gravado.",
		closedId: "s8",
	});
	await reachReview();
	act(() =>
		useRPGStore.setState((state) => ({
			sessions: [
				{ id: "s8", number: 8, title: "Da outra aba", createdAt: 2 } as Session,
				...state.sessions,
			],
		})),
	);
	fireEvent.click(button("Encerrar e gravar"));
	await waitFor(() =>
		expect(screen.getByRole("alert").textContent).toContain(
			"Esta sessão já foi encerrada: crônica nº 8, “Da outra aba”",
		),
	);
	expect(api.close.mock.calls[0][1].feedSessionId).toBe("conversa");
	expect(button("Encerrar e gravar")).toHaveProperty("disabled", true);
	expect(useCloseSession.getState().form?.title).toBe("A noite no farol");
	useRollStore.setState({ sessionId: null });
});

it("se só o chat recomeçou, a próxima tentativa vale para o novo", async () => {
	api.close.mockResolvedValueOnce({
		ok: false,
		message: "O chat da mesa recomeçou.",
		feedSessionId: "novo",
	});
	await reachReview();
	fireEvent.click(button("Encerrar e gravar"));
	await screen.findByRole("alert");
	api.close.mockResolvedValueOnce({ ok: true, number: 8 });
	fireEvent.click(button("Encerrar e gravar"));
	await screen.findByText(/A crônica nº 8 foi gravada/);
	expect(api.close.mock.calls[1][1].feedSessionId).toBe("novo");
	expect(api.close.mock.calls[1][1].id).toBe(api.close.mock.calls[0][1].id);
});

it("quem não foi marcado presente continua a um toque das recompensas", async () => {
	render(<VTTCloseSession campaignId="mesa" />);
	await act(() => useCloseSession.getState().open("mesa"));
	act(() =>
		useCloseSession.getState().patch({ title: "X", attendees: ["lia"] }),
	);
	fireEvent.click(button("Continuar"));
	expect(screen.queryByLabelText("XP de Bento")).toBeNull();
	fireEvent.click(button("Incluir Bento"));
	expect(screen.getByLabelText("XP de Bento")).toBeTruthy();
});
