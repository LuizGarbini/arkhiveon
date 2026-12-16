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

/** Servidor sem a atualização: as peças saem antes, para o antigo nunca sobrar. */
async function assignInSteps(
	client: NonNullable<ReturnType<typeof getSupabase>>,
	characterId: string,
	owner: string,
	masterId: string,
) {
	const { data: sheet, error: sheetError } = await client
		.from("characters")
		.select("created_by")
		.eq("id", characterId)
		.single();
	if (sheetError) throw sheetError;
	const previous = sheet.created_by;
	if (previous && previous !== masterId && previous !== owner) {
		const { data: tokens, error } = await client
			.from("vtt_tokens")
			.select("id,controlled_by")
			.eq("character_id", characterId)
			// A coluna é jsonb: uma lista solta viraria sintaxe de array do Postgres.
			.contains("controlled_by", JSON.stringify([previous]));
		if (error) throw error;
		for (const token of tokens) {
			const { error: tokenError } = await client
				.from("vtt_tokens")
				.update({
					controlled_by: Array.isArray(token.controlled_by)
						? token.controlled_by.filter((id) => id !== previous)
						: [],
				})
				.eq("id", token.id);
			if (tokenError) throw tokenError;
		}
	}
	const { data, error } = await client
		.from("characters")
		.update({ created_by: owner, user_id: masterId })
		.eq("id", characterId)
		.select("id");
	if (error) throw error;
	if (!data.length) throw new Error();
}

/**
 * Entrega a ficha a um jogador, ou devolve ao mestre. `created_by` é quem a mesa,
 * a ficha e as regras do banco já reconhecem como dono do personagem. A ficha e
 * as peças dela trocam de mão juntas, no banco: ou tudo muda, ou nada muda.
 */
export async function assignCharacterPlayer(
	characterId: string,
	playerId: string | null,
	masterId: string,
): Promise<void> {
	const client = getSupabase();
	if (!client) throw new Error("É necessário estar conectado como mestre.");
	const owner = playerId ?? masterId;
	const { error } = await client.rpc("assign_character_player", {
		p_character_id: characterId,
		...(playerId && { p_player_id: playerId }),
	});
	if (error) {
		const told = error.code === "PT409" || error.code === "42501";
		try {
			if (error.code !== "PGRST202") throw error;
			await assignInSteps(client, characterId, owner, masterId);
		} catch {
			throw new Error(
				told
					? error.message
					: "Não foi possível trocar quem joga com este personagem.",
			);
		}
	}
	useRPGStore.setState((state) => ({
		characters: state.characters.map((character) =>
			character.id === characterId
				? { ...character, createdBy: owner }
				: character,
		),
	}));
}
