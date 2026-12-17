import { useEffect } from "react";
import { useToast } from "@/components/ui/toast";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import { useTeamRevision } from "@/lib/team-revision";

export function subscribeToInviteChanges(
	client: NonNullable<ReturnType<typeof getSupabase>>,
	userId: string,
	refresh: (announceNew: boolean) => void,
	onLeft?: () => void,
	onTeamChange?: (campaignId: string) => void,
) {
	let disposed = false;
	let fallbackTimer: number | undefined;
	let channel: ReturnType<typeof client.channel> | undefined;

	function syncOnReturn() {
		if (!disposed && document.visibilityState === "visible") refresh(false);
	}

	void client.realtime
		.setAuth()
		.then(() => {
			if (disposed) return;
			const current = client
				.channel(`invites:user:${userId}`, { config: { private: true } })
				.on("broadcast", { event: "changed" }, () => {
					if (!disposed && channel === current) refresh(true);
				})
				.on("broadcast", { event: "left" }, () => {
					if (!disposed && channel === current) onLeft?.();
				})
				.on("broadcast", { event: "team" }, ({ payload }) => {
					const id: unknown = payload?.campaign_id;
					if (!disposed && channel === current && typeof id === "string")
						onTeamChange?.(id);
				});
			channel = current;
			current.subscribe((status, error) => {
				if (disposed || channel !== current) return;
				if (status === "SUBSCRIBED") refresh(false);
				if (
					status !== "CHANNEL_ERROR" ||
					!error?.message.startsWith(
						"Unauthorized: You do not have permissions to read",
					)
				)
					return;

				// Repetir uma entrada negada bloqueia o socket compartilhado com a mesa.
				// Falhas de rede seguem a reconexão automática do Supabase.
				channel = undefined;
				void client.removeChannel(current);
				refresh(false);
				fallbackTimer = window.setInterval(() => {
					if (
						!disposed &&
						document.visibilityState === "visible" &&
						navigator.onLine
					)
						refresh(true);
				}, 60_000);
			});
		})
		.catch((error: unknown) => {
			if (!disposed)
				console.warn("Não foi possível acompanhar convites:", error);
		});

	window.addEventListener("online", syncOnReturn);
	document.addEventListener("visibilitychange", syncOnReturn);

	return () => {
		disposed = true;
		window.removeEventListener("online", syncOnReturn);
		document.removeEventListener("visibilitychange", syncOnReturn);
		if (fallbackTimer !== undefined) window.clearInterval(fallbackTimer);
		if (channel) void client.removeChannel(channel);
	};
}

/** Saiu ou foi removido de uma campanha: o que era dela deixa a tela. */
async function reloadAfterLeaving() {
	const before = useRPGStore.getState().activeCampaignId;
	await useRPGStore.getState().loadCampaigns();
	const store = useRPGStore.getState();
	if (store.activeCampaignId === before) return;
	store.clearActiveCampaignEntities();
	if (store.activeCampaignId)
		await store.switchCampaign(store.activeCampaignId);
}

export function useInviteRealtime(userId: string | undefined) {
	const { info } = useToast();

	useEffect(() => {
		const client = getSupabase();
		if (!client || !userId) return;

		let disposed = false;
		const announced = new Set<string>();

		const unsubscribe = subscribeToInviteChanges(
			client,
			userId,
			(announceNew) => {
				const previousIds = new Set(
					useRPGStore.getState().pendingInvites.map((invite) => invite.id),
				);

				void useRPGStore
					.getState()
					.loadInvites()
					.then(() => {
						if (disposed || !announceNew) return;
						for (const invite of useRPGStore.getState().pendingInvites) {
							if (previousIds.has(invite.id) || announced.has(invite.id))
								continue;
							announced.add(invite.id);
							info({
								title: "Novo convite para uma mesa",
								description: `${invite.campaignName ?? "Mesa de RPG"} · Abra Notificações para responder.`,
							});
						}
					});
			},
			() => void reloadAfterLeaving(),
			useTeamRevision.getState().bump,
		);

		return () => {
			disposed = true;
			unsubscribe();
		};
	}, [info, userId]);
}
