import { canControlVTTToken, type VTTCharacterOwner } from "./permissions";
import {
	resolveSenderTemplateRole,
	type TemplateSenderSource,
} from "./template-permissions";
import type { VTTToken } from "./types";

/**
 * Quem recebe confere se o remetente do canal conduz a peça. Sem isto, um
 * cliente alterado tira o inimigo do lugar na tela da mestra.
 *
 * Ficha que esta pessoa não pode ler não tem dono conhecido aqui. Nesse caso o
 * arrasto passa: ele volta sozinho à posição salva se ninguém gravar.
 */
export function senderMayDrag(
	senderUserId: string,
	tokenId: string,
	table: {
		tokens: readonly VTTToken[];
		owners: readonly VTTCharacterOwner[];
		roles: TemplateSenderSource;
	},
): boolean {
	const token = table.tokens.find((item) => item.id === tokenId);
	if (!token) return false;
	const role = resolveSenderTemplateRole(senderUserId, table.roles);
	if (
		canControlVTTToken(
			token,
			senderUserId,
			role.isGM || role.isCoGM,
			table.owners,
		)
	)
		return true;
	return (
		!token.isLocked &&
		!token.hasIndependentSheet &&
		Boolean(token.characterId) &&
		!table.owners.some((owner) => owner.id === token.characterId)
	);
}
