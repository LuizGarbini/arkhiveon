// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Session } from "@/lib/store/types";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { VTTRecapCard } from "./vtt-recap-card";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "odila" } }) }));

beforeEach(() => {
	localStorage.clear();
	useRPGStore.setState({
		activeCampaignId: "mesa",
		isLoadingRemote: false,
		characters: [],
		sessions: [
			{
				id: "s1",
				title: "A noite no cais",
				sessionNumber: 1,
				cliffhanger: "O farol apagou.",
				createdAt: Date.now() - 7 * 24 * 60 * 60 * 1000,
			} as unknown as Session,
		],
	});
});
afterEach(() => {
	cleanup();
	useCombatStore.setState({ round: null, panelOpen: false });
});

it("espera a luta acabar, mesmo com o painel Combate no lugar da faixa da vez", () => {
	useCombatStore.setState({ round: 1, panelOpen: true });
	render(
		<VTTRecapCard campaignId="mesa" isGM={false} onOpenJournal={vi.fn()} />,
	);
	expect(screen.queryByText("O farol apagou.")).toBeNull();
	act(() => useCombatStore.setState({ round: null }));
	expect(screen.getByText("O farol apagou.")).toBeTruthy();
});
