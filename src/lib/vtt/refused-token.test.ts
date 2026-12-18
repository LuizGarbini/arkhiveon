import { beforeEach, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({
	activeCampaignId: "mesa",
	campaigns: [{ id: "mesa", ownerId: "mestra" }],
	characters: [
		{ id: "bento", createdBy: "caio" },
		{ id: "marta", createdBy: "mestra" },
	],
}));
vi.mock("@/components/ui/toast", () => ({ showToast: toast }));
vi.mock("@/lib/store", () => ({ useRPGStore: { getState: () => state } }));

import { explainRefusedToken } from "./refused-token";

const token = (characterId: string) => ({
	id: characterId,
	name: characterId,
	characterId,
	hasIndependentSheet: false,
	isLocked: false,
});
beforeEach(() => toast.mockClear());

it("explica a ficha que o mestre ainda não entregou, sem repetir", () => {
	explainRefusedToken(token("marta"), "lia", 0);
	explainRefusedToken(token("marta"), "lia", 1000);
	expect(toast).toHaveBeenCalledOnce();
});

it("não incomoda quem só toca na peça de um colega", () => {
	explainRefusedToken(token("bento"), "lia", 0);
	expect(toast).not.toHaveBeenCalled();
});
