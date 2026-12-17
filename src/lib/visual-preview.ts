const key = "arkhiveon:visual-preview";

/** O painel usa o visual suave por padrão. A escolha explícita vale para a aba. */
export function applyVisualPreview(
	pathname = window.location.pathname,
	search = window.location.search,
) {
	const requested = new URLSearchParams(search).get("visual");
	const dashboard = pathname === "/dashboard" || pathname === "/dashboard/";
	let choice =
		requested === "atual" || requested === "suave" ? requested : null;
	try {
		if (choice) window.sessionStorage.setItem(key, choice);
		else choice = window.sessionStorage.getItem(key);
	} catch {
		// O parâmetro e o padrão da rota também funcionam sem armazenamento.
	}
	const enabled = choice === "suave" || (dashboard && choice !== "atual");
	if (enabled) document.documentElement.dataset.visual = "suave";
	else delete document.documentElement.dataset.visual;
}
