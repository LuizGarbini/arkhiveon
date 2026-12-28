import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import type { Json } from "@/lib/database.types";
import type { PartyLootItem, Quest } from "@/lib/store/types";
import { defaultWorldEntityFields } from "@/lib/worldbuilding/visibility";
import { db } from "./backend";
import { useCampaign } from "./campaign";
import { useUserId } from "./session";

/**
 * Missões e espólio do grupo. O registro da mesa fica no servidor, onde só
 * mestre e co-mestre escrevem. O que o jogador anota (e o que foi criado antes
 * de o servidor guardar isto) continua só neste aparelho.
 */
export type GroupQuest = Pick<
	Quest,
	| "id"
	| "createdAt"
	| "updatedAt"
	| "title"
	| "description"
	| "status"
	| "category"
	| "giverNpcName"
	| "locationName"
	| "reward"
	| "notes"
> &
	Partial<Pick<Quest, "visibility">>;

interface Records {
	quests: GroupQuest;
	loot: PartyLootItem;
}
type GroupKind = keyof Records;

const tables = { quests: "campaign_quests", loot: "campaign_loot" } as const;
const logKinds = { quests: "quest", loot: "partyLoot" } as const;

/** As duas tabelas têm as mesmas colunas, e o tipo gerado exige um nome só. */
const table = (kind: GroupKind) => db().from(tables[kind] as "campaign_quests");

const missingTable = (error: { code?: string } | null) =>
	error !== null &&
	["PGRST205", "PGRST202", "42P01"].includes(error.code ?? "");

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const refused = () =>
	new Error("Este registro foi removido ou sua conta não pode mudá-lo.");

/** Missões e espólio mudam ao vivo enquanto a tela está aberta. */
export function useLiveGroupRecords() {
	const client = useQueryClient();
	const { active } = useCampaign();
	const campaignId = active?.id;
	useEffect(() => {
		if (!campaignId) return;
		// Canal à parte: um servidor sem estas tabelas não derruba o das fichas.
		const channel = db().channel(`mobile-group:${campaignId}`);
		for (const kind of ["quests", "loot"] as const)
			channel.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: tables[kind],
					filter: `campaign_id=eq.${campaignId}`,
				},
				() => void client.invalidateQueries({ queryKey: ["group", kind] }),
			);
		channel.subscribe();
		return () => void db().removeChannel(channel);
	}, [campaignId, client]);
}

export function useGroupRecords<K extends GroupKind>(kind: K) {
	type Item = Records[K];
	const client = useQueryClient();
	const userId = useUserId();
	const { active, isStaff } = useCampaign();
	const campaignId = active?.id ?? "";
	const storage = `arkhiveon.${kind}.${userId}.${campaignId}`;
	const key = ["group", kind, campaignId, userId];

	async function readLocal(): Promise<Item[]> {
		const saved: unknown = JSON.parse(
			(await AsyncStorage.getItem(storage)) ?? "[]",
		);
		return Array.isArray(saved) ? (saved as Item[]) : [];
	}
	/** Parte sempre do que está gravado, nunca do que a tela já carregou. */
	async function writeLocal(change: (items: Item[]) => Item[]) {
		const next = change(await readLocal());
		await AsyncStorage.setItem(storage, JSON.stringify(next));
	}

	const query = useQuery({
		queryKey: key,
		enabled: active !== null,
		queryFn: async () => {
			const local = await readLocal();
			const { data, error } = await table(kind)
				.select("id, data, created_at")
				.eq("campaign_id", campaignId)
				.order("created_at", { ascending: false });
			if (error && !missingTable(error)) throw error;
			const shared = data?.map(
				(row) =>
					({
						id: row.id,
						createdAt: Date.parse(row.created_at) || 0,
						...(isRecord(row.data) ? row.data : {}),
					}) as Item,
			);
			return { local, shared: shared ?? null };
		},
	});
	const local = query.data?.local ?? [];
	const saved = query.data;
	const items = useMemo(
		() => [...(saved?.local ?? []), ...(saved?.shared ?? [])],
		[saved],
	);
	const onServer = Boolean(query.data?.shared);
	const isLocal = (id: string) => local.some((item) => item.id === id);
	const reload = () => client.invalidateQueries({ queryKey: ["group", kind] });

	/** O histórico é lido por todos: missão secreta não vai para lá. */
	async function log(action: "create" | "update" | "delete", item: Item) {
		if ("visibility" in item && item.visibility === "master_secret") return;
		await db()
			.from("activity_log")
			.insert({
				action,
				campaign_id: campaignId,
				entity_kind: logKinds[kind],
				entity_id: item.id,
				entity_name: "title" in item ? item.title : item.name,
			});
	}

	async function insert(item: Item) {
		if (!active) throw new Error("Escolha uma campanha primeiro.");
		const scope =
			kind === "quests"
				? defaultWorldEntityFields(active.worldId, active.id)
				: {};
		const { error } = await table(kind).insert({
			id: item.id,
			campaign_id: campaignId,
			data: { ...scope, ...item, updatedAt: Date.now() } as unknown as Json,
		});
		// Já subiu numa tentativa anterior que caiu no meio.
		if (error?.code === "23505") return;
		if (error) throw error;
		void log("create", item);
	}

	/** Junta só o que mudou à versão atual, para não apagar a edição de outro. */
	async function patchShared(item: Item, patch: Partial<Item>) {
		const latest = await table(kind)
			.select("data")
			.eq("id", item.id)
			.maybeSingle();
		if (latest.error) throw latest.error;
		if (!latest.data) throw refused();
		const merged = {
			...(isRecord(latest.data.data) ? latest.data.data : item),
			...patch,
			updatedAt: Date.now(),
		};
		const { data, error } = await table(kind)
			.update({ data: merged as unknown as Json })
			.eq("id", item.id)
			.select("id");
		if (error) throw error;
		if (!data?.length) throw refused();
		void log("update", { ...item, ...patch });
	}

	return {
		items,
		/** Só neste aparelho: a mesa não vê. */
		local,
		isLocal,
		isPending: query.isPending,
		isError: query.isError,
		error: query.error,
		refetch: query.refetch,
		/** O que for criado agora chega ao grupo? */
		shares: onServer && isStaff,
		canEdit: (id: string) => isStaff || isLocal(id),

		async create(item: Item) {
			if (onServer && isStaff) await insert(item);
			else await writeLocal((saved) => [item, ...saved]);
			await reload();
		},

		async update(item: Item, patch: Partial<Item>) {
			if (isLocal(item.id))
				await writeLocal((saved) =>
					saved.map((old) => (old.id === item.id ? { ...old, ...patch } : old)),
				);
			else await patchShared(item, patch);
			await reload();
		},

		async remove(item: Item) {
			if (isLocal(item.id))
				await writeLocal((saved) => saved.filter((old) => old.id !== item.id));
			else {
				const { data, error } = await table(kind)
					.delete()
					.eq("id", item.id)
					.select("id");
				if (error) throw error;
				if (!data?.length) throw refused();
				void log("delete", item);
			}
			await reload();
		},

		/** Sobe as anotações deste aparelho. O que falhar continua aqui. */
		async share() {
			try {
				for (const item of await readLocal()) {
					await insert(item);
					await writeLocal((saved) =>
						saved.filter((old) => old.id !== item.id),
					);
				}
			} finally {
				await reload();
			}
		},
	};
}

/** Entrega no servidor: o item entra na mochila da ficha de uma vez só. */
export async function deliverLoot(
	campaignId: string,
	item: PartyLootItem,
	characterId: string,
) {
	const { error } = await db().rpc("deliver_campaign_loot", {
		p_campaign_id: campaignId,
		p_deliveries: [{ lootId: item.id, characterId, quantity: item.quantity }],
	});
	if (error) throw error;
}
