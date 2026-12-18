import type { Character } from "@/lib/store/types";

export interface OrdemPool {
	current: number;
	/** 0 quando a ficha não tem máximo. */
	max: number;
}

export interface OrdemResources {
	sanity: OrdemPool;
	effort: OrdemPool;
}

function toPoints(value: unknown): number | null {
	if (value === null || value === undefined || value === "") return null;
	const points = Number(value);
	return Number.isFinite(points) ? Math.max(0, Math.trunc(points)) : null;
}

/**
 * Sanidade e PE da ficha. O PE existe em dois lugares: `systemFields` (o que o
 * formulário edita) e `effort` (importações antigas), que serve de reserva.
 */
export function ordemResources(character: Character): OrdemResources {
	const fields = character.systemFields ?? {};
	return {
		sanity: {
			current: toPoints(character.sanity) ?? 0,
			max: toPoints(character.sanityMax) ?? 0,
		},
		effort: {
			current: toPoints(fields.pe) ?? toPoints(character.effort) ?? 0,
			max: toPoints(fields.peMax) ?? toPoints(character.effortMax) ?? 0,
		},
	};
}

/** O que gravar ao mudar Sanidade ou PE (o PE vai para os dois lugares). */
export function ordemResourcePatch(
	character: Character,
	kind: keyof OrdemResources,
	value: number,
): Partial<Character> {
	const { max } = ordemResources(character)[kind];
	const floor = Math.max(0, Math.trunc(value));
	const next = max > 0 ? Math.min(max, floor) : floor;
	if (kind === "sanity") return { sanity: next };
	return {
		effort: next,
		systemFields: { ...character.systemFields, pe: String(next) },
	};
}
