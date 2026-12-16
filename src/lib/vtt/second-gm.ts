import { useCallback, useEffect, useId, useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { postgresCatchup } from "./postgres-catchup";

export async function setSecondGM(campaignId: string, userId: string | null) {
	const client = getSupabase();
	if (!client) throw new Error("Conecte-se para alterar o segundo mestre.");
	const { error } = await client.rpc("set_vtt_second_gm", {
		p_campaign_id: campaignId,
		p_user_id: userId,
	});
	if (error) throw error;
}

interface Assignment {
	campaignId: string;
	userId: string | null;
	ready: boolean;
	error: boolean;
}

export function useSecondGM(campaignId: string | null) {
	const channelId = useId();
	const [assignment, setAssignment] = useState<Assignment | null>(null);
	const reload = useRef<(() => void) | null>(null);
	const refresh = useCallback(() => {
		void reload.current?.();
	}, []);
	useEffect(() => {
		const client = campaignId ? getSupabase() : null;
		if (!campaignId || !client) {
			setAssignment(null);
			return;
		}
		let closed = false;
		let pending: AbortController | undefined;
		const read = async () => {
			pending?.abort();
			const request = new AbortController();
			pending = request;
			try {
				const { data, error } = await client
					.from("vtt_second_gms")
					.select("user_id")
					.eq("campaign_id", campaignId)
					.abortSignal(request.signal)
					.maybeSingle();
				if (closed || request.signal.aborted) return;
				if (error) throw error;
				setAssignment({
					campaignId,
					ready: !!data,
					userId: data?.user_id ?? null,
					error: false,
				});
			} catch {
				if (!closed && !request.signal.aborted)
					setAssignment({
						campaignId,
						ready: false,
						userId: null,
						error: true,
					});
			}
		};
		reload.current = read;
		void read();
		return () => {
			closed = true;
			pending?.abort();
			reload.current = null;
		};
	}, [campaignId]);

	const current = assignment?.campaignId === campaignId ? assignment : null;
	const ready = current?.ready ?? false;
	const error = current?.error ?? false;
	useEffect(() => {
		if (!campaignId || (!ready && !error)) return;
		const client = getSupabase();
		if (!client) return;
		// Os eventos apenas invalidam a leitura. Só a resposta sob RLS autoriza.
		const catchup = postgresCatchup(refresh);
		const channel = ready
			? client
					.channel(`vtt-second-gm-${campaignId}-${channelId}`)
					.on("system", {}, catchup.system)
					.on(
						"postgres_changes",
						{
							event: "UPDATE",
							schema: "public",
							table: "vtt_second_gms",
							filter: `campaign_id=eq.${campaignId}`,
						},
						refresh,
					)
					.subscribe(catchup.status)
			: null;
		// Reconcilia ao retornar e se a remoção da equipe impedir a entrega via RLS.
		const recheck = () => {
			if (!document.hidden) refresh();
		};
		const timer = window.setInterval(recheck, 45000);
		window.addEventListener("online", refresh);
		document.addEventListener("visibilitychange", recheck);
		return () => {
			catchup.stop();
			window.clearInterval(timer);
			window.removeEventListener("online", refresh);
			document.removeEventListener("visibilitychange", recheck);
			if (channel) void client.removeChannel(channel);
		};
	}, [campaignId, channelId, error, ready, refresh]);
	return { ready, error, userId: current?.userId ?? null, refresh };
}
