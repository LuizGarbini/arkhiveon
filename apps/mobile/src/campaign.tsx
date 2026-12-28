import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import type { Campaign, MembershipRole } from "@/lib/store/types";
import { isWorldStaffInWorld } from "@/lib/worldbuilding/visibility";
import { db } from "./backend";
import { useUserId } from "./session";

const activeKey = "arkhiveon.activeCampaign";

async function loadCampaigns(): Promise<Campaign[]> {
	const { data, error } = await db().rpc("get_user_accessible_campaigns");
	if (error) throw error;
	return (data ?? []).map((row) => ({
		id: row.id,
		name: row.name,
		description: row.description,
		ownerId: row.owner_id,
		worldId: row.world_id,
		system: (row.system ?? undefined) as Campaign["system"],
		myRole: row.my_role as MembershipRole,
		memberLimit: row.member_limit,
		createdAt: Date.parse(row.created_at),
	}));
}

interface CampaignState {
	campaigns: Campaign[];
	active: Campaign | null;
	/** Mestre ou co-mestre da campanha ativa. */
	isStaff: boolean;
	/** Mestre ou co-mestre em alguma campanha deste mundo: edita o grimório. */
	isWorldStaff: boolean;
	status: "loading" | "error" | "ready";
	error: unknown;
	select: (id: string) => void;
	reload: () => Promise<unknown>;
}

const CampaignContext = createContext<CampaignState | null>(null);

export function CampaignProvider({ children }: { children: ReactNode }) {
	const userId = useUserId();
	const client = useQueryClient();
	const query = useQuery({
		queryKey: ["campaigns", userId],
		queryFn: loadCampaigns,
	});
	const saved = useQuery({
		queryKey: ["active-campaign"],
		queryFn: async () => (await AsyncStorage.getItem(activeKey)) ?? "",
		staleTime: Number.POSITIVE_INFINITY,
	});
	const [chosen, setChosen] = useState<string | null>(null);
	const campaigns = query.data;
	const wanted = chosen ?? saved.data;
	const active =
		campaigns?.find((c) => c.id === wanted) ?? campaigns?.[0] ?? null;
	const activeId = active?.id;

	// Mudanças feitas por outra pessoa na mesa aparecem sem puxar a tela.
	useEffect(() => {
		if (!activeId) return;
		const channel = db().channel(`mobile-${activeId}`);
		for (const [table, kind] of [
			["characters", "character"],
			["sessions", "session"],
		] as const)
			channel.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table,
					filter: `campaign_id=eq.${activeId}`,
				},
				() => void client.invalidateQueries({ queryKey: ["entities", kind] }),
			);
		channel.subscribe();
		return () => void db().removeChannel(channel);
	}, [activeId, client]);

	const value = useMemo<CampaignState>(
		() => ({
			campaigns: campaigns ?? [],
			active,
			isStaff: active?.myRole === "owner" || active?.myRole === "editor",
			isWorldStaff: active
				? isWorldStaffInWorld(campaigns ?? [], active.worldId)
				: false,
			status:
				campaigns && !saved.isPending
					? "ready"
					: query.isError
						? "error"
						: "loading",
			error: query.error,
			select: (id) => {
				setChosen(id);
				void AsyncStorage.setItem(activeKey, id);
			},
			reload: query.refetch,
		}),
		[
			active,
			campaigns,
			query.error,
			query.isError,
			query.refetch,
			saved.isPending,
		],
	);

	return (
		<CampaignContext.Provider value={value}>
			{children}
		</CampaignContext.Provider>
	);
}

export function useCampaign(): CampaignState {
	const value = useContext(CampaignContext);
	if (!value) throw new Error("useCampaign fora do CampaignProvider");
	return value;
}
