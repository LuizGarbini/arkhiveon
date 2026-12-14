import type { Database } from "@/lib/database.types";
import { getSupabase } from "@/lib/supabase";

export type CampaignLetter =
	Database["public"]["Functions"]["vtt_campaign_letters"]["Returns"][number];

const PAGE_SIZE = 50;

async function readLetters(campaignId: string, signal: AbortSignal) {
	const client = getSupabase();
	if (!client) throw new Error("Sem conexão com a mesa.");
	const letters = new Map<string, CampaignLetter>();
	for (let offset = 0; ; offset += PAGE_SIZE) {
		const { data, error } = await client
			.rpc("vtt_campaign_letters", { p_campaign_id: campaignId })
			.order("shared_at", { ascending: false, nullsFirst: false })
			.order("id")
			.range(offset, offset + PAGE_SIZE - 1)
			.abortSignal(signal);
		if (error) throw error;
		for (const letter of data) letters.set(letter.id, letter);
		if (data.length < PAGE_SIZE) return [...letters.values()];
		signal.throwIfAborted();
	}
}

export function watchCampaignLetters(
	campaignId: string,
	receive: (letters: CampaignLetter[] | null) => void,
) {
	const client = getSupabase();
	if (!client) {
		receive(null);
		return;
	}

	let current: AbortController | undefined;
	let closed = false;
	const refresh = () => {
		if (closed) return;
		current?.abort();
		current = new AbortController();
		const { signal } = current;
		void readLetters(campaignId, signal).then(
			(letters) => {
				if (!signal.aborted) receive(letters);
			},
			() => {
				if (!signal.aborted) receive(null);
			},
		);
	};

	// Uma leitura imediata mantém o Diário utilizável mesmo sem Realtime.
	// Repetir ao entrar no canal cobre o intervalo inicial e cada reconexão.
	refresh();
	const channel = client
		.channel(`vtt-letters:${campaignId}:${crypto.randomUUID()}`)
		.on(
			"postgres_changes",
			{
				event: "*",
				schema: "public",
				table: "vtt_campaign_letter_revisions",
				filter: `campaign_id=eq.${campaignId}`,
			},
			refresh,
		)
		.subscribe((status) => {
			if (status === "SUBSCRIBED") refresh();
		});
	return () => {
		closed = true;
		current?.abort();
		void client.removeChannel(channel);
	};
}
