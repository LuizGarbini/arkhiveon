import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { PartyLootItem, Quest } from "@/lib/store/types";
import { useCampaign } from "./campaign";
import { useUserId } from "./session";

/** O servidor do Arkhiveon ainda não guarda missões nem espólio: ficam no aparelho. */
export type LocalQuest = Pick<
	Quest,
	| "id"
	| "createdAt"
	| "title"
	| "description"
	| "status"
	| "category"
	| "giverNpcName"
	| "locationName"
	| "reward"
	| "notes"
>;
interface LocalKinds {
	quests: LocalQuest;
	loot: PartyLootItem;
}

export function useOnDevice<K extends keyof LocalKinds>(kind: K) {
	type Item = LocalKinds[K];
	const client = useQueryClient();
	const userId = useUserId();
	const { active } = useCampaign();
	const name = `arkhiveon.${kind}.${userId}.${active?.id ?? ""}`;
	const key = ["on-device", name];
	async function read(): Promise<Item[]> {
		const saved: unknown = JSON.parse(
			(await AsyncStorage.getItem(name)) ?? "[]",
		);
		return Array.isArray(saved) ? (saved as Item[]) : [];
	}
	const query = useQuery({
		queryKey: key,
		enabled: active !== null,
		staleTime: Number.POSITIVE_INFINITY,
		queryFn: read,
	});
	const items = query.data ?? [];

	/** Parte sempre do que está gravado, nunca do que a tela já carregou. */
	async function write(change: (items: Item[]) => Item[]) {
		const next = change(await read());
		await AsyncStorage.setItem(name, JSON.stringify(next));
		client.setQueryData(key, next);
	}

	return {
		items,
		isPending: query.isPending,
		save: (item: Item) =>
			write((saved) =>
				saved.some((old) => old.id === item.id)
					? saved.map((old) => (old.id === item.id ? item : old))
					: [item, ...saved],
			),
		remove: (id: string) =>
			write((saved) => saved.filter((item) => item.id !== id)),
	};
}
