import { campaignIdFromInvite } from "@/lib/invite-link";
import { getSupabase } from "@/lib/supabase";

export type JoinOutcome =
	| { status: "joined"; role: string; campaignName: string }
	/** Link certo com outro e-mail e link errado são iguais de propósito. */
	| { status: "not-invited" }
	| { status: "broken-link" }
	| { status: "full" }
	| { status: "failed" };

/** Usa o link da mesa. O servidor confere o convite e encerra-o ao entrar. */
export async function joinCampaign(campaignId: string): Promise<JoinOutcome> {
	if (!campaignIdFromInvite(campaignId)) return { status: "broken-link" };
	const client = getSupabase();
	if (!client) return { status: "failed" };
	try {
		const { data, error } = await client.rpc("join_campaign_via_link", {
			p_campaign_id: campaignId,
		});
		if (error?.code === "P0002") return { status: "not-invited" };
		if (error?.code === "23514") return { status: "full" };
		const joined = data?.[0];
		if (error || !joined) return { status: "failed" };
		return {
			status: "joined",
			role: joined.role,
			campaignName: joined.campaign_name || "Mesa de RPG",
		};
	} catch {
		return { status: "failed" };
	}
}

/** Nome da cena em jogo, ou null se o mestre ainda não mostrou nenhuma. */
export async function readLiveScene(
	campaignId: string,
): Promise<string | null> {
	const client = getSupabase();
	if (!client) return null;
	try {
		const { data } = await client
			.from("vtt_scenes")
			.select("name")
			.eq("campaign_id", campaignId)
			.eq("is_active", true)
			.limit(1)
			.maybeSingle();
		return data?.name ?? null;
	} catch {
		return null;
	}
}
