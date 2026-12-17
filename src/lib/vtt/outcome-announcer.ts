import { create } from "zustand";

/**
 * Fala com o leitor de tela só o que apareceu sobre as peças. Quem desenha
 * chama daqui depois de conferir névoa e camada, então nada oculto é dito.
 */
const GATHER_MS = 450;
const CLEAR_MS = 6000;

export const useOutcomeAnnouncer = create<{ text: string }>(() => ({
	text: "",
}));

const pending = new Map<string, string[]>();
const pendingNames = new Map<string, string>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Alvos com o mesmo resultado viram uma frase: "Falhou: Ana, Bruno". */
export function outcomeSentence(items: ReadonlyMap<string, readonly string[]>) {
	const groups = new Map<string, string[]>();
	for (const [name, parts] of items) {
		const key = parts.join(", ");
		const names = groups.get(key);
		if (names) names.push(name);
		else groups.set(key, [name]);
	}
	return [...groups]
		.map(([result, names]) => `${result}: ${names.join(", ")}.`)
		.join(" ");
}

export function announceOutcome(
	token: { id: string; name: string },
	parts: readonly string[],
) {
	if (!parts.length) return;
	pendingNames.set(token.id, token.name);
	const known = pending.get(token.id) ?? [];
	pending.set(token.id, [
		...known,
		...parts.filter((part) => !known.includes(part)),
	]);
	clearTimeout(timer);
	timer = setTimeout(flush, GATHER_MS);
}

function flush() {
	const items = new Map<string, string[]>();
	for (const [id, parts] of pending) {
		// Peças homônimas não podem apagar uma à outra.
		let name = pendingNames.get(id) ?? "Peça";
		while (items.has(name)) name += "​";
		items.set(name, parts);
	}
	pending.clear();
	pendingNames.clear();
	useOutcomeAnnouncer.setState({ text: outcomeSentence(items) });
	timer = setTimeout(
		() => useOutcomeAnnouncer.setState({ text: "" }),
		CLEAR_MS,
	);
}
