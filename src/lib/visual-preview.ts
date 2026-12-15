const key = "arkhiveon:visual-preview";

/** Experimento por aba. O parâmetro "atual" restaura o tema da plataforma. */
export function applyVisualPreview() {
	const requested = new URLSearchParams(window.location.search).get("visual");
	let enabled = requested === "suave";
	try {
		if (requested === "atual") window.sessionStorage.removeItem(key);
		else if (enabled) window.sessionStorage.setItem(key, "suave");
		else enabled = window.sessionStorage.getItem(key) === "suave";
	} catch {
		// Em navegação restrita o parâmetro ainda vale para a página atual.
	}
	if (enabled) document.documentElement.dataset.visual = "suave";
	else delete document.documentElement.dataset.visual;
}
