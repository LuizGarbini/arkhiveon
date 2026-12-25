// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { characterDefaults, useRPGStore } from "@/lib/store";
import { stampCharacterSave } from "./character-echo";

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

it("o aviso atrasado de um save daqui não desfaz o toque mais novo", async () => {
	useRPGStore.setState({
		activeCampaignId: "demo",
		characters: [{ ...characterDefaults, id: "pc", createdAt: 1, sanity: 8 }],
	});
	const stop = useRPGStore.getState().setupRealtime();
	const echo = (data: Record<string, unknown>) =>
		realtime.onChange?.({
			eventType: "UPDATE",
			table: "characters",
			new: { id: "pc", campaign_id: "demo", data },
		});
	const sanity = () => useRPGStore.getState().characters[0].sanity;
	try {
		await Promise.resolve();
		const first = stampCharacterSave("pc");
		const second = stampCharacterSave("pc");
		expect(second).toBeGreaterThan(first);
		useRPGStore.setState((state) => ({
			characters: state.characters.map((c) => ({ ...c, sanity: 6 })),
		}));
		echo({ sanity: 7, updatedAt: first });
		expect(sanity()).toBe(6);
		echo({ sanity: 6, updatedAt: second });
		expect(sanity()).toBe(6);
		// De outra pessoa, mesmo com o relógio atrasado, vale.
		echo({ sanity: 3, updatedAt: 1000 });
		expect(sanity()).toBe(3);
	} finally {
		stop();
	}
});
