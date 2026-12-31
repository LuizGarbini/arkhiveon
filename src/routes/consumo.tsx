import { createFileRoute } from "@tanstack/react-router";
import { ConsumoPage } from "@/components/storage/consumo-page";

// A página mora fora deste arquivo: uma rota que exporta mais que `Route`
// não é dividida e entra inteira no carregamento inicial do app.
export const Route = createFileRoute("/consumo")({
	component: ConsumoPage,
});
