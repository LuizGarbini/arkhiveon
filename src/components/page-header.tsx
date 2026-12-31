import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface PageHeaderProps {
	title: string;
	description: string;
	Icon: LucideIcon;
	iconColor?: string;
	action?: ReactNode;
	/** Número ou texto curto (ex.: "2 de 6" com busca). */
	count?: number | string;
	eyebrow?: string;
}

export function PageHeader({
	title,
	description,
	Icon,
	iconColor = "text-muted-foreground",
	action,
	count,
	eyebrow,
}: PageHeaderProps) {
	// Cabeçalho plano (mesma linguagem da dashboard): sem cartão em gradiente,
	// sem brilhos. A cor fica para a ação principal.
	return (
		<header className="px-6 pt-6 pb-2 sm:px-8 sm:pt-8">
			<div className="collection-header mx-auto flex max-w-7xl flex-col gap-5 border-b border-border/70 pb-6 sm:flex-row sm:items-end sm:justify-between">
				<div className="min-w-0 max-w-3xl">
					<div className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
						<Icon className={`h-4 w-4 ${iconColor}`} />
						<span>{eyebrow ?? "Coleção"}</span>
					</div>
					<div className="mt-3 flex items-center gap-3">
						<h1 className="font-display min-w-0 [overflow-wrap:anywhere] text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
							{title}
						</h1>
						{(typeof count === "number" || typeof count === "string") && (
							<span className="rounded-md bg-foreground/5 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
								{count}
							</span>
						)}
					</div>
					<p className="mt-1.5 max-w-2xl text-[14px] leading-6 text-muted-foreground">
						{description}
					</p>
				</div>

				{/* Um padrão só para a ação da página: 40px (44px no toque), canto xl, respiro 16px. */}
				{action && (
					<div className="shrink-0 [&_button]:h-10 max-sm:[&_button]:h-[44px] [&_button]:gap-2 [&_button]:rounded-xl [&_button]:px-4 [&_button]:text-[13px] [&_button]:font-semibold">
						{action}
					</div>
				)}
			</div>
		</header>
	);
}
