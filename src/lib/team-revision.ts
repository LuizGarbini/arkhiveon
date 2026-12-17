import { create } from "zustand";

/** Sobe quando alguém entra ou sai da campanha, para a mesa reler a equipe. */
export const useTeamRevision = create<{
	revisions: Record<string, number>;
	bump: (campaignId: string) => void;
}>((set) => ({
	revisions: {},
	bump: (campaignId) =>
		set(({ revisions }) => ({
			revisions: {
				...revisions,
				[campaignId]: (revisions[campaignId] ?? 0) + 1,
			},
		})),
}));
