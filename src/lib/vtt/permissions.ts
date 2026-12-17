import type { VTTToken } from "./types";

/** Ownership metadata from character rows, never inferred from sheet labels. */
export interface VTTCharacterOwner {
	id: string;
	userId?: string | null;
	createdBy?: string | null;
}

/**
 * Titular e editor com delegação ativa nesta mesa conduzem o VTT.
 * Co-mestre (editor) vê a mesa como jogador, mas move os tokens, abre fichas
 * e mexe nos PV, como a RLS de `vtt_tokens` e `set_character_hp` já deixam.
 */
export function tableRole(
	campaign: { ownerId?: string | null; myRole?: string | null } | undefined,
	userId: string | null | undefined,
	secondGMId?: string | null,
): { isGM: boolean; isCoGM: boolean } {
	if (!campaign || !userId) return { isGM: false, isCoGM: false };
	const isGM =
		campaign.ownerId === userId ||
		campaign.myRole === "owner" ||
		(campaign.myRole === "editor" && secondGMId === userId);
	return { isGM, isCoGM: !isGM && campaign.myRole === "editor" };
}

/**
 * Jogador (viewer) coloca token da biblioteca só na cena publicada, e só pela
 * RPC `vtt_place_token` (0081), que repete a regra de leitura de fichas e NPCs.
 */
export function canPlaceTokenAsPlayer(
	scene: { isActive?: boolean } | null | undefined,
	role: string | null | undefined,
): boolean {
	return role === "viewer" && scene?.isActive === true;
}

/** `canManage`: mestre ou co-mestre (ver `tableRole`). */
export function canControlVTTToken(
	token: Pick<
		VTTToken,
		"characterId" | "controlledBy" | "isLocked" | "hasIndependentSheet"
	>,
	userId: string | null | undefined,
	canManage: boolean,
	characterOwners: readonly VTTCharacterOwner[],
): boolean {
	if (!userId) return false;
	if (canManage) return true;
	if (token.isLocked) return false;
	if (token.controlledBy.includes(userId)) return true;
	if (token.hasIndependentSheet) return false;
	return characterOwners.some(
		(character) =>
			character.id === token.characterId &&
			(character.userId === userId || character.createdBy === userId),
	);
}

/**
 * Imagem que o visualizador em tela cheia pode mostrar para este token.
 * O mestre vê qualquer token; o jogador só vê tokens fora da camada `gm`
 * e não ocultos, para a tela cheia não vazar o que o canvas esconde.
 */
export function tokenImageForViewer(
	token: Pick<VTTToken, "avatarUrl" | "layer" | "isHidden">,
	isGM: boolean,
): string | undefined {
	if (!token.avatarUrl) return undefined;
	if (isGM) return token.avatarUrl;
	if (token.layer === "gm" || token.isHidden) return undefined;
	return token.avatarUrl;
}
