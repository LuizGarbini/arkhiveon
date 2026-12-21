import { isNotFound, isRedirect } from "@tanstack/react-router";

/**
 * Ponto único de registro de falhas de tela.
 *
 * Toda falha que chega a um limite de erro passa por aqui: a raiz (via
 * `defaultOnCatch` do router, em `main.tsx`) e o miolo do layout
 * (`RouteErrorBoundary`). Hoje só vai para o console. Para mandar a um serviço
 * (Sentry, Highlight, um endpoint próprio no Supabase...), troque o corpo de
 * `sendToService` e mantenha o resto: quem chama não muda.
 */

/** Onde a falha foi pega. */
export type ErrorSource = "root" | "screen";

export interface ErrorReport {
	error: unknown;
	source: ErrorSource;
	/** Rota aberta quando a tela quebrou. */
	pathname?: string;
	/** Pilha de componentes do React, quando houver. */
	componentStack?: string | null;
}

export function reportError(report: ErrorReport): void {
	// Página não encontrada e redirecionamento são fluxo normal do router.
	if (isNotFound(report.error) || isRedirect(report.error)) return;

	sendToService(report);
}

function sendToService({
	error,
	source,
	pathname,
	componentStack,
}: ErrorReport): void {
	console.error(`[arkhiveon] falha de tela (${source})`, error, {
		pathname,
		componentStack,
	});
}
