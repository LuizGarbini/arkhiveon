import { Dices } from "lucide-react";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Cabeçalho da lista, igual na espera e na janela pronta. */
export function AdventureListHeader() {
	return (
		<header className="space-y-1 pr-12">
			<DialogTitle className="font-display text-2xl">Aventuras</DialogTitle>
			<DialogDescription>
				Escolha uma história pronta. Você pode jogar aqui antes de levar para a
				mesa.
			</DialogDescription>
		</header>
	);
}

/** Ocupa uma linha do texto que vai entrar no lugar. */
function Line({ className }: { className: string }) {
	return (
		<span className="flex h-[1lh] items-center">
			<Skeleton className={cn("h-[0.7em]", className)} />
		</span>
	);
}

/** Mesa ainda carregando: barra, mapa e coluna lateral nos lugares finais. */
export function AdventureTableLoading() {
	return (
		<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_15rem]">
			<div className="relative">
				<div aria-hidden="true" className="dashboard-skeleton space-y-4">
					<div className="flex gap-2">
						<Skeleton className="h-11 w-24" />
						<Skeleton className="h-11 w-24" />
						<Skeleton className="ml-auto hidden h-11 w-72 sm:block" />
					</div>
					<Skeleton className="h-[80dvh] rounded-xl" />
				</div>
				<output className="absolute inset-x-0 top-[30dvh] flex flex-col items-center gap-3 text-sm text-muted-foreground">
					<Dices aria-hidden="true" className="size-8 text-primary" />
					Preparando a mesa…
				</output>
			</div>
			<div
				aria-hidden="true"
				className="dashboard-skeleton hidden space-y-3 lg:block"
			>
				<Skeleton className="h-4 w-24" />
				<Skeleton className="h-14 rounded-xl" />
				<Skeleton className="h-14 rounded-xl" />
				<Skeleton className="h-14 rounded-xl" />
				<Skeleton className="mt-8 h-4 w-20" />
				<Skeleton className="h-11 w-28" />
				<Skeleton className="h-11 w-36" />
			</div>
		</div>
	);
}

/**
 * Espera da janela de aventuras. Tem o tamanho da janela pronta, para ela não
 * saltar ao abrir. `playing` é o título, quando já abre na partida.
 */
export function AdventureLoading({ playing }: { playing?: string }) {
	if (playing)
		return (
			<>
				<header className="space-y-2 pr-12">
					<div aria-hidden="true" className="flex h-11 items-center">
						<Skeleton className="h-3 w-32" />
					</div>
					<DialogTitle className="font-display text-2xl">{playing}</DialogTitle>
				</header>
				<AdventureTableLoading />
			</>
		);
	return (
		<>
			<AdventureListHeader />
			<output className="sr-only">Carregando aventuras…</output>
			<div
				aria-hidden="true"
				className="dashboard-skeleton grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
			>
				{["farol", "forja", "sino"].map((id) => (
					<div
						key={id}
						className="overflow-hidden rounded-xl border border-border/70 bg-card"
					>
						<Skeleton className="aspect-video w-full rounded-none" />
						<div className="flex flex-col gap-2 p-4">
							<div className="font-display text-lg leading-tight">
								<Line className="w-3/5" />
							</div>
							<div className="text-sm">
								<Line className="w-full" />
								<Line className="w-11/12" />
								<Line className="w-2/3" />
							</div>
							<div className="text-xs">
								<Line className="w-1/2" />
							</div>
						</div>
					</div>
				))}
			</div>
			<div
				aria-hidden="true"
				className="flex flex-wrap gap-2 border-t border-border/70 pt-4"
			>
				<Skeleton className="h-11 w-52 motion-reduce:animate-none" />
				<Skeleton className="h-11 w-72 motion-reduce:animate-none" />
			</div>
		</>
	);
}
