import { Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldOff } from "lucide-react";

interface AdminAccessDeniedProps {
	title?: string;
	description?: string;
	onRetry?: () => void;
}

/** Acesso negado / erro de verificação. Não monta nenhum dado administrativo. */
export function AdminAccessDenied({
	title = "Acesso restrito",
	description = "Esta área é só para administradores da plataforma.",
	onRetry,
}: AdminAccessDeniedProps) {
	return (
		<div
			className="flex min-h-dvh items-center justify-center bg-background px-4 py-10 text-foreground"
			data-admin-denied=""
		>
			<div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center">
				<div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-border bg-muted">
					<ShieldOff
						className="size-6 text-muted-foreground"
						strokeWidth={1.5}
					/>
				</div>
				<h1 className="mt-4 text-lg font-semibold text-foreground">{title}</h1>
				<p className="mt-2 text-sm leading-relaxed text-muted-foreground">
					{description}
				</p>
				<div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
					{onRetry ? (
						<button
							type="button"
							onClick={onRetry}
							className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
						>
							Tentar de novo
						</button>
					) : null}
					<Link
						to="/dashboard"
						data-admin-denied-back=""
						className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-primary/30 bg-primary-muted px-4 text-sm font-medium text-foreground focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
					>
						<ArrowLeft className="size-4" strokeWidth={1.5} />
						Voltar ao app
					</Link>
				</div>
			</div>
		</div>
	);
}
