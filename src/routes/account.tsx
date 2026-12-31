import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "@/components/account/account-page";

// A página mora fora deste arquivo: uma rota que exporta mais que `Route`
// não é dividida e entra inteira no carregamento inicial do app.
export const Route = createFileRoute("/account")({
	component: AccountPage,
});
