import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import dieUrl from "@/logo.svg";

/** Carta do convite: a mesma moldura para chamar, receber ou explicar a recusa. */
export function InviteLetter({
	title,
	children,
	actions,
	live,
}: {
	title: ReactNode;
	children?: ReactNode;
	actions?: ReactNode;
	live?: "status" | "alert";
}) {
	return (
		<main className="relative flex min-h-svh items-center justify-center overflow-hidden bg-background px-4 py-8 text-foreground">
			<div
				aria-hidden="true"
				className="arcane-grid pointer-events-none absolute inset-0 opacity-[0.05]"
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute left-1/2 top-0 size-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-3xl"
			/>
			<section className="relative w-full max-w-md rounded-2xl border border-border/70 bg-card/85 px-6 pb-6 pt-12 text-center shadow-2xl shadow-black/40 backdrop-blur-md sm:px-9 sm:pb-9">
				<span
					aria-hidden="true"
					className="absolute left-1/2 top-0 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl border border-primary/35 bg-card-elevated shadow-lg shadow-black/40"
				>
					<span
						className="size-9 bg-primary"
						style={{ mask: `url(${dieUrl}) center / contain no-repeat` }}
					/>
				</span>
				<div role={live}>
					<h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-balance [overflow-wrap:anywhere]">
						{title}
					</h1>
					{children && (
						<div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground text-pretty">
							{children}
						</div>
					)}
				</div>
				{actions && <div className="mt-7 grid gap-2.5">{actions}</div>}
			</section>
		</main>
	);
}

/** Lembrete do convite nas telas de entrar e criar conta. */
export function InviteReminder({ className }: { className?: string }) {
	return (
		<p
			className={cn(
				"mb-5 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-center text-sm leading-relaxed text-foreground",
				className,
			)}
		>
			<strong className="block font-semibold">
				Você foi chamado para uma mesa
			</strong>
			<span className="text-muted-foreground">
				Use o e-mail que o mestre convidou e entre direto.
			</span>
		</p>
	);
}
