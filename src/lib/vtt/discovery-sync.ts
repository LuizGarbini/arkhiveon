import type { Database, Json } from "@/lib/database.types";
import { readEntityLinks } from "@/lib/entity-links";
import type { EntityLink } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import { type DiscoveryKind, discoveryKind } from "./discovery-kind";

export type SceneDiscoveryRow =
	Database["public"]["Tables"]["vtt_scene_discoveries"]["Row"];
export type SceneDiscoveryDraft =
	Database["public"]["Tables"]["vtt_scene_discoveries"]["Insert"] & {
		id: string;
	};

export type SceneDiscoveryContent = Omit<
	SceneDiscoveryDraft,
	"id" | "scene_id" | "x_ratio" | "y_ratio" | "shared_letter"
>;

export type DiscoveryRewardStatus = "available" | "claimed" | "taken";

type DiscoveryReward = {
	name: string;
	quantity: number;
	status: DiscoveryRewardStatus;
};

export type DiscoveryShareStatus = "available" | "shared";

export type PlayerDiscovery = {
	id: string;
	label: string;
	skill: string;
	hint: string;
	position: { x: number; y: number } | null;
	card: {
		title: string;
		body: string;
		entityLinks?: EntityLink[];
		kind?: DiscoveryKind;
		triggered?: boolean;
		trapDamage?: { amount: number; applied: boolean };
		reward?: DiscoveryReward;
	} | null;
	total: number | null;
	shareStatus?: DiscoveryShareStatus;
	directOpen?: boolean;
	/** Conversa trivial: abre sem dado. */
	noTest?: boolean;
	/** Personagem que mostrou a carta à mesa. */
	sharedBy?: string;
};

export type DiscoveryAttempt = {
	total: number;
	die: number | null;
	card: PlayerDiscovery["card"];
};

function jsonObject(data: Json | null) {
	return data && typeof data === "object" && !Array.isArray(data) ? data : null;
}

function readCard(item: {
	[key: string]: Json | undefined;
}): PlayerDiscovery["card"] {
	if (
		(item.found !== true && item.triggered !== true) ||
		typeof item.title !== "string" ||
		typeof item.body !== "string"
	)
		return null;
	const reward = jsonObject(item.reward ?? null);
	const entityLinks =
		item.found === true && item.triggered !== true
			? readEntityLinks(item.entity_links)
			: [];
	return {
		title: item.title,
		body: item.body,
		...(entityLinks.length && { entityLinks }),
		...(item.kind && { kind: discoveryKind(item.kind) }),
		...(item.triggered === true && {
			triggered: true,
			...(typeof item.trap_damage === "number" &&
				Number.isInteger(item.trap_damage) &&
				item.trap_damage >= 1 &&
				item.trap_damage <= 9999 && {
					trapDamage: {
						amount: item.trap_damage,
						applied: item.trap_damage_applied === true,
					},
				}),
		}),
		...(reward &&
			typeof reward.name === "string" &&
			typeof reward.quantity === "number" &&
			(reward.status === "available" ||
				reward.status === "claimed" ||
				reward.status === "taken") && {
				reward: {
					name: reward.name,
					quantity: reward.quantity,
					status: reward.status,
				},
			}),
	};
}

export function readPlayerDiscoveries(data: Json | null): PlayerDiscovery[] {
	if (!Array.isArray(data)) return [];
	return data.flatMap((entry) => {
		const item = jsonObject(entry);
		if (
			!item ||
			typeof item.id !== "string" ||
			typeof item.label !== "string" ||
			typeof item.skill !== "string" ||
			typeof item.hint !== "string"
		)
			return [];
		const position =
			item.nearby === true &&
			typeof item.x_ratio === "number" &&
			typeof item.y_ratio === "number" &&
			Number.isFinite(item.x_ratio) &&
			Number.isFinite(item.y_ratio)
				? { x: item.x_ratio, y: item.y_ratio }
				: null;
		const card = readCard(item);
		if (!position && !card) return [];
		return [
			{
				id: item.id,
				label: item.label,
				skill: item.skill,
				hint: item.hint,
				position,
				card,
				total: typeof item.total === "number" ? item.total : null,
				...(item.direct_open === true && { directOpen: true }),
				...(item.no_test === true && { noTest: true }),
				...(typeof item.shared_by === "string" &&
					item.shared_by && { sharedBy: item.shared_by }),
				...((item.share_status === "available" ||
					item.share_status === "shared") && {
					shareStatus: item.share_status,
				}),
			},
		];
	});
}

export function isMissingDiscoveries(error: unknown) {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		["42P01", "42883", "PGRST202", "PGRST205"].some(
			(code) => code === error.code,
		)
	);
}

function connected() {
	const client = getSupabase();
	if (!client) throw new Error("Sem conexão com a mesa.");
	return client;
}

export async function loadStaffDiscoveries(
	sceneId: string,
	signal: AbortSignal,
) {
	const { data, error } = await connected()
		.from("vtt_scene_discoveries")
		.select("*")
		.eq("scene_id", sceneId)
		.order("created_at")
		.abortSignal(signal);
	if (error) throw error;
	return data;
}

export async function loadDiscoveryActivity(
	sceneId: string,
	signal: AbortSignal,
) {
	const { data, error } = await connected()
		.from("vtt_discovery_attempts")
		.select(
			"discovery_id,user_id,actor_name,attempted_at,found,triggered_body,trap_damage,trap_damage_applied,reward_claimed,total,die",
		)
		.eq("scene_id", sceneId)
		.not("attempted_at", "is", null)
		.order("attempted_at", { ascending: false })
		.limit(20)
		.abortSignal(signal);
	if (error) throw error;
	return data;
}

export type DiscoveryActivity = Awaited<
	ReturnType<typeof loadDiscoveryActivity>
>;

export async function loadOpenChestPoints(
	sceneId: string,
	signal: AbortSignal,
) {
	const { data, error } = await connected()
		.rpc("vtt_scene_open_chests", { p_scene_id: sceneId })
		.abortSignal(signal);
	if (error) throw error;
	if (!Array.isArray(data)) return [];
	return data.flatMap((item) => {
		const point = jsonObject(item);
		const x = point?.x;
		const y = point?.y;
		return typeof x === "number" &&
			x >= 0 &&
			x <= 1 &&
			typeof y === "number" &&
			y >= 0 &&
			y <= 1
			? [{ x, y }]
			: [];
	});
}

export async function loadPlayerDiscoveries(
	sceneId: string,
	tokenId: string | undefined,
	signal: AbortSignal,
) {
	const { data, error } = await connected()
		.rpc("vtt_discoveries_for_player", {
			p_scene_id: sceneId,
			p_token_id: tokenId,
		})
		.abortSignal(signal);
	if (error) throw error;
	return readPlayerDiscoveries(data);
}

export type PlayerPassage =
	Database["public"]["Functions"]["vtt_player_passages"]["Returns"][number];

export async function loadPlayerPassages(
	sceneId: string,
	tokenId: string,
	signal: AbortSignal,
): Promise<PlayerPassage[]> {
	const { data, error } = await connected()
		.rpc("vtt_player_passages", { p_scene_id: sceneId, p_token_id: tokenId })
		.abortSignal(signal);
	if (error) throw error;
	return data ?? [];
}

export async function saveSceneDiscovery(draft: SceneDiscoveryDraft) {
	const { data, error } = await connected()
		.from("vtt_scene_discoveries")
		.upsert(draft)
		.select()
		.single();
	if (error) throw error;
	return data;
}

export async function removeSceneDiscovery(sceneId: string, id: string) {
	const { data, error } = await connected()
		.from("vtt_scene_discoveries")
		.delete()
		.eq("scene_id", sceneId)
		.eq("id", id)
		.select("id");
	if (error || !data?.length) throw error ?? new Error("Pista indisponível.");
}

export async function attemptSceneDiscovery(
	sceneId: string,
	discoveryId: string,
	tokenId: string,
	roll?: { total: number } | { modifier: number } | { talk: true },
): Promise<DiscoveryAttempt> {
	const client = connected();
	const args = {
		p_scene_id: sceneId,
		p_discovery_id: discoveryId,
		p_token_id: tokenId,
	};
	const { data, error } =
		roll && "talk" in roll
			? await client.rpc("vtt_talk_discovery", args)
			: roll
				? await client.rpc("vtt_attempt_discovery", {
						...args,
						...("total" in roll
							? { p_total: roll.total }
							: { p_modifier: roll.modifier }),
					})
				: await client.rpc("vtt_open_discovery_chest", args);
	if (error) throw error;
	const item = jsonObject(data);
	if (!item || typeof item.total !== "number")
		throw new Error("Resultado da pista indisponível.");
	return {
		total: item.total,
		die: typeof item.die === "number" ? item.die : null,
		card: readCard(item),
	};
}

/** Devolve a pista a quem não achou nada. Só a equipe da mesa pode. */
export async function allowDiscoveryRetry(
	sceneId: string,
	discoveryId: string,
	userId: string,
) {
	const { data, error } = await connected().rpc("vtt_allow_discovery_retry", {
		p_scene_id: sceneId,
		p_discovery_id: discoveryId,
		p_user_id: userId,
	});
	if (isMissingDiscoveries(error))
		throw new Error("Esta mesa ainda não permite outra tentativa.");
	if (error || data !== true)
		throw new Error("Não foi possível liberar a tentativa. Tente de novo.");
}

export async function shareDiscoveryLetter(
	sceneId: string,
	discoveryId: string,
	card: { title: string; body: string },
) {
	const { data, error } = await connected().rpc("vtt_share_discovery_letter", {
		p_scene_id: sceneId,
		p_discovery_id: discoveryId,
		p_title: card.title,
		p_body: card.body,
	});
	if (error?.code === "42501" || error?.code === "40001")
		throw new Error(error.message);
	if (error || data !== true)
		throw new Error("Não foi possível compartilhar a carta. Tente novamente.");
}

export async function claimDiscoveryReward(
	sceneId: string,
	discoveryId: string,
	tokenId: string,
): Promise<Exclude<DiscoveryRewardStatus, "available">> {
	const { data, error } = await connected().rpc("vtt_claim_discovery_reward", {
		p_scene_id: sceneId,
		p_discovery_id: discoveryId,
		p_token_id: tokenId,
	});
	if (error) {
		throw new Error(
			error.code === "42501"
				? error.message
				: "Não foi possível recolher o tesouro.",
		);
	}
	const status = jsonObject(data)?.status;
	if (status === "claimed" || status === "taken") return status;
	throw new Error("Não foi possível confirmar o tesouro.");
}

export function subscribeSceneDiscoveries(
	sceneId: string,
	staff: boolean,
	tokenId: string | undefined,
	refresh: () => void,
	onSceneRevision?: () => void,
	onStaffActivity?: () => void,
) {
	const client = getSupabase();
	if (!client) return;
	const channel = client
		.channel(`vtt-discoveries:${sceneId}:${crypto.randomUUID()}`)
		.on(
			"postgres_changes",
			{
				event: "*",
				schema: "public",
				table: "vtt_scene_discovery_revisions",
				filter: `scene_id=eq.${sceneId}`,
			},
			() => {
				refresh();
				onSceneRevision?.();
			},
		);
	if (staff && onStaffActivity) {
		channel.on(
			"postgres_changes",
			{
				event: "*",
				schema: "public",
				table: "vtt_scene_discovery_activity_revisions",
				filter: `scene_id=eq.${sceneId}`,
			},
			onStaffActivity,
		);
	}
	if (!staff) {
		channel.on(
			"postgres_changes",
			{
				event: "*",
				schema: "public",
				table: "vtt_fog_states",
				filter: `scene_id=eq.${sceneId}`,
			},
			refresh,
		);
	}
	if (!staff && tokenId) {
		channel.on(
			"postgres_changes",
			{
				event: "UPDATE",
				schema: "public",
				table: "vtt_tokens",
				filter: `id=eq.${tokenId}`,
			},
			(event) => {
				if (!event.new || event.new.scene_id !== sceneId) return;
				refresh();
			},
		);
	}
	channel.subscribe((status) => {
		if (status === "SUBSCRIBED") {
			refresh();
			onSceneRevision?.();
			onStaffActivity?.();
		}
	});
	return () => {
		void client.removeChannel(channel);
	};
}
