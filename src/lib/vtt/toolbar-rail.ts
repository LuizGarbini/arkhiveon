import { useSyncExternalStore } from "react";

// A barra de ferramentas da mesa no computador: larga (ícone e nome) ou
// recolhida (só ícone). A escolha fica no navegador da pessoa.
const KEY = "arkhiveon:vtt-rail";
// Abaixo disto (tablet), a barra larga tomaria o mapa: fica só com ícones.
const ROOM = "(min-width: 1024px)";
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

const watchRoom = (notify: () => void) => {
	const query = window.matchMedia?.(ROOM);
	query?.addEventListener?.("change", notify);
	return () => query?.removeEventListener?.("change", notify);
};

/** `true` quando a tela tem largura para a barra com nomes. */
export function useRailRoom(): boolean {
	return useSyncExternalStore(
		watchRoom,
		() => window.matchMedia?.(ROOM)?.matches ?? true,
		() => true,
	);
}

/** `true` quando a barra mostra o nome de cada controle. */
export function useRailWide(): boolean {
	const chosen = useSyncExternalStore(
		subscribe,
		() => wide,
		() => true,
	);
	return useRailRoom() && chosen;
}
