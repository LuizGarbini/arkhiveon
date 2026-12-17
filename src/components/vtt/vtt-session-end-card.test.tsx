// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Campaign, Character, Session } from "@/lib/store/types";
import { VTTSessionEndCard } from "./vtt-session-end-card";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

const chronicle = {
	id: "s1",
	number: 1,
	title: "O farol",
	cliffhanger: "Há um segundo sinal.",
	xpAwarded: "300 XP para Lia, Bento",
	loot: "Lia: Poção de cura",
	feedSessionId: "conversa",
	createdAt: Date.now(),
} as Session;
const seat = (role: "viewer" | "owner", session = chronicle) =>
	useRPGStore.setState({
		activeCampaignId: "mesa",
		isLoadingRemote: false,
		campaigns: [{ id: "mesa", myRole: role }] as Campaign[],
		sessions: [session],
		characters: [
			{
				id: "lia",
				characterName: "Lia",
				createdBy: "u1",
				system: "dnd5e",
				level: 1,
				xp: 300,
			},
		] as Character[],
	});
const card = () => screen.queryByRole("region", { name: "Fim da sessão" });
const show = () =>
	render(<VTTSessionEndCard campaignId="mesa" onOpenJournal={vi.fn()} />);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it("conta ao jogador o que a noite deixou na ficha dele, uma vez", () => {
	seat("viewer");
	show();
	expect(card()?.textContent).toContain("+300 XP · Poção de cura");
	expect(card()?.textContent).toContain("Você já pode subir para o nível 2");
	expect(card()?.textContent).toContain("Há um segundo sinal.");
	fireEvent.click(screen.getByRole("button", { name: "Fechar fim da sessão" }));
	expect(card()).toBeNull();
	cleanup();
	show();
	expect(card()).toBeNull();
});

it("não aparece ao mestre, nem por crônica avulsa, nem na semana seguinte", () => {
	seat("owner");
	show();
	expect(card()).toBeNull();
	cleanup();
	seat("viewer", { ...chronicle, feedSessionId: undefined });
	show();
	expect(card()).toBeNull();
	cleanup();
	seat("viewer", { ...chronicle, createdAt: Date.now() - 7 * 86_400_000 });
	show();
	expect(card()).toBeNull();
});
