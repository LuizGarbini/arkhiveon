import { useAuth } from "@/lib/auth";
import { useActiveCampaignRole } from "@/lib/store";
import type { Character } from "@/lib/store/types";

export function useCanEditSheet(
	character: Pick<Character, "createdBy"> | null,
) {
	const role = useActiveCampaignRole();
	const { user } = useAuth();
	return Boolean(
		character &&
			(role === "owner" ||
				role === "editor" ||
				(role === "viewer" && user?.id && character.createdBy === user.id)),
	);
}
