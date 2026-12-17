import type { Campaign, UserPlan, World } from "@/lib/store/types";
import {
	countOwnedCampaignsInWorld,
	countOwnedWorlds,
	maxOwnedCampaignsPerWorld,
	maxOwnedWorlds,
} from "@/lib/worldbuilding/plan-limits";

/** Registros que o plano gratuito conta no limite de criações. */
export const COUNTED_RECORDS = [
	"characters",
	"npcs",
	"sessions",
	"items",
	"locations",
	"lores",
] as const;

export function importPlaces(
	plan: UserPlan,
	userId: string | undefined,
	worlds: World[],
	campaigns: Campaign[],
) {
	return {
		newWorld: countOwnedWorlds(worlds, userId) < maxOwnedWorlds(plan),
		worlds: worlds.filter(
			({ id, ownerUserId }) =>
				ownerUserId === userId &&
				countOwnedCampaignsInWorld(campaigns, id) <
					maxOwnedCampaignsPerWorld(plan),
		),
	};
}

export const countedRecords = (counts: Record<string, number>) =>
	COUNTED_RECORDS.reduce((sum, name) => sum + (counts[name] ?? 0), 0);
