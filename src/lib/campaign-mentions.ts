import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useAuth } from "@/lib/auth";
import { canViewCharacter } from "@/lib/content-audience";
import { listLinkableEntities } from "@/lib/entity-links";
import type { MentionTarget } from "@/lib/inline-mentions";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import { canViewScopedContent } from "@/lib/worldbuilding/visibility";

export function useMentionRecords() {
	const { user } = useAuth();
	const userId = user?.id;
	const data = useRPGStore(
		useShallow((state) => ({
			activeCampaignId: state.activeCampaignId,
			campaigns: state.campaigns,
			characters: state.characters,
			npcs: state.npcs,
			sessions: state.sessions,
			items: state.items,
			locations: state.locations,
			lores: state.lores,
			factions: state.factions,
			quests: state.quests,
			worldNews: state.worldNews,
		})),
	);
	return useMemo(() => {
		const campaign = data.campaigns.find(
			({ id }) => id === data.activeCampaignId,
		);
		const role =
			campaign?.ownerId === userId && userId ? "owner" : campaign?.myRole;
		const canView = (entry: Parameters<typeof canViewScopedContent>[0]) =>
			canViewScopedContent(entry, campaign, role, data.campaigns, userId);
		const collections = {
			characters: (data.characters ?? []).filter(
				(entry) => Boolean(role) && canViewCharacter(entry, { role, userId }),
			),
			npcs: (data.npcs ?? []).filter(canView),
			sessions: campaign && role ? (data.sessions ?? []) : [],
			items: (data.items ?? []).filter(canView),
			locations: (data.locations ?? []).filter(canView),
			lores: (data.lores ?? []).filter(canView),
			factions: (data.factions ?? []).filter((entry) =>
				Boolean(
					role && campaign?.worldId && entry.worldId === campaign.worldId,
				),
			),
			customTemplates: [],
		};
		const quests = (data.quests ?? []).filter(canView);
		return {
			...collections,
			quests,
			worldNews: (data.worldNews ?? []).filter(canView),
			campaign,
			role,
			userId,
			targets: [
				...listLinkableEntities(collections).map((item) => ({
					kind: item.entityKind,
					id: item.entityId,
					name: item.name,
					path: item.path,
				})),
				...quests.map((quest) => ({
					kind: "quest" as const,
					id: quest.id,
					name: quest.title,
					path: `/quests#quest-${encodeURIComponent(quest.id)}`,
				})),
			],
		};
	}, [data, userId]);
}

type SceneTarget = { id: string; name: string; is_active: boolean };

const sceneRequests = new Map<string, Promise<SceneTarget[]>>();

function readMentionScenes(campaignId: string, viewerId: string) {
	const key = `${campaignId}:${viewerId}`;
	const pending = sceneRequests.get(key);
	if (pending) return pending;
	const client = getSupabase();
	if (!client) return Promise.resolve([]);
	const request = Promise.resolve(
		client
			.from("vtt_scenes")
			.select("id,name,is_active")
			.eq("campaign_id", campaignId),
	)
		.then(({ data, error }) => (error ? [] : (data ?? [])))
		.finally(() => {
			sceneRequests.delete(key);
		});
	sceneRequests.set(key, request);
	return request;
}

export function useMentionCatalog(sceneLookup: boolean) {
	const { campaign, role, userId, targets } = useMentionRecords();
	const campaignId = campaign?.id;
	const [scenes, setScenes] = useState<{
		campaignId: string;
		userId: string;
		rows: SceneTarget[];
	}>();
	useEffect(() => {
		if (!sceneLookup || !campaignId || !userId || !role) return;
		let active = true;
		void readMentionScenes(campaignId, userId)
			.then((rows) => {
				if (active) setScenes({ campaignId, userId, rows });
			})
			.catch(() => {});
		return () => {
			active = false;
		};
	}, [sceneLookup, campaignId, userId, role]);
	return useMemo(() => {
		const visibleScenes: MentionTarget[] = [];
		if (
			sceneLookup &&
			scenes &&
			scenes.campaignId === campaignId &&
			scenes.userId === userId &&
			role
		) {
			for (const scene of scenes.rows) {
				if (!scene.is_active && role !== "owner") continue;
				visibleScenes.push({
					kind: "scene",
					id: scene.id,
					name: scene.name,
					path: `/campaigns/${encodeURIComponent(campaignId)}/vtt?scene=${encodeURIComponent(scene.id)}`,
				});
			}
		}
		return [...targets, ...visibleScenes];
	}, [targets, sceneLookup, scenes, campaignId, userId, role]);
}
