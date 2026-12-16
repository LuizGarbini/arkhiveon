/**
 * O resultado sobre a peça espera os dados pararem. A linha da salvaguarda e a
 * rolagem chegam por canais diferentes, em qualquer ordem.
 */
const GRACE_MS = 1200;
const LIMIT_MS = 9000;

const rolling = new Set<string>();
const settled = new Set<string>();
const waiting = new Map<string, () => void>();

/** A bandeja vai animar esta rolagem. */
export function expectRoll(rollId: string) {
	if (!settled.has(rollId)) rolling.add(rollId);
}

/** Os dados pararam, ou a animação não vai mais acontecer. */
export function settleRoll(rollId: string) {
	rolling.delete(rollId);
	settled.add(rollId);
	if (settled.size > 200) {
		const [oldest] = settled;
		settled.delete(oldest);
	}
	waiting.get(rollId)?.();
}

export function settleAllRolls() {
	for (const rollId of [...rolling]) settleRoll(rollId);
}

export function afterRoll(rollId: string | null, reveal: () => void) {
	if (!rollId || settled.has(rollId)) {
		reveal();
		return;
	}
	if (waiting.has(rollId)) return;
	let timer = setTimeout(() => {
		if (!rolling.has(rollId)) finish();
		else timer = setTimeout(finish, LIMIT_MS);
	}, GRACE_MS);
	function finish() {
		clearTimeout(timer);
		waiting.delete(rollId as string);
		reveal();
	}
	waiting.set(rollId, finish);
}
