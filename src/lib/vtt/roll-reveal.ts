import { useSyncExternalStore } from "react";

/**
 * O resultado sobre a peça espera os dados pararem. A linha da salvaguarda e a
 * rolagem chegam por canais diferentes, em qualquer ordem.
 */
const GRACE_MS = 1200;
const LIMIT_MS = 9000;

const rolling = new Set<string>();
const settled = new Set<string>();
const waiting = new Map<string, () => void>();
/** Rolagens cujo número ainda não pode aparecer na conversa. */
const veiled = new Map<string, ReturnType<typeof setTimeout>>();
const watchers = new Set<() => void>();
/** Se a bandeja travar, o número aparece mesmo assim. */
const VEIL_LIMIT_MS = 20_000;

function unveil(rollId: string) {
	const timer = veiled.get(rollId);
	if (timer === undefined) return;
	clearTimeout(timer);
	veiled.delete(rollId);
	for (const watcher of watchers) watcher();
}

function watchVeil(watcher: () => void) {
	watchers.add(watcher);
	return () => {
		watchers.delete(watcher);
	};
}

/** Verdadeiro enquanto os dados desta rolagem ainda estão no ar. */
export function useRollInAir(rollId: string): boolean {
	return useSyncExternalStore(
		watchVeil,
		() => veiled.has(rollId),
		() => false,
	);
}

/** A bandeja vai animar esta rolagem. */
export function expectRoll(rollId: string) {
	if (settled.has(rollId)) return;
	rolling.add(rollId);
	if (veiled.has(rollId)) return;
	veiled.set(
		rollId,
		setTimeout(() => unveil(rollId), VEIL_LIMIT_MS),
	);
	for (const watcher of watchers) watcher();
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
	unveil(rollId);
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
