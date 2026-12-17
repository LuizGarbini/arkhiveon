import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Campaign, RpgSystem, UserPlan } from "@/lib/store/types";
import {
	campaignPerWorldLimitError,
	countOwnedCampaignsInWorld,
	maxOwnedCampaignsPerWorld,
	maxOwnedWorlds,
	worldLimitError,
} from "@/lib/worldbuilding/plan-limits";
import type { CampaignData } from "./agenda";
import { db } from "./backend";
import { useCampaign } from "./campaign";
import { useUserId } from "./session";

export const roleNames: Record<string, string> = {
	owner: "Mestre",
	editor: "Co-mestre",
	viewer: "Jogador",
};

export interface CampaignDraft {
	name: string;
	description: string;
	system: RpgSystem;
	/** Mundo existente, ou o nome de um novo. */
	world: { id: string } | { name: string };
	data?: CampaignData;
}

export function useOwnedWorlds() {
	const userId = useUserId();
	return useQuery({
		queryKey: ["worlds", userId],
		queryFn: async () => {
			const { data, error } = await db()
				.from("worlds")
				.select("id,name,is_default")
				.eq("owner_user_id", userId)
				.order("created_at");
			if (error) throw error;
			return data;
		},
	});
}

async function myPlan(userId: string): Promise<UserPlan> {
	const { data } = await db()
		.from("user_plans")
		.select("plan")
		.eq("user_id", userId)
		.maybeSingle();
	return data?.plan === "pro" ? "pro" : "free";
}

const blocked = () =>
	new Error("Sua conta não pode fazer isso nesta campanha.");

export function useCampaignActions() {
	const client = useQueryClient();
	const userId = useUserId();
	const { campaigns, reload, select } = useCampaign();
	const people = (id: string) =>
		Promise.all([
			client.invalidateQueries({ queryKey: ["members", id] }),
			client.invalidateQueries({ queryKey: ["pending-invites", id] }),
		]);

	return {
		/** Cria a campanha e o vínculo do mestre. Sem o vínculo, desfaz tudo. */
		async create(draft: CampaignDraft): Promise<string> {
			const plan = await myPlan(userId);
			let worldId: string;
			let newWorld = false;
			if ("id" in draft.world) {
				worldId = draft.world.id;
				if (
					countOwnedCampaignsInWorld(campaigns, worldId) >=
					maxOwnedCampaignsPerWorld(plan)
				)
					throw new Error(campaignPerWorldLimitError(plan));
			} else {
				const { data: owned, error } = await db()
					.from("worlds")
					.select("id")
					.eq("owner_user_id", userId);
				if (error) throw error;
				if (owned.length >= maxOwnedWorlds(plan))
					throw new Error(worldLimitError(plan));
				worldId = crypto.randomUUID();
				const world = await db()
					.from("worlds")
					.insert({
						id: worldId,
						owner_user_id: userId,
						name: draft.world.name.trim() || "Mundo Padrão",
						is_default: owned.length === 0,
					});
				if (world.error) throw world.error;
				newWorld = true;
			}

			const id = crypto.randomUUID();
			const undoWorld = async () => {
				if (newWorld) await db().from("worlds").delete().eq("id", worldId);
			};
			const campaign = await db()
				.from("campaigns")
				.insert({
					id,
					name: draft.name.trim(),
					description: draft.description.trim(),
					owner_id: userId,
					world_id: worldId,
					system: draft.system,
					data: draft.data ?? {},
				});
			if (campaign.error) {
				await undoWorld();
				throw campaign.error;
			}
			const membership = await db()
				.from("memberships")
				.insert({ campaign_id: id, role: "owner", user_id: userId });
			if (membership.error) {
				await db().from("campaigns").delete().eq("id", id);
				await undoWorld();
				throw membership.error;
			}
			await reload();
			void client.invalidateQueries({ queryKey: ["worlds"] });
			select(id);
			return id;
		},

		async update(
			id: string,
			patch: { name?: string; description?: string; system?: string },
		) {
			const { data, error } = await db()
				.from("campaigns")
				.update(patch)
				.eq("id", id)
				.select("id");
			if (error) throw error;
			if (!data.length) throw blocked();
			await reload();
		},

		async remove(id: string) {
			const { data, error } = await db()
				.from("campaigns")
				.delete()
				.eq("id", id)
				.select("id");
			if (error) throw error;
			if (!data.length) throw blocked();
			await reload();
		},

		async invite(campaign: Campaign, email: string, role: "editor" | "viewer") {
			const [members, invites] = await Promise.all([
				db()
					.from("memberships")
					.select("user_id")
					.eq("campaign_id", campaign.id)
					.neq("role", "owner"),
				db()
					.from("invites")
					.select("id,email")
					.eq("campaign_id", campaign.id)
					.eq("status", "pending"),
			]);
			if (members.error) throw members.error;
			if (invites.error) throw invites.error;
			const address = email.trim().toLowerCase();
			if (invites.data.some((row) => row.email.toLowerCase() === address))
				throw new Error("Essa pessoa já tem um convite esperando resposta.");
			const limit = campaign.memberLimit ?? 6;
			if (members.data.length + invites.data.length >= limit)
				throw new Error(`A mesa já está cheia: o máximo é ${limit} pessoas.`);
			const { error } = await db().from("invites").insert({
				campaign_id: campaign.id,
				email: address,
				role,
				status: "pending",
				invited_by: userId,
			});
			if (error) throw error;
			await people(campaign.id);
		},

		async revoke(campaignId: string, inviteId: string) {
			const { data, error } = await db()
				.from("invites")
				.delete()
				.eq("id", inviteId)
				.select("id");
			if (error) throw error;
			if (!data.length) throw blocked();
			await people(campaignId);
		},

		/** Remover alguém da mesa, ou sair dela. */
		async removeMember(campaignId: string, memberId: string) {
			const { error } = await db()
				.from("memberships")
				.delete()
				.eq("campaign_id", campaignId)
				.eq("user_id", memberId);
			if (error) throw error;
			if (memberId === userId) await reload();
			else {
				const { data } = await db().rpc("get_campaign_members", {
					p_campaign_id: campaignId,
				});
				await people(campaignId);
				if (data?.some((row) => row.user_id === memberId)) throw blocked();
			}
		},

		async join(link: string) {
			const id = campaignIdFrom(link);
			if (!id) throw new Error("Este link de convite não é válido.");
			const { data, error } = await db().rpc("join_campaign_via_link", {
				p_campaign_id: id,
			});
			if (error) throw error;
			await reload();
			select(id);
			return data?.[0]?.campaign_name ?? "campanha";
		},
	};
}

const campaignId = "([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})";
/** Aceita o código, o link (`…/join/{id}`) ou a mensagem inteira com o link dentro. */
export function campaignIdFrom(text: string): string | null {
	const match =
		text.match(new RegExp(`/join/${campaignId}(?![0-9a-f-])`, "i")) ??
		text.trim().match(new RegExp(`^${campaignId}$`, "i"));
	return match?.[1]?.toLowerCase() ?? null;
}

export function usePendingInvites(campaignId: string | undefined, on: boolean) {
	return useQuery({
		queryKey: ["pending-invites", campaignId],
		enabled: Boolean(campaignId) && on,
		queryFn: async () => {
			const { data, error } = await db()
				.from("invites")
				.select("id,email,role")
				.eq("campaign_id", campaignId ?? "")
				.eq("status", "pending");
			if (error) throw error;
			return data;
		},
	});
}

export function useActivity(campaignId: string | undefined) {
	return useQuery({
		queryKey: ["activity", campaignId],
		enabled: Boolean(campaignId),
		queryFn: async () => {
			const { data, error } = await db()
				.from("activity_log")
				.select("id,action,entity_kind,entity_id,entity_name,created_at")
				.eq("campaign_id", campaignId ?? "")
				.order("created_at", { ascending: false })
				.limit(6);
			if (error) throw error;
			return data;
		},
	});
}
