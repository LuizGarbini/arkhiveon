import type { PartyLootItem, Quest } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";

export type ImportedExtras = {
	quests: Quest[];
	loot: (PartyLootItem & { campaignId?: string })[];
};

const list = (value: unknown) => (Array.isArray(value) ? value : []);

/**
 * Só para servidores sem a tabela de missões e saques. Neles, o que veio num
 * arquivo fica no registro da importação, que só o mestre lê, e volta à tela
 * quando a campanha abre. Com a tabela, o próprio servidor faz a passagem.
 */
export async function loadImportedExtras(
	campaignId: string,
): Promise<ImportedExtras> {
	const { data, error } =
		(await getSupabase()
			?.from("campaign_imports")
			.select("extras")
			.eq("campaign_id", campaignId)
			.eq("status", "done")
			.maybeSingle()) ?? {};
	// Banco sem a atualização ou sem rede: a campanha abre normalmente.
	if (error || !data) return { quests: [], loot: [] };
	const extras = data.extras as Record<string, unknown> | null;
	return {
		quests: list(extras?.quests) as Quest[],
		loot: (list(extras?.loot) as PartyLootItem[]).map((item) => ({
			...item,
			campaignId,
		})),
	};
}

const missingFrom = <T extends { id: string }>(
	current: readonly T[],
	stored: readonly T[],
) => {
	const ids = new Set(current.map(({ id }) => id));
	return stored.filter(({ id }) => !ids.has(id));
};

/** Junta sem repetir. Espólio importado de outra campanha sai da mochila. */
export function mergeImportedExtras(
	state: { quests: Quest[]; partyLoot: PartyLootItem[] },
	campaignId: string,
	extras: ImportedExtras,
) {
	const loot = state.partyLoot.filter((item: ImportedExtras["loot"][number]) =>
		item.campaignId ? item.campaignId === campaignId : true,
	);
	return {
		quests: [...state.quests, ...missingFrom(state.quests, extras.quests)],
		partyLoot: [...loot, ...missingFrom(loot, extras.loot)],
	};
}
