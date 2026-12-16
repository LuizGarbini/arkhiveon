import { useRPGStore } from "@/lib/store";
import {
	getTokenVitals,
	selectLinkedSheetHpStamp,
} from "@/lib/vtt/character-hp";
import { planHpDelta } from "@/lib/vtt/hp-delta";
import type { VTTToken } from "@/lib/vtt/types";
import { saveVTTTokenTempHp } from "./save-vtt-token-temp-hp";

/**
 * Aplica dano (negativo) ou cura a cada alvo. `left` guarda o que falta a cada
 * peça: se a rede cair no meio, tentar de novo continua dali e não fere duas
 * vezes quem já recebeu, nem devolve ao PV o que a vida temporária absorveu.
 */
export async function applySpellAmount({
	delta,
	targets,
	left,
	write,
}: {
	delta: number;
	targets: readonly VTTToken[];
	left: Map<string, number>;
	write: (id: string, patch: Partial<VTTToken>) => Promise<boolean>;
}): Promise<string | null> {
	for (const token of targets) {
		const pending = left.get(token.id) ?? delta;
		if (pending === 0) continue;
		const linked = token.hasIndependentSheet
			? undefined
			: (token.characterId ?? undefined);
		const stamp = linked
			? selectLinkedSheetHpStamp(
					useRPGStore.getState().characters ?? [],
					linked,
				)
			: "";
		const vitals = getTokenVitals(token, stamp);
		if (!vitals) continue;
		const failure = `Não foi possível salvar os PV de ${token.name}.`;
		const next = planHpDelta(pending, {
			current: vitals.current,
			max: vitals.max,
			temp: vitals.temporary,
			canTemp: true,
		});
		if (next.temp !== undefined) {
			const saved = await saveVTTTokenTempHp(
				token.id,
				vitals.fromSheet ? linked : undefined,
				next.temp,
				write,
			);
			if (saved === false) return failure;
			left.set(token.id, pending + (vitals.temporary - next.temp));
		}
		if (
			next.current !== undefined &&
			!(await write(token.id, { hpCurrent: next.current }))
		)
			return failure;
		left.set(token.id, 0);
	}
	return null;
}
