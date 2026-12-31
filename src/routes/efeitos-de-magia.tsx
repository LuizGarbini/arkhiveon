import { createFileRoute, notFound } from "@tanstack/react-router";
import { NotFound } from "@/components/not-found";
import { SpellFxGallery } from "@/components/spell-fx/spell-fx-gallery";
import { isDesignSystemEnabled } from "@/lib/feature-flags";

/** Ferramenta interna, com a mesma trava do Design System. */
export const Route = createFileRoute("/efeitos-de-magia")({
	validateSearch: (search: Record<string, unknown>) => ({
		efeito: typeof search.efeito === "string" ? search.efeito : undefined,
		// Milissegundos. Abre parado nesse instante, para comparar capturas.
		instante: typeof search.instante === "number" ? search.instante : undefined,
	}),
	// No loader (e não em beforeLoad): assim o 404 aparece dentro do layout.
	// Em beforeLoad a tela ficava toda em branco.
	loader: () => {
		if (!isDesignSystemEnabled()) throw notFound();
	},
	notFoundComponent: NotFound,
	component: SpellFxPage,
});

function SpellFxPage() {
	const { efeito, instante } = Route.useSearch();
	return <SpellFxGallery initial={efeito} initialTime={instante} />;
}
