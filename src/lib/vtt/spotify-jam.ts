import { getSupabase } from "@/lib/supabase";

export function parseSpotifyJamLink(input: string) {
	const value = input.trim();
	if (value.length > 1024 || !value.startsWith("https://")) return null;
	try {
		const url = new URL(value);
		if (url.username || url.password || url.port) return null;
		const shortLink =
			url.hostname === "spotify.link" &&
			/^\/(?:jam\/)?[\w-]+\/?$/.test(url.pathname);
		const directLink =
			url.hostname === "open.spotify.com" &&
			/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:socialsession|jam)\/[\w-]+\/?$/i.test(
				url.pathname,
			);
		return shortLink || directLink ? url.href : null;
	} catch {
		return null;
	}
}

export async function readCampaignSpotifyJam(
	campaignId: string,
	signal: AbortSignal,
) {
	const client = getSupabase();
	if (!client) throw new Error("Campanha indisponível.");
	const { data, error } = await client
		.from("campaigns")
		.select("spotify_jam_link")
		.eq("id", campaignId)
		.abortSignal(signal)
		.single();
	if (error || !data) throw new Error("Não foi possível carregar o convite.");
	return parseSpotifyJamLink(data.spotify_jam_link ?? "");
}

export async function saveCampaignSpotifyJam(
	campaignId: string,
	link: string | null,
) {
	const client = getSupabase();
	if (!client) throw new Error("Campanha indisponível.");
	const url = link === null ? null : parseSpotifyJamLink(link);
	if (link !== null && url === null)
		throw new Error("Cole um link de convite do Spotify.");
	const { data, error } = await client
		.from("campaigns")
		.update({ spotify_jam_link: url })
		.eq("id", campaignId)
		.select("spotify_jam_link")
		.single();
	if (error || !data) throw new Error("Não foi possível atualizar o convite.");
	return parseSpotifyJamLink(data.spotify_jam_link ?? "");
}
