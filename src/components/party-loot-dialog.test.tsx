// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Character, PartyLootItem } from "@/lib/store/types";
import { PartyLootDialog } from "./party-loot-dialog";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
afterEach(cleanup);

it("quem perde a disputa pelo tesouro lê o motivo depois que a linha some", async () => {
	const item = { id: "poção", name: "Poção", quantity: 1 } as PartyLootItem;
	useRPGStore.setState({
		groupRecordsStatus: "ready",
		characters: [
			{ id: "lia", characterName: "Lia", createdBy: "u1" },
		] as Character[],
		partyLoot: [item],
		deliverPartyLoot: async () => {
			useRPGStore.setState({
				partyLoot: [
					{ ...item, isClaimed: true, claimedByCharacterName: "Bento" },
				],
			});
			throw new Error("Outra pessoa já pegou este tesouro.");
		},
	});
	render(<PartyLootDialog trigger={<button type="button">Mochila</button>} />);
	fireEvent.click(screen.getByRole("button", { name: /Mochila/ }));
	const take = await screen.findByRole("button", { name: "Pegar para Lia" });
	await act(async () => fireEvent.click(take));
	expect(screen.queryByRole("button", { name: "Pegar para Lia" })).toBeNull();
	expect(screen.getByRole("alert").textContent).toBe(
		"Outra pessoa já pegou este tesouro.",
	);
});
