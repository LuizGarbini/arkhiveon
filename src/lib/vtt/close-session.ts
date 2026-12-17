import type { Json } from "@/lib/database.types";
import { createRemoteEntity } from "@/lib/remote-store";
import { useRPGStore } from "@/lib/store";
import type { LootDelivery, Session } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import { beginFeedSession, loadFeed } from "./feed-sync";
import { useRollStore } from "./roll-store";
import type { SessionFindings, XpAward } from "./session-draft";

/** Pistas achadas desde `since`. Sem resposta, a crônica só fica sem elas. */
export async function loadSessionFindings(
	since: string,
	sceneIds: readonly string[],
): Promise<SessionFindings[]> {
	const client = getSupabase();
	if (!client || !sceneIds.length) return [];
	const { data: attempts } = await client
		.from("vtt_discovery_attempts")
		.select("discovery_id, actor_name")
		.in("scene_id", [...sceneIds])
		.eq("found", true)
		.gte("attempted_at", since)
		.order("attempted_at")
		.limit(40);
	if (!attempts?.length) return [];
	const { data: discoveries } = await client
		.from("vtt_scene_discoveries")
		.select("id, label, title")
		.in(
			"id",
			attempts.map(({ discovery_id }) => discovery_id),
		);
	// O rótulo é o do botão ("Falar com Tessa"); o título é o da descoberta.
	const labels = new Map(
		discoveries?.map(({ id, label, title }) => [id, title.trim() || label]),
	);
	const seen = new Set<string>();
	return attempts.flatMap(({ discovery_id, actor_name }) => {
		const label = labels.get(discovery_id);
		if (!label || seen.has(discovery_id)) return [];
		seen.add(discovery_id);
		return [{ label, who: actor_name }];
	});
}

type Result =
	| { ok: true; number: number }
	| {
			ok: false;
			message: string;
			/** Crônica com que outra aba ou o co-mestre já encerrou esta sessão. */
			closedId?: string;
			/** O chat virou sem crônica: este é o que vale agora. */
			feedSessionId?: string | null;
	  };

const NO_ANSWER =
	"Sem resposta do servidor. Tente de novo: se já tiver sido gravado, nada entra duas vezes.";

/** Servidor sem a atualização: grava a crônica e limpa o chat, como antes. */
async function closeWithoutRewards(
	campaignId: string,
	session: Session,
): Promise<Result> {
	try {
		await createRemoteEntity(
			"session",
			{ ...session, feedSessionId: useRollStore.getState().sessionId },
			campaignId,
		);
	} catch (error) {
		const code = (error as { code?: string } | null)?.code;
		// 23505: um envio anterior já tinha gravado esta crônica.
		if (code !== "23505")
			return {
				ok: false,
				message: code ? "A crônica não foi gravada." : NO_ANSWER,
			};
	}
	const feed = await beginFeedSession(campaignId);
	return feed.ok
		? { ok: true, number: session.number }
		: {
				ok: false,
				message:
					"A crônica foi gravada, mas o chat não foi limpo. Tente de novo.",
			};
}

/**
 * Grava a crônica, o XP e o tesouro de uma vez. O id da crônica vem de quem
 * chama: repetir com o mesmo id nunca entrega duas vezes.
 */
export async function closeSession(
	campaignId: string,
	session: Session,
	awards: readonly XpAward[],
	deliveries: readonly LootDelivery[],
): Promise<Result> {
	const client = getSupabase();
	if (!client) return { ok: false, message: "Sem conexão com o servidor." };
	const store = useRPGStore.getState();
	let result: Result;
	if (store.groupRecordsStatus === "ready") {
		const { data, error } = await client.rpc("close_campaign_session", {
			p_session_id: session.id,
			p_campaign_id: campaignId,
			p_session: session as unknown as Json,
			p_xp: awards as unknown as Json,
			p_deliveries: deliveries as unknown as Json,
		});
		if (error?.code === "PT409" && error.hint === "feed")
			await loadFeed(campaignId, { quiet: true });
		if (error)
			result = {
				ok: false,
				message: !error.code
					? NO_ANSWER
					: ["PT409", "42501", "22023"].includes(error.code)
						? `${error.message} Nada foi gravado.`
						: "O servidor recusou o encerramento. Nada foi gravado.",
				...(error.code === "PT409" &&
					(error.hint === "feed"
						? { feedSessionId: useRollStore.getState().sessionId }
						: error.details && { closedId: error.details })),
			};
		else
			result = {
				ok: true,
				number: Number((data as { number?: number } | null)?.number),
			};
	} else result = await closeWithoutRewards(campaignId, session);
	await store.refreshDelivered().catch(() => {});
	return result;
}
