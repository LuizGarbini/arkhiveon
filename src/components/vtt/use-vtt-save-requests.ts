import { useCallback, useEffect, useRef, useState } from "react";
import type { Database } from "@/lib/database.types";
import { getSupabase } from "@/lib/supabase";
import { revealSaveRow } from "@/lib/vtt/reveal-outcomes";
import { holdRoll } from "@/lib/vtt/roll-reveal";

type SaveRow = Database["public"]["Tables"]["vtt_save_requests"]["Row"];
// Compatibilidade com a mesa durante a transição da migração.
type SaveDetails = "concentration_damage" | "physical";
export type VTTSaveRequest = Omit<SaveRow, SaveDetails> &
	Partial<Pick<SaveRow, SaveDetails>>;

const HISTORY_LIMIT = 100;
const EMPTY_REQUESTS: VTTSaveRequest[] = [];

export function useVTTSaveRequests(sceneId: string | null) {
	const [snapshot, setSnapshot] = useState<{
		sceneId: string;
		requests: VTTSaveRequest[];
	}>();
	const version = useRef(0);
	/** Respostas da última leitura. Nulo: o que vier primeiro é história. */
	const answered = useRef<{ sceneId: string; ids: Set<string> } | null>(null);
	const activeScene = useRef(sceneId);
	activeScene.current = sceneId;
	const refresh = useCallback(async () => {
		const client = getSupabase();
		if (!client || !sceneId || activeScene.current !== sceneId) return;
		const request = ++version.current;
		const forScene = () =>
			client
				.from("vtt_save_requests")
				.select("*")
				.eq("scene_id", sceneId)
				.eq("cancelled", false)
				.order("created_at", { ascending: false })
				.order("id", { ascending: false });
		const { data, error } = await forScene().limit(HISTORY_LIMIT);
		if (error || !data || request !== version.current) return;
		// A rolagem de muitos testes de área não deve esconder uma resposta
		// pendente. Um mesmo lote pode atravessar o corte com a mesma data.
		if (data.length === HISTORY_LIMIT) {
			const older = await forScene()
				.is("total", null)
				.lte("created_at", data[HISTORY_LIMIT - 1].created_at)
				.limit(HISTORY_LIMIT);
			if (older.error || !older.data || request !== version.current) return;
			const recent = new Set(data.map(({ id }) => id));
			data.push(...older.data.filter(({ id }) => !recent.has(id)));
		}
		// A releitura pode chegar antes do aviso ao vivo e do próprio dado.
		const before =
			answered.current?.sceneId === sceneId ? answered.current.ids : null;
		const done = data.filter(({ total }) => total !== null);
		if (before)
			for (const { id, roll_id } of done)
				if (roll_id && !before.has(id)) holdRoll(roll_id);
		answered.current = { sceneId, ids: new Set(done.map(({ id }) => id)) };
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
				(payload) => {
					// Só o evento ao vivo vira aviso sobre a peça. A releitura de
					// histórico, reconexão ou intervalo apenas atualiza o painel.
					if (alive && payload.eventType === "UPDATE")
						revealSaveRow(payload.new);
					pull();
				},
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
