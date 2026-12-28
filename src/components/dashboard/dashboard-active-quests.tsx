import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronRight, Plus } from "lucide-react";
import { useMemo } from "react";
import { RpgMap, RpgQuest } from "@/components/icons/rpg-icons";
import { Button } from "@/components/ui/button";
import type { Quest } from "@/lib/store/types";
import { DashboardSectionUnavailable } from "./dashboard-load-error";

function QuestsTitle() {
	return (
		<div className="flex items-center gap-2.5">
			<div className="dashboard-heading-icon flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-400">
				<RpgQuest className="h-4 w-4" />
			</div>
			<div>
				<h2 className="dashboard-heading text-sm font-bold uppercase tracking-wider text-foreground">
					Missões em Andamento
				</h2>
			</div>
		</div>
	);
}

interface DashboardActiveQuestsProps {
	quests: Quest[];
	isViewer: boolean;
	/** Falha global da carga: estado neutro, sem vazio, CTA ou contagem. */
	isUnavailable?: boolean;
}

export function DashboardActiveQuests({
	quests,
	isViewer,
	isUnavailable,
}: DashboardActiveQuestsProps) {
	const activeQuests = useMemo(
		() => quests.filter((q) => q.status === "active"),
		[quests],
	);

	const completedCount = useMemo(
		() => quests.filter((q) => q.status === "completed").length,
		[quests],
	);

	if (isUnavailable) {
		return (
			<DashboardSectionUnavailable
				title="Missões em Andamento"
				icon={<RpgQuest className="h-4 w-4" />}
			/>
		);
	}

	return (
		<div
			data-dash-section="active-quests"
			className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm transition-all hover:border-border"
		>
			{/* Section Header */}
			<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-1">
				<QuestsTitle />

				<div className="flex flex-wrap items-center gap-2">
					<span className="dashboard-count-label shrink-0 whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-amber-400">
						{activeQuests.length} Ativa{activeQuests.length === 1 ? "" : "s"}
					</span>
					<Link
						to="/quests"
						className="inline-flex min-h-[44px] shrink-0 select-none items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-muted-foreground transition-colors duration-150 ease-out sm:min-h-8 [@media(hover:hover)]:hover:text-primary"
					>
						Ver todas ({quests.length})
						<ArrowUpRight className="h-3 w-3" />
					</Link>
					{!isViewer && (
						<Button
							nativeButton={false}
							size="sm"
							variant="outline"
							className="min-h-[44px] gap-1.5 px-3 text-xs sm:min-h-8"
							render={
								<Link to="/quests" role="link">
									<Plus className="h-3.5 w-3.5" />
									Nova Missão
								</Link>
							}
						/>
					)}
				</div>
			</div>

			{/* Quests List */}
			{activeQuests.length > 0 ? (
				<div className="divide-y divide-border">
					{activeQuests.slice(0, 3).map((quest, index) => (
						<Link
							key={quest.id}
							to="/quests"
							className="panel-row flex items-center gap-4"
						>
							<span
								aria-hidden="true"
								className="hidden text-xs tabular-nums text-muted-foreground @min-[32rem]:block"
							>
								0{index + 1}
							</span>
							<div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1 [overflow-wrap:anywhere]">
								<div className="min-w-0 flex-[1_1_16rem]">
									<span className="sr-only">
										{quest.category === "main" ? "Principal" : "Secundária"}
									</span>
									<span className="font-semibold text-foreground">
										{quest.title}
									</span>
									{quest.description && (
										<p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
											{quest.description}
										</p>
									)}
									{(quest.giverNpcName || quest.reward) && (
										<p className="panel-details mt-1">
											{quest.giverNpcName && (
												<span>Contratante: {quest.giverNpcName}</span>
											)}
											{quest.reward && <span>{quest.reward}</span>}
										</p>
									)}
								</div>
								{quest.locationName && (
									<span className="inline-flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
										<RpgMap className="size-4 shrink-0" />
										{quest.locationName}
									</span>
								)}
							</div>
							<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
						</Link>
					))}
					{activeQuests.length > 3 && (
						<div className="pt-1 text-center">
							<Link
								to="/quests"
								className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
							>
								+ {activeQuests.length - 3} outra
								{activeQuests.length - 3 === 1 ? "" : "s"}{" "}
								{activeQuests.length - 3 === 1 ? "missão" : "missões"} ativa
								{activeQuests.length - 3 === 1 ? "" : "s"} no diário
							</Link>
						</div>
					)}
				</div>
			) : (
				<div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 p-6 text-center bg-background/30 suave:border-transparent suave:bg-transparent suave:py-4">
					<div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-400 mb-2 suave:hidden">
						<RpgQuest className="h-5 w-5" />
					</div>
					<p className="text-sm font-bold text-foreground">
						Nenhuma missão ativa
					</p>
					<p className="mt-1 max-w-xs text-xs text-muted-foreground">
						{completedCount > 0
							? `Todas as ${completedCount} missões anteriores foram concluídas!`
							: "Adicione objetivos e ganchos de quests para guiar a aventura dos jogadores."}
					</p>
				</div>
			)}
		</div>
	);
}
