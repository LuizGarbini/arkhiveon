import { History } from "lucide-react";
import { useMemo, useState } from "react";
import {
	DashboardSectionErrorLine,
	DashboardSectionUnavailable,
} from "@/components/dashboard/dashboard-load-error";
import { DashboardSkeletonGroup } from "@/components/dashboard/dashboard-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { type ActivityAction, ENTITY_LABELS, useRPGStore } from "@/lib/store";
import { formatRelativeTime } from "@/lib/utils";

const ACTION_LABELS: Record<ActivityAction, string> = {
	create: "criou",
	update: "editou",
	delete: "removeu",
};
interface ActivityFeedProps {
	limit?: number;
	isLoading?: boolean;
	/** Falha global: estado neutro (sem "Nenhum registro ainda"). */
	isUnavailable?: boolean;
	/** Falha só da timeline: linha discreta com nova tentativa. */
	loadError?: string | null;
	onRetry?: () => void;
}

export function ActivityFeed({
	limit = 6,
	isLoading,
	isUnavailable,
	loadError,
	onRetry,
}: ActivityFeedProps) {
	const activity = useRPGStore((s) => s.activityLog);
	const [visibleCount, setVisibleCount] = useState(limit);
	const items = useMemo(
		() => activity.slice(0, visibleCount),
		[activity, visibleCount],
	);

	const skeletonKeys = useMemo(
		() =>
			Array.from(
				{ length: limit },
				(_, index) => `activity-skeleton-${limit}-${index}`,
			),
		[limit],
	);

	if (isUnavailable) {
		return (
			<DashboardSectionUnavailable
				title="Atividade recente"
				icon={<History className="h-4 w-4" />}
			/>
		);
	}

	return (
		<aside
			data-dash-section="activity"
			className="rounded-2xl border border-border/70 bg-card p-5"
		>
			<div>
				<h2 className="dashboard-heading mb-2 font-semibold">
					Atividade recente
				</h2>
				{isLoading ? (
					<DashboardSkeletonGroup className="relative border-l border-border/40 ml-3 space-y-6 py-1">
						{skeletonKeys.map((key) => (
							<div
								key={key}
								className="relative flex min-h-[43px] items-center justify-between gap-4 pl-6"
							>
								<div className="absolute -left-[10px] flex h-5 w-5 items-center justify-center rounded-full bg-background border border-border">
									<div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" />
								</div>
								<div className="flex-1 space-y-1.5">
									<Skeleton className="h-3 w-24" />
									<Skeleton className="h-4 w-1/2" />
								</div>
								<Skeleton className="h-4 w-12 rounded" />
							</div>
						))}
					</DashboardSkeletonGroup>
				) : loadError && onRetry ? (
					<DashboardSectionErrorLine
						message="Não foi possível carregar a atividade recente."
						onRetry={onRetry}
					/>
				) : items.length === 0 ? (
					<div className="rounded-xl border border-dashed border-border px-4 py-8 text-center bg-background/20">
						<div className="h-10 w-10 bg-primary/5 rounded-full flex items-center justify-center mx-auto mb-3 text-muted-foreground/45">
							<History className="h-5 w-5 text-primary/60" />
						</div>
						<p className="text-[13px] font-bold text-foreground">
							Nenhum registro ainda
						</p>
						<p className="mt-1 text-[12px] text-muted-foreground">
							Crie ou edite algo para ver o histórico aqui.
						</p>
					</div>
				) : (
					<div className="divide-y divide-border">
						{items.map((entry) => (
							<div
								key={entry.id}
								className="flex items-center justify-between gap-3 py-3 text-sm text-muted-foreground"
							>
								<p className="min-w-0 [overflow-wrap:anywhere]">
									{entry.actorName && (
										<strong className="font-medium text-foreground">
											{entry.actorName}{" "}
										</strong>
									)}
									{ACTION_LABELS[entry.action]}{" "}
									{ENTITY_LABELS[entry.entityKind].singular.toLowerCase()}
									{" · "}
									<span className="text-foreground">
										{entry.entityName || "Sem nome"}
									</span>
								</p>
								<time
									dateTime={new Date(entry.timestamp).toISOString()}
									className="shrink-0 text-xs tabular-nums"
								>
									{formatRelativeTime(entry.timestamp)}
								</time>
							</div>
						))}
					</div>
				)}
			</div>

			{!isLoading && activity.length > visibleCount && (
				<div className="mt-6 pt-4 border-t border-border/60 flex justify-center">
					<button
						type="button"
						onClick={() => setVisibleCount((prev) => prev + 6)}
						className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border/70 bg-background/55 px-4 py-2 text-[12px] font-semibold text-muted-foreground transition-[border-color,background-color,color,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-primary/35 hover:bg-primary/5 hover:text-foreground active:scale-[0.98] cursor-pointer"
					>
						Carregar mais
					</button>
				</div>
			)}
		</aside>
	);
}
