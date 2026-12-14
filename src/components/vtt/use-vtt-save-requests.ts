import { useCallback, useEffect, useRef, useState } from "react";
import type { Database } from "@/lib/database.types";
import { getSupabase } from "@/lib/supabase";

export type VTTSaveRequest =
	Database["public"]["Tables"]["vtt_save_requests"]["Row"];

const EMPTY_REQUESTS: VTTSaveRequest[] = [];

export function useVTTSaveRequests(sceneId: string | null) {
	const [snapshot, setSnapshot] = useState<{
		sceneId: string;
		requests: VTTSaveRequest[];
	}>();
	const version = useRef(0);
	const activeScene = useRef(sceneId);
	activeScene.current = sceneId;
	const refresh = useCallback(async () => {
		const client = getSupabase();
		if (!client || !sceneId || activeScene.current !== sceneId) return;
		const request = ++version.current;
		const { data, error } = await client
			.from("vtt_save_requests")
			.select("*")
			.eq("scene_id", sceneId)
			.eq("cancelled", false)
			.order("created_at", { ascending: false })
			.limit(100);
		if (!error && request === version.current && data)
			setSnapshot({ sceneId, requests: data });
	}, [sceneId]);

	useEffect(() => {
		const client = getSupabase();
		if (!client || !sceneId) return;
		let alive = true;
		const pull = () => {
			if (alive && !document.hidden) void refresh().catch(() => {});
		};
		// A remoção do canal anterior pode ainda estar em curso ao reabrir a cena.
		const subscription = client
			.channel(`vtt-save-requests:${sceneId}:${crypto.randomUUID()}`)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "vtt_save_requests",
					filter: `scene_id=eq.${sceneId}`,
				},
				pull,
			)
			.subscribe(pull);
		pull();
		const timer = window.setInterval(pull, 8000);
		document.addEventListener("visibilitychange", pull);
		return () => {
			alive = false;
			version.current++;
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", pull);
			void client.removeChannel(subscription);
		};
	}, [sceneId, refresh]);

	return {
		requests:
			snapshot && snapshot.sceneId === sceneId
				? snapshot.requests
				: EMPTY_REQUESTS,
		refresh,
	};
}
