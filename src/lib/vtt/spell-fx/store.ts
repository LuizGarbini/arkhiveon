import { create } from "zustand";
import { getSupabase } from "@/lib/supabase";
import { followCast } from "../spell-follow";
import { loadSpellCatalog, projectilesFor, resolveSpellFx } from "./registry";
import type { SpellFx, SpellTone } from "./types";

export type SpellNotice = {
	id: string;
	sceneId: string;
	casterTokenId: string;
	targetTokenIds: readonly string[];
	spellKey: string | null;
	slotLevel: number | null;
	/** Hora do servidor: o aviso pode chegar depois do dano e da área. */
	createdAt?: string;
};
export type ActiveSpell = SpellNotice & {
	fx: SpellFx;
	tone: SpellTone;
	projectiles?: number;
	/** Nome do catálogo. Magia própria não tem chave e fica sem nome na mesa. */
	spellName: string | null;
	startedAt: number;
};

type SpellFxState = {
	cast: ActiveSpell | null;
	/** Alguém está escolhendo alvos na ficha: a mesa calcula quem está à vista. */
	picking: boolean;
	/** Ids dos tokens à vista, separados por vírgula. `null`: ainda não se sabe. */
	sight: string | null;
};

export const useSpellFxStore = create<SpellFxState>(() => ({
	cast: null,
	picking: false,
	sight: null,
}));

const played = new Set<string>();

/** Toca uma vez por id, venha o aviso deste aparelho ou do tempo real. */
export async function playSpell(notice: SpellNotice) {
	if (played.has(notice.id)) return;
	played.add(notice.id);
	if (played.size > 200) {
		const [oldest] = played;
		if (oldest) played.delete(oldest);
	}
	const catalog = await loadSpellCatalog().catch(() => null);
	const { fx, tone } = resolveSpellFx(catalog, notice.spellKey);
	useSpellFxStore.setState({
		cast: {
			...notice,
			fx,
			tone,
			spellName:
				(notice.spellKey && catalog?.rows.get(notice.spellKey)?.[4]) || null,
			projectiles: projectilesFor(notice.spellKey, notice.slotLevel),
			startedAt: performance.now(),
		},
	});
	if (catalog) followCast(notice, catalog);
}

/**
 * Quem participa do efeito para este olhar. Sem ver o conjurador, ou com alvos
 * e nenhum à vista, nada toca: uma trilha que some na névoa já seria uma pista.
 */
export function visibleCast(
	cast: Pick<SpellNotice, "casterTokenId" | "targetTokenIds">,
	canSee: (tokenId: string) => boolean,
): { caster: string; targets: string[] } | null {
	if (!canSee(cast.casterTokenId)) return null;
	const targets = cast.targetTokenIds.filter(canSee);
	if (cast.targetTokenIds.length && !targets.length) return null;
	return { caster: cast.casterTokenId, targets };
}

/** Só o que acontece a partir de agora. Histórico não vira animação. */
export function subscribeSpells(sceneId: string): () => void {
	const client = getSupabase();
	if (!client) return () => {};
	const channel = client
		.channel(`vtt-spells:${sceneId}`)
		.on(
			"postgres_changes",
			{
				event: "INSERT",
				schema: "public",
				table: "vtt_spell_events",
				filter: `scene_id=eq.${sceneId}`,
			},
			({ new: row }) => {
				void playSpell({
					id: row.id,
					sceneId: row.scene_id,
					casterTokenId: row.caster_token_id,
					targetTokenIds: row.target_token_ids ?? [],
					spellKey: row.spell_key,
					slotLevel: row.slot_level,
					createdAt: row.created_at,
				});
			},
		)
		.subscribe();
	return () => {
		void client.removeChannel(channel);
		useSpellFxStore.setState({ cast: null, sight: null });
	};
}
