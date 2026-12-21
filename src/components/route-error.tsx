import {
	CatchBoundary,
	type ErrorComponentProps,
	isNotFound,
	useRouter,
	useRouterState,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ErrorPanel } from "@/components/global-error";
import { reportError } from "@/lib/error-reporting";

/**
 * Erro de uma tela mostrado só no miolo da página: a sidebar e o cabeçalho
 * continuam no lugar, e dá para navegar para outra área sem recarregar.
 */
export function RouteError({ error, reset }: ErrorComponentProps) {
	const router = useRouter();

	// "Não encontrado" tem tela própria na raiz: deixa subir.
	if (isNotFound(error)) throw error;

	return (
		<div className="flex min-h-full items-center justify-center px-4 py-10 sm:px-6">
			<ErrorPanel
				error={error}
				homeLink="dashboard"
				className="shadow-lg"
				onRetry={() => {
					// Refaz os loaders da rota (um loader que falhou guarda o erro).
					void router.invalidate();
					reset();
				}}
			/>
		</div>
	);
}

/**
 * Limite de erro do miolo do layout. Volta ao normal sozinho quando a pessoa
 * navega para outra tela.
 */
export function RouteErrorBoundary({ children }: { children: ReactNode }) {
	const loadedAt = useRouterState({ select: (s) => s.loadedAt });

	return (
		<CatchBoundary
			getResetKey={() => loadedAt}
			errorComponent={RouteError}
			onCatch={(error, errorInfo) => {
				reportError({
					error,
					source: "screen",
					pathname: window.location.pathname,
					componentStack: errorInfo.componentStack,
				});
			}}
		>
			{children}
		</CatchBoundary>
	);
}
