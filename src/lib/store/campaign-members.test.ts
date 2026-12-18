import { expect, it, vi } from "vitest";

const rows = [
	{ membership_id: "1", user_id: "a", role: "owner", email: "eu@exemplo.test" },
	{
		membership_id: "2",
		user_id: "b",
		role: "viewer",
		email: null,
		display_name: "Odila",
	},
	{ membership_id: "3", user_id: "c", role: "viewer", email: null },
];
vi.mock("../supabase", async (original) => ({
	...(await original<typeof import("../supabase")>()),
	getSupabase: () => ({
		rpc: async () => ({ data: rows, error: null }),
		from: () => ({
			select: () => ({
				eq: () => ({ eq: async () => ({ data: [], error: null }) }),
			}),
		}),
	}),
}));

import { memberLabel } from "../account/person-name";
import { useRPGStore } from "../store";

it("mostra o nome quando o servidor não entrega o e-mail", async () => {
	const { members } = await useRPGStore
		.getState()
		.loadCampaignMembersAndInvites("c1");
	expect(members.map(memberLabel)).toEqual([
		"eu@exemplo.test",
		"Odila",
		"Participante",
	]);
	// O e-mail escondido não vira texto inventado.
	expect(members.map(({ email }) => email)).toEqual([
		"eu@exemplo.test",
		null,
		null,
	]);
});
