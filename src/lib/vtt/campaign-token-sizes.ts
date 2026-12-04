import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { DEFAULT_TOKEN_SIZES, type TokenSizePresets } from "./token-sizes";

export function useCampaignTokenSizes(campaignId: string, enabled: boolean) {
	const [presets, setPresets] = useState<TokenSizePresets>(DEFAULT_TOKEN_SIZES);
	const [status, setStatus] = useState<"loading" | "ready" | "error">(
		"loading",
	);

	const load = useCallback(
		(signal?: AbortSignal) => {
			const client = enabled ? getSupabase() : null;
			if (!client) return;
			void (async () => {
				try {
					const { data, error } = await client
						.from("vtt_token_size_presets")
						.select("tiny, small, medium, large, huge, gargantuan, colossal")
						.eq("campaign_id", campaignId)
						.abortSignal(signal ?? new AbortController().signal)
						.maybeSingle();
					if (error) throw error;
					if (signal?.aborted) return;
					setPresets(data ?? DEFAULT_TOKEN_SIZES);
					setStatus("ready");
				} catch {
					if (!signal?.aborted) setStatus("error");
				}
			})();
		},
		[campaignId, enabled],
	);

	useEffect(() => {
		const controller = new AbortController();
		load(controller.signal);
		return () => controller.abort();
	}, [load]);

	const client = enabled ? getSupabase() : null;
	return {
		presets,
		status,
		retry: () => {
			setStatus("loading");
			load();
		},
		save: client
			? async (sizes: TokenSizePresets) => {
					const { error } = await client
						.from("vtt_token_size_presets")
						.upsert({ campaign_id: campaignId, ...sizes });
					if (error) throw error;
					setPresets(sizes);
				}
			: undefined,
	};
}

export type CampaignTokenSizes = ReturnType<typeof useCampaignTokenSizes>;
