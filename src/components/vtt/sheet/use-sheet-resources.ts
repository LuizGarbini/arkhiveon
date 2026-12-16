import { useCanLinkOnSheet } from "@/components/character-sheet/use-linked-items";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth";
import {
	canEditCharacterResources,
	changedResources,
	characterResourcePatch,
	type ResourceChanges,
	saveCharacterResources,
} from "@/lib/character-resources";
import { saveCharacterVision, type VisionValues } from "@/lib/character-vision";
import {
	castSpell,
	changeSpellSlots,
	type SlotChange,
	type SlotOwner,
	type SlotResult,
} from "@/lib/spell-slot-changes";
import type { Character, Spell } from "@/lib/store/types";
import { loadSpellCatalog, spellKeyOf } from "@/lib/vtt/spell-fx/registry";
import { playSpell } from "@/lib/vtt/spell-fx/store";
import { saveTokenSheet, tokenSheetCharacter } from "@/lib/vtt/token-sheet";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { CastRequest } from "./spell-cast-panel";

export interface SheetResourceApi {
	/** Mestre, co-mestre ou quem criou a ficha. */
	canEdit: boolean;
	/** Mestre ou co-mestre: também pode conceder Inspiração. */
	isStaff: boolean;
	independent?: boolean;
	saveIndependent?: (patch: Partial<Character>) => Promise<void>;
	/** Muda os recursos: a tela muda na hora; se falhar, volta e avisa. */
	save: (changes: ResourceChanges) => Promise<boolean>;
	/** Gasta, devolve ou descansa. O banco decide; a tela espera a resposta. */
	changeSlots: (change: SlotChange) => Promise<boolean>;
	/** Quem aparece conjurando na mesa. Sem token, a magia só gasta o espaço. */
	casterTokenId?: string;
	/** Lança a magia. Quem chama mostra a falha e repete com o mesmo id. */
	cast: (spell: Spell, request: CastRequest) => Promise<SlotResult>;
	/** Muda a visão (na luz e no escuro); mesma regra de quem pode editar. */
	saveVision: (values: VisionValues) => void;
}

/**
 * Edição dos recursos da ficha na mesa (espaços de magia, Inspiração,
 * salvaguardas contra a morte, dados de vida). Mestre e co-mestre gravam pela
 * ficha; o jogador, pela função do banco (ver `saveCharacterResources`).
 */
export function useSheetResources(
	character: Character | null,
	cloneTokenId?: string,
	saveIndependent?: (patch: Partial<Character>) => Promise<void>,
	casterTokenId?: string,
): SheetResourceApi {
	const isStaff = useVTTStore((s) => s.isGM || s.isCoGM);
	const linkable = useCanLinkOnSheet({ createdBy: character?.createdBy });
	const { user } = useAuth();
	const toast = useToast();
	const canEdit =
		Boolean(character) &&
		canEditCharacterResources({
			isStaff,
			isCampaignEditor: linkable,
			userId: user?.id,
			createdBy: character?.createdBy,
		});
	const owner: SlotOwner | null = cloneTokenId
		? { tokenId: cloneTokenId }
		: character
			? { characterId: character.id }
			: null;
	return {
		canEdit,
		casterTokenId,
		changeSlots: async (change) => {
			if (!owner || !canEdit) return false;
			const id = crypto.randomUUID();
			let result = await changeSpellSlots(id, owner, change, isStaff);
			// O mesmo id: se a primeira resposta se perdeu, nada acontece duas vezes.
			if (!result.ok && result.uncertain)
				result = await changeSpellSlots(id, owner, change, isStaff);
			if (!result.ok) toast.error({ title: result.message });
			return result.ok;
		},
		cast: async (spell, { eventId, slot, slotLevel, targetIds, share }) => {
			if (!owner || !canEdit)
				return {
					ok: false,
					message: "Você não pode mudar os recursos desta ficha.",
					uncertain: false,
				};
			const sceneId = useVTTStore.getState().activeSceneId ?? undefined;
			const catalog = await loadSpellCatalog().catch(() => null);
			const spellKey = catalog && spellKeyOf(catalog, spell);
			const result = await castSpell(
				eventId,
				owner,
				{
					spellLevel: Math.max(0, Math.min(9, Math.trunc(spell.level) || 0)),
					slot,
					sceneId,
					casterTokenId,
					targetTokenIds: targetIds,
					spellKey,
					share,
				},
				isStaff,
			);
			if (result.ok && sceneId && casterTokenId)
				void playSpell({
					id: eventId,
					sceneId,
					casterTokenId,
					targetTokenIds: targetIds,
					spellKey,
					slotLevel,
				});
			return result;
		},
		isStaff,
		independent: Boolean(cloneTokenId),
		saveIndependent,
		save: async (changes) => {
			if (!character || !canEdit) return false;
			if (cloneTokenId) {
				try {
					const row = useVTTStore.getState().tokenSheets[cloneTokenId];
					if (!row) return false;
					const sheet = tokenSheetCharacter(row);
					await saveTokenSheet(
						cloneTokenId,
						characterResourcePatch(sheet, changedResources(sheet, changes)),
					);
					return true;
				} catch {
					toast.error({
						title: "Não foi possível salvar os recursos do clone.",
					});
					return false;
				}
			}
			return saveCharacterResources({
				characterId: character.id,
				changes,
				isStaff,
			}).then((result) => {
				if (!result.ok) toast.error({ title: result.message });
				return result.ok;
			});
		},
		saveVision: (values) => {
			if (!character || !canEdit) return;
			if (cloneTokenId) {
				void saveTokenSheet(cloneTokenId, values).catch(() =>
					toast.error({ title: "Não foi possível salvar a visão do clone." }),
				);
				return;
			}
			void saveCharacterVision({ characterId: character.id, values }).then(
				(result) => {
					if (!result.ok) toast.error({ title: result.message });
				},
			);
		},
	};
}
