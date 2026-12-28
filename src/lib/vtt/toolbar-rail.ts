import { useSyncExternalStore } from "react";

// A barra de ferramentas da mesa no computador: larga (ícone e nome) ou
// recolhida (só ícone). A escolha fica no navegador da pessoa.
const KEY = "arkhiveon:vtt-rail";
const listeners = new Set<() => void>();

function read(): boolean {
	try {
		return localStorage.getItem(KEY) !== "narrow";
	} catch {
		return true;
	}
}

let wide = read();

export function setRailWide(next: boolean) {
	wide = next;
	try {
		localStorage.setItem(KEY, next ? "wide" : "narrow");
	} catch {
		// Sem armazenamento, a escolha vale só até recarregar.
	}
	for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

/** `true` quando a barra mostra o nome de cada controle. */
export function useRailWide(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => wide,
		() => true,
	);
}
