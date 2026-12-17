import { useRPGStore } from "@/lib/store";
import type { VTTToken } from "@/lib/vtt/types";
import type { HpSaveOptions } from "./sheet/sheet-hp";

export async function saveVTTTokenTempHp(
	tokenId: string,
	characterId: string | undefined,
	next: number,
	writeToken: (
		id: string,
		patch: Partial<VTTToken>,
		options?: HpSaveOptions,
	) => Promise<unknown>,
	options?: HpSaveOptions,
) {
	const value = Math.max(0, next);
	if (characterId) {
		// Mantém a ordem usada pela ficha: a coluna JSON é salva antes do
		// token e, depois, pode rodar a RPC dos pontos de vida atuais.
		try {
			await useRPGStore
				.getState()
				.updateCharacter(
					characterId,
					{ tempHealth: value },
					{ quiet: options?.quiet },
				);
		} catch {
			return false;
		}
	}
	return writeToken(tokenId, { tempHp: value }, options);
}
