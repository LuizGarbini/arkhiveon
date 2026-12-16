import { useRPGStore } from "./store";
import { getSupabase } from "./supabase";

export type CampaignPlayer = { userId: string; name: string };

const FRESH_MS = 30_000;
const loaded = new Map<
	string,
	{ at: number; players: Promise<CampaignPlayer[]> }
>();

async function fetchPlayers(campaignId: string): Promise<CampaignPlayer[]> {
	const client = getSupabase();
	if (!client) throw new Error();
	const { data, error } = await client.rpc("get_campaign_members", {
		p_campaign_id: campaignId,
	});
	if (error) throw error;
	const rows: readonly Record<string, unknown>[] = data ?? [];
	return rows
		.filter((row) => row.role !== "owner" && typeof row.user_id === "string")
		.map((row) => ({
			userId: String(row.user_id),
			name:
				(typeof row.display_name === "string" && row.display_name.trim()) ||
				(typeof row.email === "string" && row.email.split("@")[0]) ||
				"Jogador",
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

/** Quem pode receber um personagem. Vários controles na tela pedem a mesma lista. */
export function loadCampaignPlayers(
	campaignId: string,
): Promise<CampaignPlayer[]> {
	const known = loaded.get(campaignId);
	if (known && Date.now() - known.at < FRESH_MS) return known.players;
	const players = fetchPlayers(campaignId);
	loaded.set(campaignId, { at: Date.now(), players });
	players.catch(() => loaded.delete(campaignId));
	return players;
}

/**
 * Entrega a ficha a um jogador, ou devolve ao mestre. `created_by` é quem a mesa,
 * a ficha e as regras do banco já reconhecem como dono do personagem. `user_id`
 * volta ao mestre para que quem jogava antes não continue com o controle.
 */
export async function assignCharacterPlayer(
	characterId: string,
	playerId: string | null,
	masterId: string,
): Promise<void> {
	const client = getSupabase();
	if (!client) throw new Error("É necessário estar conectado como mestre.");
	const owner = playerId ?? masterId;
	const previous = useRPGStore
		.getState()
		.characters.find(({ id }) => id === characterId)?.createdBy;
	const { data, error } = await client
		.from("characters")
		.update({ created_by: owner, user_id: masterId })
		.eq("id", characterId)
		.select("id");
	if (error || !data?.length)
		throw new Error("Não foi possível trocar quem joga com este personagem.");
	// Uma peça posta pelo próprio jogador leva o nome dele: também muda de mão.
	if (previous && previous !== masterId) {
		const { data: tokens } = await client
			.from("vtt_tokens")
			.select("id,controlled_by")
			.eq("character_id", characterId)
			.contains("controlled_by", [previous]);
		for (const token of tokens ?? [])
			await client
				.from("vtt_tokens")
				.update({
					controlled_by: Array.isArray(token.controlled_by)
						? token.controlled_by.filter((id) => id !== previous)
						: [],
				})
				.eq("id", token.id);
	}
	useRPGStore.setState((state) => ({
		characters: state.characters.map((character) =>
			character.id === characterId
				? { ...character, createdBy: owner }
				: character,
		),
	}));
}
