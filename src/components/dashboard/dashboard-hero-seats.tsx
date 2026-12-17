import { useMemo } from "react";
import { HeroPicker } from "@/components/heroes/hero-picker";
import { useAuth } from "@/lib/auth";
import { heroOf, openSeats } from "@/lib/hero-seats";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";

/** Dono da campanha ativa: as fichas dele com `seat` são vagas abertas. */
export function useCampaignMasterId() {
	return useRPGStore(
		(s) => s.campaigns.find(({ id }) => id === s.activeCampaignId)?.ownerId,
	);
}

/** Quem ainda não tem herói nesta mesa escolhe um dos prontos do mestre. */
export function DashboardHeroSeats() {
	const userId = useAuth().user?.id;
	const role = useActiveCampaignRole();
	const characters = useRPGStore((s) => s.characters);
	const masterId = useCampaignMasterId();
	const seats = useMemo(
		() => openSeats(characters, masterId),
		[characters, masterId],
	);
	if (!userId || !role || role === "owner") return null;
	if (!seats.length || heroOf(characters, userId)) return null;
	return <HeroPicker heroes={seats} userId={userId} />;
}
