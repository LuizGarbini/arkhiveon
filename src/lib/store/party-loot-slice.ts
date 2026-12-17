import type { StateCreator } from "zustand";
import { lootLabel } from "../party-loot";
import { loadDeliveredRecords } from "../remote-store";
import { getSupabase } from "../supabase";
import { characterDefaults } from "./character-slice";
import { saveGroupRecord } from "./group-records";
import { generateEntry, isNetworkError } from "./helpers";
import { sessionDefaults } from "./session-slice";
import type {
	Character,
	GroupRecordsStatus,
	LootDelivery,
	PartyLootItem,
	RPGState,
	Session,
} from "./types";

export const partyLootDefaults: Omit<PartyLootItem, "id" | "createdAt"> = {
	name: "",
	quantity: 1,
	category: "Geral",
	description: "",
	properties: "",
	isClaimed: false,
};

export interface PartyLootSlice {
	partyLoot: PartyLootItem[];
	groupRecordsStatus: GroupRecordsStatus;
	addPartyLootItem: (
		item: Partial<Omit<PartyLootItem, "id" | "createdAt">>,
	) => PartyLootItem;
	updatePartyLootItem: (id: string, item: Partial<PartyLootItem>) => void;
	removePartyLootItem: (id: string) => void;
	deliverPartyLoot: (deliveries: readonly LootDelivery[]) => Promise<void>;
	/** Relê fichas, sessões e mochila depois de uma entrega feita no servidor. */
	refreshDelivered: () => Promise<void>;
}

export const createPartyLootSlice: StateCreator<
	RPGState,
	[],
	[],
	PartyLootSlice
> = (set, get) => ({
	partyLoot: [],
	groupRecordsStatus: "loading",
	addPartyLootItem: (item) => {
		const created = generateEntry(partyLootDefaults, item) as PartyLootItem;
		saveGroupRecord(get, set, "partyLoot", null, created);
		return created;
	},

	updatePartyLootItem: (id, patch) => {
		const existing = get().partyLoot.find((item) => item.id === id);
		if (existing)
			saveGroupRecord(get, set, "partyLoot", existing, {
				...existing,
				...patch,
			});
	},

	removePartyLootItem: (id) => {
		const existing = get().partyLoot.find((item) => item.id === id);
		if (existing) saveGroupRecord(get, set, "partyLoot", existing, null);
	},

	deliverPartyLoot: async (deliveries) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId || !deliveries.length) return;
		if (get().groupRecordsStatus === "local") {
			// Servidor sem a atualização: anota no equipamento, como era antes.
			for (const { lootId, characterId, quantity } of deliveries) {
				const item = get().partyLoot.find(({ id }) => id === lootId);
				const character = get().characters.find(({ id }) => id === characterId);
				if (!item || !character) continue;
				const line = `${lootLabel(item, quantity)}${item.description ? ` (${item.description})` : ""}`;
				await get().updateCharacter(characterId, {
					equipment: [character.equipment, line].filter(Boolean).join("\n"),
				});
				const left = item.quantity - quantity;
				get().updatePartyLootItem(
					lootId,
					left > 0
						? { quantity: left }
						: {
								isClaimed: true,
								claimedByCharacterId: characterId,
								claimedByCharacterName: character.characterName,
							},
				);
			}
			return;
		}
		const client = getSupabase();
		if (!client) throw new Error("Sem conexão com o servidor.");
		const { error } = await client.rpc("deliver_campaign_loot", {
			p_campaign_id: campaignId,
			p_deliveries: deliveries.map((delivery) => ({ ...delivery })),
		});
		// Mesmo recusada, a entrega mostra que a lista desta tela está velha.
		await get()
			.refreshDelivered()
			.catch(() => {});
		if (error)
			throw new Error(
				error.code && error.message
					? error.message
					: isNetworkError(error) || !error.code
						? "A conexão caiu. Confira a mochila antes de tentar de novo."
						: "Não foi possível entregar agora.",
			);
	},

	refreshDelivered: async () => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) return;
		const { characters, sessions, partyLoot } =
			await loadDeliveredRecords(campaignId);
		if (get().activeCampaignId !== campaignId) return;
		set({
			characters: (characters as Character[]).map((row) => ({
				...characterDefaults,
				...row,
			})),
			sessions: (sessions as Session[]).map((row) => ({
				...sessionDefaults,
				...row,
			})),
			...(partyLoot && { partyLoot: partyLoot as PartyLootItem[] }),
		});
	},
});
