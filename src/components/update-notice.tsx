import { useRouterState } from "@tanstack/react-router";
import { Download, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Aviso discreto fixo no rodapé, "Nova versão disponível", com ações
 * (Atualizar/Depois). Usado pelo APK (Android) e pela web. Na mesa (VTT) vai
 * para o canto (desktop) ou sobe acima das barras do rodapé (celular) para
 * não cobrir o zoom/tela cheia; no celular também começa depois da barra de
 * ferramentas lateral (left-20), para não cobrir "Configurações do Grid".
 * O convite de instalação (PWA) reaproveita a mesma caixa com outro título.
 */
export function UpdateNotice({
	label,
	title = "Nova versão disponível",
	icon: Icon = Download,
	description,
	descriptionTone = "muted",
	actions,
}: {
	label: string;
	title?: string;
	icon?: LucideIcon;
	description: ReactNode;
	descriptionTone?: "muted" | "error";
	actions: ReactNode;
}) {
	const onVtt = useRouterState({
		select: (state) => /\/vtt\/?$/.test(state.location.pathname),
	});
	return (
		<section
			aria-label={label}
			aria-live="polite"
			className={cn(
				"fixed z-50 flex max-w-md items-start gap-3 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-lg",
				onVtt
					? "bottom-36 left-20 right-3 sm:bottom-3 sm:left-auto sm:w-[22rem]"
					: "inset-x-3 bottom-3 mx-auto",
			)}
			style={{ marginBottom: "env(safe-area-inset-bottom)" }}
		>
			<Icon
				className="mt-0.5 size-4 shrink-0 text-muted-foreground"
				aria-hidden
			/>
			<div className="min-w-0 flex-1">
				<p className="text-sm font-medium">{title}</p>
				<p
					className={
						descriptionTone === "error"
							? "text-xs text-destructive"
							: "text-xs text-muted-foreground"
					}
				>
					{description}
				</p>
				<div className="mt-2 flex gap-2">{actions}</div>
			</div>
		</section>
	);
}
