import { Link } from "@tanstack/react-router";
import { AlertTriangle, Home, RefreshCcw } from "lucide-react";
import { useId } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Textos da tela de erro global. A mensagem crua do erro (TypeError, texto do
 * Supabase etc.) nunca vai para a tela: ela diz o que aconteceu e o que fazer.
 * Só um código curto fica numa linha discreta, para o suporte.
 */
const SCREEN_FAILED = {
	title: "Esta tela não abriu",
	message:
		"Não conseguimos abrir esta parte do Arkhiveon. Tente de novo ou volte para o início.",
} as const;

const NEW_VERSION = {
	title: "Saiu uma versão nova",
	message:
		"O Arkhiveon foi atualizado enquanto você usava. Recarregue a página para continuar.",
} as const;

const OFFLINE = {
	title: "Você está sem internet",
	message: "Confira a conexão e tente de novo.",
} as const;

const MAX_CODE_LENGTH = 60;

/** Falha ao baixar um pedaço do app (deploy novo com a aba antiga aberta). */
const CHUNK_LOAD_PATTERN =
	/dynamically imported module|importing a module script failed|chunkloaderror|loading chunk \S+ failed/i;

interface GlobalErrorProps {
	error: unknown;
	reset?: () => void;
}

export interface ErrorDetails {
	title: string;
	message: string;
	/** Código curto para o suporte (ex.: TypeError, PGRST301). */
	code?: string;
	/** Tentar de novo não resolve: só recarregar a página. */
	needsReload: boolean;
}

export function GlobalError({ error, reset }: GlobalErrorProps) {
	return (
		<div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
			<div className="pointer-events-none fixed inset-0 -z-20 arcane-grid opacity-[0.05]" />
			<div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_650px_420px_at_50%_20%,var(--primary-muted),transparent_70%)]" />
			<ErrorPanel error={error} onRetry={reset} />
		</div>
	);
}

interface ErrorPanelProps {
	error: unknown;
	/** Refaz a tela. Sem ele (ou quando só recarregar resolve), recarrega a página. */
	onRetry?: () => void;
	/** Dentro do layout, "voltar" leva ao painel; na tela cheia, ao início. */
	homeLink?: "start" | "dashboard";
	className?: string;
}

/**
 * Cartão com o texto do erro e as ações. A tela cheia (`GlobalError`) e o erro
 * dentro do layout (`RouteError`) usam o mesmo cartão, só muda o que fica em
 * volta.
 */
export function ErrorPanel({
	error,
	onRetry,
	homeLink = "start",
	className,
}: ErrorPanelProps) {
	const descriptionId = useId();
	const isOffline =
		typeof navigator !== "undefined" && navigator.onLine === false;
	const errorDetails = getErrorDetails(error, { isOffline });
	const canRetry = Boolean(onRetry) && !errorDetails.needsReload;

	return (
		<section
			role="alert"
			aria-describedby={descriptionId}
			className={cn(
				"panel corner-mark w-full max-w-xl overflow-hidden p-6 text-center shadow-2xl shadow-black/10 sm:p-10",
				className,
			)}
		>
			<div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-destructive/25 bg-destructive/10 text-destructive shadow-lg shadow-destructive/5">
				<AlertTriangle className="h-7 w-7" strokeWidth={1.7} />
			</div>

			<p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
				Encontro inesperado
			</p>
			<h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
				{errorDetails.title}
			</h1>
			<p
				id={descriptionId}
				className="mx-auto mt-3 max-w-lg text-[14px] leading-relaxed text-muted-foreground sm:text-[15px]"
			>
				{errorDetails.message}
			</p>

			<div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
				<Button
					type="button"
					className="min-h-[44px] w-full gap-2 px-5 font-bold sm:w-auto sm:min-w-44"
					onClick={() => {
						if (canRetry && onRetry) {
							onRetry();
							return;
						}

						window.location.reload();
					}}
				>
					<RefreshCcw className="h-4 w-4" />
					{errorDetails.needsReload ? "Recarregar página" : "Tentar de novo"}
				</Button>
				<Link
					to={homeLink === "dashboard" ? "/dashboard" : "/"}
					className={cn(
						buttonVariants({ variant: "outline" }),
						"min-h-[44px] w-full gap-2 px-5 font-bold sm:w-auto sm:min-w-32",
					)}
				>
					<Home className="h-4 w-4" />
					{homeLink === "dashboard" ? "Ir para o painel" : "Voltar ao início"}
				</Link>
			</div>

			{errorDetails.code ? (
				<p className="mt-6 font-mono text-[11px] text-muted-foreground/60">
					Código para o suporte: {errorDetails.code}
				</p>
			) : null}
		</section>
	);
}

export function getErrorDetails(
	error: unknown,
	{ isOffline = false }: { isOffline?: boolean } = {},
): ErrorDetails {
	const code = errorCode(error);

	if (CHUNK_LOAD_PATTERN.test(rawErrorText(error))) {
		return { ...NEW_VERSION, needsReload: true };
	}

	if (isOffline) {
		return { ...OFFLINE, code, needsReload: false };
	}

	return { ...SCREEN_FAILED, code, needsReload: false };
}

/** Texto técnico do erro: só para reconhecer casos, nunca para exibir. */
function rawErrorText(error: unknown): string {
	if (error instanceof AggregateError) {
		return [error.message, ...error.errors.map(rawErrorText)].join(" ");
	}
	if (error instanceof Error) return `${error.name} ${error.message}`;
	if (typeof error === "string") return error;
	if (isRecord(error) && typeof error.message === "string") {
		return error.message;
	}
	return "";
}

/** Nome ou código curto que ajuda o suporte; nunca a mensagem. */
function errorCode(error: unknown): string | undefined {
	let value: unknown;
	if (error instanceof Error) {
		value = error.name;
	} else if (isRecord(error)) {
		value = error.code ?? error.name;
	}
	if (typeof value !== "string") return undefined;

	const code = value.trim();
	if (!code || code === "Error") return undefined;
	return code.length > MAX_CODE_LENGTH
		? `${code.slice(0, MAX_CODE_LENGTH)}…`
		: code;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
