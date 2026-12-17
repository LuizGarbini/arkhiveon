import type { StateCreator } from "zustand";
import { saveGroupRecord } from "./group-records";
import { generateEntry } from "./helpers";
import { FREE_CREATION_LIMIT, isCreationLimitReached } from "./sync-slice";
import type { Quest, RPGState } from "./types";
import { worldEntityDefaultsForCampaign } from "./worldbuilding-slice";

export const questDefaults: Omit<Quest, "id" | "createdAt"> = {
	worldId: "",
	publicationScope: "restricted",
	campaignIds: [],
	visibility: "public",
	title: "",
	description: "",
	status: "active",
	category: "main",
	giverNpcName: "",
	locationName: "",
	reward: "",
	notes: "",
};

export interface QuestSlice {
	quests: Quest[];
	addQuest: (quest: Partial<Omit<Quest, "id" | "createdAt">>) => Quest;
	updateQuest: (id: string, quest: Partial<Quest>) => void;
	removeQuest: (id: string) => void;
}

export const createQuestSlice: StateCreator<RPGState, [], [], QuestSlice> = (
	set,
	get,
) => ({
	quests: [],
	addQuest: (quest) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			set({ syncError: "Nenhuma campanha ativa para adicionar missão." });
			return {} as Quest;
		}
		if (isCreationLimitReached(get())) {
			set({
				syncError: `Limite de registros atingido (${FREE_CREATION_LIMIT}). Faça upgrade para o plano Pro.`,
			});
			return {} as Quest;
		}

		const activeCampaign = get().campaigns.find((c) => c.id === campaignId);
		const worldId = activeCampaign?.worldId || "";

		const defaults = {
			...questDefaults,
			...(worldId ? worldEntityDefaultsForCampaign(worldId, campaignId) : {}),
		};

		const created = generateEntry(defaults, quest) as Quest;
		saveGroupRecord(get, set, "quest", null, created);
		return created;
	},

	updateQuest: (id, patch) => {
		const existing = get().quests.find((q) => q.id === id);
		if (!existing) return;
		saveGroupRecord(get, set, "quest", existing, {
			...existing,
			...patch,
			updatedAt: Date.now(),
		});
	},

	removeQuest: (id) => {
		const existing = get().quests.find((q) => q.id === id);
		if (existing) saveGroupRecord(get, set, "quest", existing, null);
	},
});
