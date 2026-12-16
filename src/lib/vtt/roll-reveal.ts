import { useSyncExternalStore } from "react";
import { useRollStore } from "./roll-store";

/**
 * O resultado sobre a peça espera os dados pararem. A linha da salvaguarda e a
 * rolagem chegam por canais diferentes, em qualquer ordem.
 */
const GRACE_MS = 1200;
/**
 * Numa conexão lenta o veredito chega bem antes do dado. Com a bandeja na tela,
 * ele espera a rolagem até aqui.
 */
const ARRIVAL_MS = 8000;
/** Se a bandeja travar, ou a fila for longa, o número aparece mesmo assim. */
const LIMIT_MS = 20_000;

const rolling = new Set<string>();
const settled = new Set<string>();
const waiting = new Map<
	string,
	{ reveals: (() => void)[]; finish: () => void }
>();
/** Rolagens cujo número ainda não pode aparecer na conversa. */
const veiled = new Map<string, ReturnType<typeof setTimeout>>();
const watchers = new Set<() => void>();

function notify() {
	for (const watcher of watchers) watcher();
}

function unveil(rollId: string) {
	const timer = veiled.get(rollId);
	if (timer === undefined) return;
	clearTimeout(timer);
	veiled.delete(rollId);
	notify();
}

function watchVeil(watcher: () => void) {
	watchers.add(watcher);
	return () => {
		watchers.delete(watcher);
	};
}

/**
 * Os dados ainda não pararam. Vale também no intervalo entre a resposta do
 * servidor e a chegada da rolagem, quando alguém já espera por ela.
 */
const inAir = (rollId: string) => veiled.has(rollId) || waiting.has(rollId);

/** Verdadeiro enquanto os dados desta rolagem ainda estão no ar. */
export function useRollInAir(rollId: string | null | undefined): boolean {
	return useSyncExternalStore(
		watchVeil,
		() => Boolean(rollId && inAir(rollId)),
		() => false,
	);
}

/** O mesmo para um grupo: um teste de área só termina com todos os dados. */
export function useAnyRollInAir(
	rollIds: readonly (string | null | undefined)[],
): boolean {
	return useSyncExternalStore(
		watchVeil,
		() => rollIds.some((rollId) => rollId && inAir(rollId)),
		() => false,
	);
}

let trays = 0;
/** A bandeja está na tela: as rolagens que ainda vão chegar serão animadas. */
export function openDiceTray() {
	trays++;
	return () => {
		trays--;
	};
}

/** O dado ainda não chegou, mas a bandeja o espera. */
function onTheWay(rollId: string) {
	const { status, entries, results } = useRollStore.getState();
	return (
		trays > 0 &&
		status === "ready" &&
		!(
			results[rollId]?.details.rolls.length &&
			entries.some(({ id }) => id === rollId)
		)
	);
}

/** A bandeja vai animar esta rolagem. */
export function expectRoll(rollId: string) {
	if (settled.has(rollId)) return;
	rolling.add(rollId);
	if (veiled.has(rollId)) return;
	veiled.set(
		rollId,
		setTimeout(() => unveil(rollId), LIMIT_MS),
	);
	notify();
}

/** Os dados pararam, ou a animação não vai mais acontecer. */
export function settleRoll(rollId: string) {
	rolling.delete(rollId);
	settled.add(rollId);
	if (settled.size > 200) {
		const [oldest] = settled;
		settled.delete(oldest);
	}
	waiting.get(rollId)?.finish();
	unveil(rollId);
}

export function settleAllRolls() {
	for (const rollId of [...rolling]) settleRoll(rollId);
}

/** Chama quando os dados pararem. Cada tela que espera recebe a sua vez. */
export function afterRoll(
	rollId: string | null | undefined,
	reveal: () => void,
) {
	if (!rollId || settled.has(rollId)) {
		reveal();
		return;
	}
	const waiter = waiting.get(rollId);
	if (waiter) {
		waiter.reveals.push(reveal);
		return;
	}
	const id = rollId;
	const since = Date.now();
	let timer = setTimeout(check, GRACE_MS);
	function check() {
		if (rolling.has(id)) timer = setTimeout(finish, LIMIT_MS);
		else if (onTheWay(id) && Date.now() - since < ARRIVAL_MS)
			timer = setTimeout(check, 200);
		else finish();
	}
	const reveals = [reveal];
	function finish() {
		clearTimeout(timer);
		waiting.delete(id);
		for (const show of reveals) show();
		notify();
	}
	waiting.set(rollId, { reveals, finish });
	notify();
}

/** O veredito desta rolagem já chegou: nenhuma tela o mostra antes do dado. */
export const holdRoll = (rollId: string) => afterRoll(rollId, () => {});

/** Resolve quando os dados pararem: quem rolou segue "Rolando…" até lá. */
export const rollStopped = (rollId: string | null | undefined) =>
	new Promise<void>((resolve) => afterRoll(rollId, resolve));
