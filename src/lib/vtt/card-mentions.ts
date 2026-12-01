import type { MentionKind } from "@/lib/inline-mentions";
import { getSupabase } from "@/lib/supabase";

export type ReferencedCard = {
	card_id: string;
	scene_id: string;
	scene_name: string;
	body: string | null;
	reveal_url: string | null;
};

type CardSearch = { kind: MentionKind; id: string } | { cardId: string };

export async function readReferencedCards(
	campaignId: string,
	search: CardSearch,
) {
	const client = getSupabase();
	if (!client) return [];
	const rpc = client.rpc.bind(client) as unknown as (
		name: "get_vtt_mentioned_cards",
		args: {
			p_campaign_id: string;
			p_kind?: string;
			p_entity_id?: string;
			p_card_id?: string;
		},
	) => PromiseLike<{ data: ReferencedCard[] | null; error: unknown }>;
	const { data, error } = await rpc("get_vtt_mentioned_cards", {
		p_campaign_id: campaignId,
		...("cardId" in search
			? { p_card_id: search.cardId }
			: { p_kind: search.kind, p_entity_id: search.id }),
	});
	return error ? [] : (data ?? []);
}
