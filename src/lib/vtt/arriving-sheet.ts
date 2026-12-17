const PARAM = "ficha";

/** Ficha recém-criada que "Levar para a mesa" manda pelo endereço. */
export function arrivingSheet(): string | null {
	return typeof window === "undefined"
		? null
		: new URLSearchParams(window.location.search).get(PARAM);
}

/** Vale uma vez: recarregar a mesa não abre a Biblioteca de novo. */
export function takeArrivingSheet(): string | null {
	const sheet = arrivingSheet();
	if (!sheet) return null;
	const url = new URL(window.location.href);
	url.searchParams.delete(PARAM);
	window.history.replaceState(window.history.state, "", url);
	return sheet;
}
