import { getSupabase } from "@/lib/supabase";
import { mapWallRow } from "./walls";

export async function loadPassageLayout(sceneId: string, signal?: AbortSignal) {
	const client = getSupabase();
	if (!client)
		throw new Error("Não foi possível verificar o espaço na cena de destino.");

	const tokenQuery = client
		.from("vtt_tokens")
		.select("id, x, y, size_cells")
		.eq("scene_id", sceneId)
		.eq("layer", "token");
	const wallQuery = client
		.from("vtt_walls")
		.select("id, scene_id, x1, y1, x2, y2, kind, is_open")
		.eq("scene_id", sceneId);
	const [tokens, walls] = await Promise.all([
		signal ? tokenQuery.abortSignal(signal) : tokenQuery,
		signal ? wallQuery.abortSignal(signal) : wallQuery,
	]);
	if (tokens.error || walls.error)
		throw new Error("Não foi possível verificar o espaço na cena de destino.");

	return {
		occupants: tokens.data.map(({ id, x, y, size_cells }) => ({
			id,
			x: Number(x),
			y: Number(y),
			sizeCells: Number(size_cells),
		})),
		walls: walls.data.map(mapWallRow),
	};
}
