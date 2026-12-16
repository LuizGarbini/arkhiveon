import { cn } from "@/lib/utils";

export function PortableProgress({
	label,
	done,
	total,
}: {
	label: string;
	done: number;
	total: number;
}) {
	const percent = total ? Math.round((done / total) * 100) : 0;
	return (
		<div className="space-y-2">
			<div className="flex items-baseline justify-between gap-3 text-[13px]">
				<span className="text-foreground">{label}</span>
				{total > 1 ? (
					<span className="shrink-0 tabular-nums text-muted-foreground">
						{done.toLocaleString("pt-BR")} de {total.toLocaleString("pt-BR")}
					</span>
				) : null}
			</div>
			<div
				role="progressbar"
				aria-label={label}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={percent}
				className="h-2 overflow-hidden rounded-full bg-muted"
			>
				<div
					className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
					style={{ width: `${percent}%` }}
				/>
			</div>
		</div>
	);
}

/** O que ficou fora do arquivo, com o motivo. */
type OmittedEntry = {
	what: string;
	reason: string;
	count?: number;
	lost?: boolean;
};

export function OmittedList({ items }: { items: readonly OmittedEntry[] }) {
	const lost = items.filter((item) => item.lost);
	const usual = items.filter((item) => !item.lost);
	return (
		<>
			{lost.length ? (
				<div
					role="alert"
					className="rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-[13px] leading-relaxed text-foreground"
				>
					<p className="font-semibold">Este arquivo está incompleto.</p>
					<p className="text-muted-foreground">
						Não o use como única cópia da campanha. Ficaram de fora:
					</p>
					<OmittedItems items={lost} className="mt-2" />
				</div>
			) : null}
			<details className="group rounded-xl border border-border/70 bg-background/45">
				<summary className="flex min-h-[44px] cursor-pointer items-center px-3 text-[13px] font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
					O que ficou fora do arquivo ({usual.length})
				</summary>
				<OmittedItems items={usual} className="px-3 pb-3" />
			</details>
		</>
	);
}

function OmittedItems({
	items,
	className,
}: {
	items: OmittedEntry[];
	className: string;
}) {
	return (
		<ul className={cn("space-y-2.5 text-[13px] leading-relaxed", className)}>
			{items.map(({ what, reason, count }) => (
				<li key={`${what}:${reason}`}>
					<span className="font-medium text-foreground">
						{what}
						{count ? ` (${count})` : ""}
					</span>
					<span className="block text-muted-foreground">{reason}</span>
				</li>
			))}
		</ul>
	);
}
