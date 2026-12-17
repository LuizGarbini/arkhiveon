import { useRPGStore } from "@/lib/store";
import {
	getTokenVitals,
	selectLinkedSheetHpStamp,
} from "@/lib/vtt/character-hp";
import { changeTokenHp } from "@/lib/vtt/hp-change";
import type { VTTToken } from "@/lib/vtt/types";
import { saveVTTTokenTempHp } from "./save-vtt-token-temp-hp";

/**
 * Aplica dano (negativo) ou cura a cada alvo. O banco faz a conta, e `events`
 * guarda o id de cada ajuste: se a rede cair, tentar de novo não fere duas
 * vezes. No banco que ainda não faz a conta, `left` guarda o que falta a cada
 * peça, para não devolver ao PV o que a vida temporária absorveu.
 */
export async function applySpellAmount({
	delta,
	targets,
	left,
	events,
	write,
}: {
	delta: number;
	targets: readonly VTTToken[];
	left: Map<string, number>;
	events: Map<string, string>;
	write: (id: string, patch: Partial<VTTToken>) => Promise<boolean>;
}): Promise<string | null> {
	for (const token of targets) {
		const pending = left.get(token.id) ?? delta;
		if (pending === 0) continue;
		const eventId = events.get(token.id) ?? crypto.randomUUID();
		events.set(token.id, eventId);
		const linked = token.hasIndependentSheet
			? undefined
			: (token.characterId ?? undefined);
		const stamp = linked
			? selectLinkedSheetHpStamp(
					useRPGStore.getState().characters ?? [],
					linked,
				)
			: "";
		if (!getTokenVitals(token, stamp)) continue;
		try {
			await changeTokenHp({
				token,
				delta: pending,
				eventId,
				canWriteTemp: true,
				write: async (next, before) => {
					if (next.temp !== undefined) {
						if (
							(await saveVTTTokenTempHp(token.id, linked, next.temp, write)) ===
							false
						)
							return false;
						left.set(token.id, pending + (before.temp - next.temp));
					}
					return next.current === undefined
						? true
						: write(token.id, { hpCurrent: next.current });
				},
			});
		} catch {
			return `Não foi possível salvar os PV de ${token.name}.`;
		}
		left.set(token.id, 0);
	}
	return null;
}
