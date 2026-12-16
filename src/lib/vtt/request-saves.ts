import type { WeaponAbility } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import type { AreaFootprint } from "./area-impact";

/** Pede o teste a uma ou mais miniaturas. O mesmo `batchId` repete sem duplicar. */
export async function requestVttSaves(input: {
	sceneId: string;
	batchId: string;
	tokenIds: readonly string[];
	ability: WeaponAbility;
	dc: number;
	label: string;
	footprint?: AreaFootprint;
}): Promise<{ ok: true } | { ok: false; message: string }> {
	const unknown = "Não foi possível confirmar o pedido. Tente novamente.";
	const client = getSupabase();
	if (!client) return { ok: false, message: unknown };
	const args = {
		p_scene_id: input.sceneId,
		p_batch_id: input.batchId,
		p_ids: [...input.tokenIds],
		p_ability: input.ability,
		p_dc: input.dc,
		p_label: input.label.slice(0, 80),
	};
	try {
		let { error } = await client.rpc("request_vtt_saves", {
			...args,
			...(input.footprint && { p_footprint: input.footprint }),
		});
		if (input.footprint && error?.code === "PGRST202")
			({ error } = await client.rpc("request_vtt_saves", args));
		if (!error) return { ok: true };
		return {
			ok: false,
			message:
				error.code === "42501"
					? "Publique a cena para pedir salvaguardas."
					: unknown,
		};
	} catch {
		return { ok: false, message: unknown };
	}
}
