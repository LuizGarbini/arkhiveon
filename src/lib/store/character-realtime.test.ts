// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { characterDefaults, useRPGStore } from "@/lib/store";

const realtime = vi.hoisted(() => ({
	onChange: null as ((payload: unknown) => void) | null,
}));

vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({
		auth: { getUser: async () => ({ data: { user: { id: "gm" } } }) },
		channel: () => {
			const channel = {
				on: (
					event: string,
					_filter: unknown,
					handler: (payload: unknown) => void,
				) => {
					if (event === "postgres_changes") realtime.onChange = handler;
					return channel;
				},
				subscribe: () => channel,
			};
			return channel;
		},
		removeChannel: vi.fn(),
	}),
}));

it("aplica o conteúdo confirmado da ficha aberta, inclusive campos removidos", async () => {
	useRPGStore.setState({
		activeCampaignId: "demo",
		characters: [
			{
				...characterDefaults,
				id: "pc",
				createdAt: 1,
				createdBy: "player",
				characterName: "Dante",
				darkvisionDistance: 20,
			},
		],
	});
	const stop = useRPGStore.getState().setupRealtime();
	try {
		await Promise.resolve();
		if (!realtime.onChange) throw new Error("Canal não inscrito.");
		realtime.onChange({
			eventType: "UPDATE",
			table: "characters",
			new: {
				id: "pc",
				campaign_id: "demo",
				created_by: "player",
				data: {
					characterName: "Dante da Vigília",
					savingThrowBonuses: { wisdom: 1 },
				},
			},
		});
		const [character] = useRPGStore.getState().characters;
		expect(character).toMatchObject({
			id: "pc",
			createdBy: "player",
			characterName: "Dante da Vigília",
			savingThrowBonuses: { wisdom: 1 },
		});
		expect(character.darkvisionDistance).toBeUndefined();
	} finally {
		stop();
	}
});
