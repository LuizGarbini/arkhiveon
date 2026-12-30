/**
 * Cada save de ficha leva um carimbo (`updatedAt`) e volta pelo tempo real. Com
 * toques seguidos, o aviso do primeiro chega depois do segundo já estar na tela
 * e traria o valor antigo de volta. O carimbo diz de quem é o aviso.
 */
const issued = new Set<number>();
const latest = new Map<string, number>();

/** Carimbo novo, sempre maior que o anterior da mesma ficha. */
export function stampCharacterSave(id: string): number {
	const stamp = Math.max(Date.now(), (latest.get(id) ?? 0) + 1);
	latest.set(id, stamp);
	issued.add(stamp);
	return stamp;
}

/** Aviso de um save desta aba que outro save daqui já ultrapassou. */
export function isStaleCharacterEcho(id: string, stamp: unknown): boolean {
	return (
		typeof stamp === "number" &&
		issued.has(stamp) &&
		stamp < (latest.get(id) ?? 0)
	);
}
