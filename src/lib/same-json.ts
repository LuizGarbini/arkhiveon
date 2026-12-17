/** Mesmo conteúdo JSON. O Postgres devolve jsonb com as chaves em outra ordem. */
export function sameJson(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
	if (Array.isArray(a) || Array.isArray(b))
		return (
			Array.isArray(a) &&
			Array.isArray(b) &&
			a.length === b.length &&
			a.every((item, index) => sameJson(item, b[index]))
		);
	const left = a as Record<string, unknown>;
	const right = b as Record<string, unknown>;
	// Chave com `undefined` some ao gravar: conta como ausente.
	return [...new Set([...Object.keys(left), ...Object.keys(right)])].every(
		(key) => sameJson(left[key], right[key]),
	);
}
