import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/**
 * Mesa V2 (Tabletop V2, `/vtt-v2.html`) atrás de liberação do Console Admin.
 * A pessoa vê a V2 se ELA estiver liberada, ou se a MESA estiver liberada e
 * ela participar dessa mesa. A regra mora no banco (`can_use_vtt_v2`); o
 * cliente só recebe sim ou não, nunca a lista de quem está liberado.
 */

interface RpcCaller {
	rpc(
		fn: string,
		args: { p_campaign_id: string | null },
	): PromiseLike<{ data: unknown; error: unknown }>;
}

const UUID =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const cache = new Map<string, Promise<boolean>>();

/** Endereço da mesa V1 da campanha, para onde volta quem não tem a V2. */
export function vttV1TablePath(campaignId: string): string {
	return `/campaigns/${encodeURIComponent(campaignId)}/vtt`;
}

/** Esta pessoa pode ver a Mesa V2 nesta campanha? Erro ou offline = não. */
export function fetchVttV2Access(
	campaignId: string | null | undefined,
): Promise<boolean> {
	// ID que não é UUID nunca casa com uma mesa: vale só a liberação da pessoa.
	const id = campaignId && UUID.test(campaignId) ? campaignId : null;
	const key = id ?? "";
	const cached = cache.get(key);
	if (cached) return cached;
	const promise = (async () => {
		if (!supabase) return false;
		try {
			// A RPC ainda não está em database.types.ts.
			const client = supabase as unknown as RpcCaller;
			const { data, error } = await client.rpc("can_use_vtt_v2", {
				p_campaign_id: id,
			});
			return !error && data === true;
		} catch {
			return false;
		}
	})();
	cache.set(key, promise);
	// Só "liberado" fica em cache; "não" é consultado de novo na próxima vez.
	void promise.then((enabled) => {
		if (!enabled) cache.delete(key);
	});
	return promise;
}

/** Só para testes: esquece as respostas guardadas. */
export function resetVttV2AccessCache(): void {
	cache.clear();
}

/**
 * null = ainda verificando (nada aparece); false = sem a Mesa V2;
 * true = liberada. Busca no Supabase (efeito externo).
 */
export function useVttV2Access(
	campaignId: string | null | undefined,
): boolean | null {
	const [state, setState] = useState<{ id: string; enabled: boolean } | null>(
		null,
	);
	useEffect(() => {
		if (!campaignId) return;
		let cancelled = false;
		void fetchVttV2Access(campaignId).then((enabled) => {
			if (!cancelled) setState({ id: campaignId, enabled });
		});
		return () => {
			cancelled = true;
		};
	}, [campaignId]);
	if (!campaignId) return false;
	return state?.id === campaignId ? state.enabled : null;
}
