import { useEffect } from "react";
import { useToast } from "@/components/ui/toast";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";

export function subscribeToInviteChanges(
	client: NonNullable<ReturnType<typeof getSupabase>>,
	userId: string,
	refresh: (fromBroadcast: boolean) => void,
) {
	let disposed = false;
	let channel: ReturnType<typeof client.channel> | undefined;

	function syncOnReturn() {
		if (!disposed && document.visibilityState === "visible") refresh(false);
	}

	void client.realtime
		.setAuth()
		.then(() => {
			if (disposed) return;
			channel = client
				.channel(`invites:user:${userId}`, { config: { private: true } })
				.on("broadcast", { event: "changed" }, () => {
					if (!disposed) refresh(true);
				})
				.subscribe((status) => {
					if (!disposed && status === "SUBSCRIBED") refresh(false);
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
		if (channel) void client.removeChannel(channel);
	};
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
			(fromBroadcast) => {
				const previousIds = new Set(
					useRPGStore.getState().pendingInvites.map((invite) => invite.id),
				);

				void useRPGStore
					.getState()
					.loadInvites()
					.then(() => {
						if (disposed || !fromBroadcast) return;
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
		);

		return () => {
			disposed = true;
			unsubscribe();
		};
	}, [info, userId]);
}
