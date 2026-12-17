/**
 * Memória desta aba: devolve a tela depois de recarregar e some com a aba.
 * Sem armazenamento, tudo segue valendo até recarregar.
 */
export function readTab(key: string): unknown {
	try {
		return JSON.parse(sessionStorage.getItem(key) ?? "null");
	} catch {
		return null;
	}
}

export function writeTab(key: string, value: unknown) {
	try {
		sessionStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Sem espaço, vale até recarregar.
	}
}
