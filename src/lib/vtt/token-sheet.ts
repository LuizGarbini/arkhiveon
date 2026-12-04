import type { Database, Json } from "@/lib/database.types";
import type { Character } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import { useVTTStore } from "./vtt-store";

export type TokenSheetRow =
	Database["public"]["Tables"]["vtt_token_sheets"]["Row"];

export function tokenSheetCharacter(row: TokenSheetRow): Character {
	return {
		...(row.data as unknown as Character),
		entityLinks: [],
		id: row.token_id,
	};
}

export function acceptTokenSheet(row: TokenSheetRow) {
	useVTTStore.setState((state) => {
		if (state.activeSceneId !== row.scene_id) return state;
		const previous = state.tokenSheets[row.token_id];
		if (previous && previous.updated_at >= row.updated_at) return state;
		return { tokenSheets: { ...state.tokenSheets, [row.token_id]: row } };
	});
}

export function subscribeTokenSheets(sceneId: string): () => void {
	const client = getSupabase();
	if (!client) return () => {};
	let cancelled = false;
	const load = async () => {
		const { data } = await client
			.from("vtt_token_sheets")
			.select("*")
			.eq("scene_id", sceneId);
		if (!cancelled) for (const row of data ?? []) acceptTokenSheet(row);
	};
	const channel = client
		.channel(`vtt-token-sheets:${sceneId}`)
		.on(
			"postgres_changes",
			{
				event: "*",
				schema: "public",
				table: "vtt_token_sheets",
				filter: `scene_id=eq.${sceneId}`,
			},
			(event) => {
				if (!cancelled && event.eventType !== "DELETE")
					acceptTokenSheet(event.new as TokenSheetRow);
			},
		)
		.subscribe((status) => {
			if (status === "SUBSCRIBED") void load();
		});
	void load();
	return () => {
		cancelled = true;
		void client.removeChannel(channel);
	};
}

export async function saveTokenSheet(
	tokenId: string,
	patch: Partial<Character>,
): Promise<void> {
	if (Object.keys(patch).length === 0) return;
	const client = getSupabase();
	if (!client) throw new Error("Sem conexão para salvar a ficha do clone.");
	const { data, error } = await client
		.rpc("patch_vtt_token_sheet", {
			p_token_id: tokenId,
			p_patch: patch as unknown as Json,
			p_removed_keys: Object.keys(patch).filter(
				(key) => patch[key as keyof Character] === undefined,
			),
		})
		.single();
	if (error || !data)
		throw new Error("Não foi possível salvar a ficha do clone.");
	acceptTokenSheet(data);
}
