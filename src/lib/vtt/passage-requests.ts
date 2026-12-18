import type { Database } from "@/lib/database.types";
import { getSupabase } from "@/lib/supabase";

export type PassageRequest =
	Database["public"]["Tables"]["vtt_passage_requests"]["Row"];

const REQUEST_WINDOW_MS = 10 * 60 * 1000;

export async function requestPassage(
	sceneId: string,
	tokenId: string,
	passageId: string,
): Promise<"sent" | "unavailable" | "rejected"> {
	const client = getSupabase();
	if (!client) return "rejected";
	const { data, error } = await client.rpc("request_vtt_passage", {
		p_scene_id: sceneId,
		p_token_id: tokenId,
		p_passage_id: passageId,
	});
	if (error?.code === "PGRST202" || error?.code === "42883")
		return "unavailable";
	return data === true && !error ? "sent" : "rejected";
}

export function subscribePassageRequests(
	sceneId: string,
	onRequests: (requests: PassageRequest[]) => void,
) {
	const client = getSupabase();
	if (!client) return () => {};

	let closed = false;
	let readNumber = 0;
	const refresh = async () => {
		const number = ++readNumber;
		const { data, error } = await client
			.from("vtt_passage_requests")
			.select("*")
			.eq("scene_id", sceneId)
			.gt(
				"requested_at",
				new Date(Date.now() - REQUEST_WINDOW_MS).toISOString(),
			)
			.order("requested_at", { ascending: true })
			.limit(24);
		if (!closed && number === readNumber && !error) onRequests(data ?? []);
	};

	const changes = {
		schema: "public",
		table: "vtt_passage_requests",
		filter: `scene_id=eq.${sceneId}`,
	} as const;
	// A remoção do canal anterior pode ainda estar em curso ao reabrir a cena.
	const channel = client
		.channel(`vtt-passage-requests:${sceneId}:${crypto.randomUUID()}`)
		.on(
			"postgres_changes",
			{ ...changes, event: "INSERT" },
			() => void refresh(),
		)
		.on(
			"postgres_changes",
			{ ...changes, event: "UPDATE" },
			() => void refresh(),
		)
		.subscribe((status) => {
			if (status === "SUBSCRIBED" && !closed) void refresh();
		});
	const refreshOnReturn = () => {
		if (!document.hidden) void refresh();
	};
	document.addEventListener("visibilitychange", refreshOnReturn);
	void refresh();

	return () => {
		closed = true;
		document.removeEventListener("visibilitychange", refreshOnReturn);
		void client.removeChannel(channel);
	};
}

export async function dismissPassageRequest(
	sceneId: string,
	requestId: string,
) {
	const client = getSupabase();
	if (!client) throw new Error("Sem conexão com a mesa.");
	const { error } = await client
		.from("vtt_passage_requests")
		.delete()
		.eq("scene_id", sceneId)
		.eq("id", requestId);
	if (error) throw error;
}
