/**
 * Testes em que se rolam vários d20 e vale um só (Ordem Paranormal: o maior; com
 * atributo 0, o menor de 2). O servidor sorteia `3d20+5` e guarda cada dado, mas
 * o total dele é a soma. A regra vai no rótulo do cartão ("Agilidade · maior de
 * 3d20") e o total certo sai dos dados, igual para todos na mesa.
 */
export interface KeepPool {
	count: number;
	keep: "highest" | "lowest";
}

/** Rótulo máximo aceito pelo servidor. */
const LABEL_MAX = 80;
const KEEP_LABEL = / · (maior|menor) de (\d{1,2})d20$/;

/** Quantos d20 um atributo de Ordem rola e qual deles vale. */
export function ordemCheckPool(score: number): KeepPool {
	return score <= 0
		? { count: 2, keep: "lowest" }
		: { count: Math.trunc(score), keep: "highest" };
}

/** Rótulo com a regra. Com um dado só não há o que escolher. */
export function keepLabel(label: string, pool: KeepPool): string {
	if (pool.count < 2) return label;
	const word = pool.keep === "highest" ? "maior" : "menor";
	const suffix = ` · ${word} de ${pool.count}d20`;
	return label.slice(0, LABEL_MAX - suffix.length).trimEnd() + suffix;
}

export function parseKeepLabel(
	label: string | null | undefined,
): KeepPool | null {
	const match = KEEP_LABEL.exec(label ?? "");
	if (!match) return null;
	return {
		count: Number(match[2]),
		keep: match[1] === "maior" ? "highest" : "lowest",
	};
}

/** Posição do dado que vale; `null` se faltam dados (ainda carregando). */
export function keptIndex(
	rolls: readonly number[] | undefined,
	pool: KeepPool,
): number | null {
	if (!rolls || rolls.length === 0 || rolls.length !== pool.count) return null;
	const value =
		pool.keep === "highest" ? Math.max(...rolls) : Math.min(...rolls);
	return rolls.indexOf(value);
}
