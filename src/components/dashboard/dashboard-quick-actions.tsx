import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Compass, Sparkles, UserPlus } from "lucide-react";
import { RpgChest, RpgParty, RpgSession } from "@/components/icons/rpg-icons";
import { PartyLootDialog } from "@/components/party-loot-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { Campaign, MembershipRole } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { DashboardSectionUnavailable } from "./dashboard-load-error";
import { DashboardSkeletonGroup, SkeletonLine } from "./dashboard-skeleton";

const ACTION_INTERACTION_CLASS =
	"quick-row action-row min-h-[44px] transition-[background-color,border-color,box-shadow] duration-150 hover:ring-1 hover:ring-inset hover:ring-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

const QUICK_ACTION_SKELETON_ROWS = ["vtt", "loot", "sheet", "invite"] as const;

function QuickActionsHeader() {
	return (
		<div className="flex items-center justify-between mb-2">
			<div className="flex items-center gap-2 select-none">
				<div className="dashboard-heading-icon flex h-7 w-7 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
					<Sparkles className="h-3.5 w-3.5" />
				</div>
				<h3 className="dashboard-heading text-xs font-bold uppercase tracking-wider text-foreground">
					Ações da Mesa
				</h3>
			</div>
			<span className="hidden @min-[22rem]:inline text-[11px] font-semibold text-muted-foreground select-none suave:hidden">
				Ferramentas
			</span>
		</div>
	);
}

/** Mesmo selo "Abrir ↗" para os atalhos da Mesa Virtual e da Mochila. */
const OPEN_PILL_CLASS =
	"inline-flex items-center gap-0.5 rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-300 group-hover:bg-purple-500/20 transition-colors shrink-0 ml-2";

interface DashboardQuickActionsProps {
	activeCampaign?: Campaign;
	campaignRole?: MembershipRole;
	isViewer: boolean;
	onInviteClick: () => void;
	isLoading?: boolean;
	/** Falha global da carga: estado neutro, sem vazio, CTA ou contagem. */
	isUnavailable?: boolean;
}

export function DashboardQuickActions({
	activeCampaign,
	isViewer,
	onInviteClick,
	isLoading,
	isUnavailable,
}: DashboardQuickActionsProps) {
	if (isUnavailable) {
		return (
			<DashboardSectionUnavailable
				title="Ações da Mesa"
				icon={<Sparkles className="h-4 w-4" />}
			/>
		);
	}

	if (isLoading) {
		// Mesma forma do carregado: cabeçalho real + 4 linhas (ícone, título,
		// subtítulo e pílula) com os mesmos paddings, então nada pula.
		return (
			<div
				data-dash-section="quick-actions"
				className="@container rounded-2xl border border-border/70 bg-card p-4 sm:p-6 shadow-sm"
			>
				<QuickActionsHeader />
				<DashboardSkeletonGroup className="quick-list flex flex-col gap-2">
					{QUICK_ACTION_SKELETON_ROWS.map((row) => (
						<div
							key={row}
							className="flex items-center justify-between rounded-xl border border-border/60 bg-background/40 p-2.5 sm:p-3"
						>
							<div className="flex min-w-0 flex-1 items-center gap-3">
								<Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
								<div className="min-w-0 flex-1">
									<SkeletonLine textClassName="text-xs" className="w-28" />
									<SkeletonLine
										textClassName="text-[11px]"
										className="w-40 max-w-full"
									/>
								</div>
							</div>
							<Skeleton className="ml-2 h-5 w-14 shrink-0 rounded-md" />
						</div>
					))}
				</DashboardSkeletonGroup>
			</div>
		);
	}

	return (
		<div
			data-dash-section="quick-actions"
			className="@container rounded-2xl border border-border/70 bg-card p-4 sm:p-6 shadow-sm"
		>
			<QuickActionsHeader />

			<div className="quick-list flex flex-col gap-2">
				{/* 1. Mesa Virtual VTT */}
				{activeCampaign && (
					<Link
						to="/campaigns/$campaignId/vtt"
						params={{ campaignId: activeCampaign.id }}
						className={cn(
							"group flex items-center justify-between rounded-xl border border-border/60 bg-background/40 p-2.5 sm:p-3 hover:border-purple-500/40 hover:bg-background/80 select-none",
							ACTION_INTERACTION_CLASS,
						)}
					>
						<div className="flex items-center gap-3 min-w-0">
							<div className="quick-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-purple-500/20 bg-purple-500/10 text-purple-400 group-hover:border-purple-500/40 group-hover:bg-purple-500/20 group-hover:text-purple-300">
								<Compass className="h-4 w-4" />
							</div>
							<div className="min-w-0">
								<span className="text-sm font-semibold text-foreground group-hover:text-purple-300 transition-colors block [overflow-wrap:anywhere]">
									Mesa Virtual (VTT)
								</span>
								<span className="quick-description text-xs leading-snug text-muted-foreground block [overflow-wrap:anywhere]">
									Grid tático, mapas & combate
								</span>
							</div>
						</div>
						<span data-slot="open-pill" className={OPEN_PILL_CLASS}>
							<span>Abrir</span>
							<ArrowUpRight className="h-3 w-3" />
						</span>
					</Link>
				)}

				{/* 2. Mochila do Grupo */}
				<PartyLootDialog
					trigger={
						<button
							type="button"
							className={cn(
								"group flex w-full items-center justify-between rounded-xl border border-border/60 bg-background/40 p-2.5 sm:p-3 text-left hover:border-amber-500/40 hover:bg-background/80 cursor-pointer select-none",
								ACTION_INTERACTION_CLASS,
							)}
						>
							<div className="flex items-center gap-3 min-w-0">
								<div className="quick-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-400 group-hover:border-amber-500/40 group-hover:bg-amber-500/20 group-hover:text-amber-300">
									<RpgChest className="h-4 w-4" />
								</div>
								<div className="min-w-0">
									<span className="text-sm font-semibold text-foreground group-hover:text-amber-300 transition-colors block [overflow-wrap:anywhere]">
										Mochila do Grupo
									</span>
									<span className="quick-description text-xs leading-snug text-muted-foreground block [overflow-wrap:anywhere]">
										Tesouros e saques compartilhados
									</span>
								</div>
							</div>
							<span data-slot="open-pill" className={OPEN_PILL_CLASS}>
								<span>Abrir</span>
								<ArrowUpRight className="h-3 w-3" />
							</span>
						</button>
					}
				/>

				{/* 3. Criar Ficha */}
				{!isViewer ? (
					<Link
						to="/sheets/new"
						className={cn(
							"group flex items-center justify-between rounded-xl border border-border/60 bg-background/40 p-2.5 sm:p-3 hover:border-violet-500/40 hover:bg-background/80 select-none",
							ACTION_INTERACTION_CLASS,
						)}
					>
						<div className="flex items-center gap-3 min-w-0">
							<div className="quick-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet-500/20 bg-violet-500/10 text-violet-400 group-hover:border-violet-500/40 group-hover:bg-violet-500/20 group-hover:text-violet-300">
								<UserPlus className="h-4 w-4" />
							</div>
							<div className="min-w-0">
								<span className="text-sm font-semibold text-foreground group-hover:text-violet-300 transition-colors block [overflow-wrap:anywhere]">
									Nova Ficha de Jogador
								</span>
								<span className="quick-description text-xs leading-snug text-muted-foreground block [overflow-wrap:anywhere]">
									Criar novo aventureiro na campanha
								</span>
							</div>
						</div>
						<span className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold text-violet-300 group-hover:bg-violet-500/20 transition-colors shrink-0 ml-2">
							+ Criar
						</span>
					</Link>
				) : (
					<Link
						to="/characters"
						className={cn(
							"group flex items-center justify-between rounded-xl border border-border/60 bg-background/40 p-2.5 sm:p-3 hover:border-violet-500/40 hover:bg-background/80 select-none",
							ACTION_INTERACTION_CLASS,
						)}
					>
						<div className="flex items-center gap-3 min-w-0">
							<div className="quick-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet-500/20 bg-violet-500/10 text-violet-400 group-hover:border-violet-500/40 group-hover:bg-violet-500/20 group-hover:text-violet-300">
								<UserPlus className="h-4 w-4" />
							</div>
							<div className="min-w-0">
								<span className="text-sm font-semibold text-foreground group-hover:text-violet-300 transition-colors block [overflow-wrap:anywhere]">
									Fichas da campanha
								</span>
								<span className="quick-description text-xs leading-snug text-muted-foreground block [overflow-wrap:anywhere]">
									Para ter a sua, peça ao mestre
								</span>
							</div>
						</div>
						<span data-slot="open-pill" className={OPEN_PILL_CLASS}>
							<span>Abrir</span>
							<ArrowUpRight className="h-3 w-3" />
						</span>
					</Link>
				)}

				{/* 4. Convidar Jogadores */}
				{activeCampaign && activeCampaign.myRole === "owner" ? (
					<button
						type="button"
						onClick={onInviteClick}
						className={cn(
							"group flex items-center justify-between rounded-xl border border-border/60 bg-background/40 p-2.5 sm:p-3 text-left hover:border-emerald-500/40 hover:bg-background/80 cursor-pointer select-none",
							ACTION_INTERACTION_CLASS,
						)}
					>
						<div className="flex items-center gap-3 min-w-0">
							<div className="quick-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/20 group-hover:text-emerald-300">
								<RpgParty className="h-4 w-4" />
							</div>
							<div className="min-w-0">
								<span className="text-sm font-semibold text-foreground group-hover:text-emerald-300 transition-colors block [overflow-wrap:anywhere]">
									Convidar Jogadores
								</span>
								<span className="quick-description text-xs leading-snug text-muted-foreground block [overflow-wrap:anywhere]">
									Gerenciar membros e permissões
								</span>
							</div>
						</div>
						<span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 group-hover:bg-emerald-500/20 transition-colors shrink-0 ml-2">
							Membros
						</span>
					</button>
				) : (
					<Link
						to="/sessions"
						className={cn(
							"group flex items-center justify-between rounded-xl border border-border/60 bg-background/40 p-2.5 sm:p-3 hover:border-primary/40 hover:bg-background/80 select-none",
							ACTION_INTERACTION_CLASS,
						)}
					>
						<div className="flex items-center gap-3 min-w-0">
							<div className="quick-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary group-hover:border-primary/40 group-hover:bg-primary/20 transition-colors">
								<RpgSession className="h-4 w-4" />
							</div>
							<div className="min-w-0">
								<span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors block [overflow-wrap:anywhere]">
									Crônicas & Sessões
								</span>
								<span className="quick-description text-xs leading-snug text-muted-foreground block [overflow-wrap:anywhere]">
									Acessar histórico de partidas
								</span>
							</div>
						</div>
						<span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary group-hover:bg-primary/20 transition-colors shrink-0 ml-2">
							Ver
						</span>
					</Link>
				)}
			</div>
		</div>
	);
}
