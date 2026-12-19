import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Plus } from "lucide-react";
import { DashboardHeroBackground } from "@/components/dashboard-hero-background";
import {
	RpgChest,
	RpgHero,
	RpgQuest,
	RpgSession,
} from "@/components/icons/rpg-icons";
import { Button } from "@/components/ui/button";
import type { Campaign, MembershipRole } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { DashboardCount, type DashboardCountStatus } from "./dashboard-count";
import { DashboardHeroStatusBand } from "./dashboard-load-error";
import { DashboardSkeletonGroup, SkeletonLine } from "./dashboard-skeleton";

const SESSION_BUTTON_CLASS =
	"h-[38px] gap-2 rounded-xl px-4.5 text-[13px] font-bold select-none";

interface DashboardHeaderProps {
	activeCampaign?: Campaign;
	campaignRole?: MembershipRole;
	isViewer: boolean;
	counts: {
		characters: number;
		npcs: number;
		sessions: number;
		quests: number;
		items: number;
		locations: number;
		lores: number;
	};
	countStatus?: DashboardCountStatus;
	/** Retrato da mesa já veio do servidor (o sistema do cache pode faltar). */
	hasCampaignSnapshot?: boolean;
	isBaseLoadSlow?: boolean;
	onRetryBaseLoad?: () => void;
}

export function DashboardHeader({
	activeCampaign,
	isViewer,
	counts,
	countStatus = "ready",
	isBaseLoadSlow = false,
	onRetryBaseLoad,
}: DashboardHeaderProps) {
	const showSessionButton = !(countStatus === "ready" && isViewer);

	return (
		<header
			data-dash-section="hero"
			className="relative overflow-hidden rounded-[1.85rem] border border-border/70 p-4 sm:p-11 lg:p-12 shadow-2xl shadow-black/10"
		>
			{/* Dynamic Shader Mesh Gradient with instant CSS fallback */}
			<DashboardHeroBackground />
			{/* Soft vignette for text contrast */}
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 z-[1] rounded-[1.85rem] bg-gradient-to-br from-black/45 via-black/15 to-black/35"
			/>

			<div className="relative z-[2] flex flex-col">
				<DashboardHeroStatusBand
					isError={countStatus === "error"}
					isSlow={isBaseLoadSlow}
					onRetry={onRetryBaseLoad}
				/>
				<div className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)] lg:items-center">
					{/* Left Column: Campaign Hero Details & Primary Action */}
					<div className="min-w-0 max-w-3xl">
						<h1 className="font-display mt-4 flex items-end min-h-[2lh] [overflow-wrap:anywhere] text-3xl font-bold leading-[1.08] tracking-tight text-white sm:min-h-0 sm:text-4xl lg:text-5xl drop-shadow-xs">
							{activeCampaign?.name ||
								(countStatus === "loading" ? (
									<DashboardSkeletonGroup className="w-full">
										<SkeletonLine
											textClassName="text-3xl font-bold leading-[1.08] sm:text-4xl lg:text-5xl"
											className="w-3/5 bg-muted-foreground/20"
										/>
									</DashboardSkeletonGroup>
								) : (
									"Campanha em Foco"
								))}
						</h1>

						<p className="mt-1.5 max-w-2xl text-[14px] sm:text-base leading-relaxed text-white/85 font-normal">
							{activeCampaign?.description?.trim() ||
								"Acompanhe os registros principais, retome a última sessão e acesse as coleções que mantêm o mundo organizado."}
						</p>

						{/* Registrar Sessão ocupa o lugar desde o início. Só sai quando
					    o papel já é jogador — enquanto é desconhecido, fica desativado. */}
						{showSessionButton ? (
							<div className="mt-5 flex flex-wrap items-center gap-3">
								{countStatus === "ready" ? (
									<Link
										to="/sessions"
										className="inline-flex h-[38px] pointer-coarse:h-[44px]"
									>
										<Button
											className={cn(
												SESSION_BUTTON_CLASS,
												"bg-primary text-white shadow-md shadow-black/20 transition-all duration-150 ease-out hover:bg-primary active:scale-[0.98]",
											)}
										>
											<Plus className="h-3.5 w-3.5" />
											Registrar Sessão
										</Button>
									</Link>
								) : (
									<Button
										disabled
										className={cn(
											SESSION_BUTTON_CLASS,
											"cursor-not-allowed border border-white/10 bg-white/5 text-white/40 opacity-50 backdrop-blur-sm",
										)}
									>
										<Plus className="h-3.5 w-3.5" />
										Registrar Sessão
									</Button>
								)}
							</div>
						) : null}
					</div>

					{/* Right Column: 4 Translucent Metric Cards (Clickable) */}
					<div className="grid grid-cols-2 gap-3.5 sm:gap-4 select-none">
						{/* 1. Personagens */}
						<div className="hero-stat group t-hover-lift relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-3 sm:p-5 shadow-sm shadow-black/5 backdrop-blur-md hover:border-white/30 hover:bg-white/15">
							<Link
								to="/characters"
								aria-label={"Abrir Personagens"}
								className="absolute inset-0 z-[1] rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
							/>
							<div className="flex items-center justify-between gap-2 w-full">
								<p className="text-[11px] font-semibold uppercase tracking-normal text-white/90">
									Personagens
								</p>
								<div className="t-icon-spring hidden sm:flex h-7.5 w-7.5 min-h-[30px] min-w-[30px] max-h-[30px] max-w-[30px] shrink-0 aspect-square items-center justify-center rounded-lg border border-white/10 bg-white/10 text-white/80 group-hover:border-white/30 group-hover:bg-white/10 group-hover:text-white/80">
									<RpgHero className="h-3.5 w-3.5 shrink-0" />
								</div>
							</div>
							<div className="mt-3">
								<p className="font-display text-3xl sm:text-4xl font-bold leading-none text-white tabular-nums">
									<DashboardCount
										value={counts.characters}
										status={countStatus}
										label="personagens"
									/>
								</p>
								<div className="mt-1.5 flex items-center justify-between text-xs text-white/80">
									<span>Fichas ativas</span>
									<ArrowUpRight className="t-arrow-reveal h-3.5 w-3.5 text-white/80" />
								</div>
							</div>
						</div>

						{/* 2. Sessões */}
						<div className="hero-stat group t-hover-lift relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-3 sm:p-5 shadow-sm shadow-black/5 backdrop-blur-md hover:border-white/30 hover:bg-white/15">
							<Link
								to="/sessions"
								aria-label={"Abrir Sessões"}
								className="absolute inset-0 z-[1] rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
							/>
							<div className="flex items-center justify-between gap-2 w-full">
								<p className="text-[11px] font-semibold uppercase tracking-wider text-white/90 [overflow-wrap:anywhere]">
									Sessões
								</p>
								<div className="t-icon-spring hidden sm:flex h-7.5 w-7.5 min-h-[30px] min-w-[30px] max-h-[30px] max-w-[30px] shrink-0 aspect-square items-center justify-center rounded-lg border border-white/10 bg-white/10 text-white/80 group-hover:border-white/30 group-hover:bg-white/10 group-hover:text-white/80">
									<RpgSession className="h-3.5 w-3.5 shrink-0" />
								</div>
							</div>
							<div className="mt-3">
								<p className="font-display text-3xl sm:text-4xl font-bold leading-none text-white tabular-nums">
									<DashboardCount
										value={counts.sessions}
										status={countStatus}
										label="sessões"
									/>
								</p>
								<div className="mt-1.5 flex items-center justify-between text-xs text-white/80">
									<span>Crônicas</span>
									<ArrowUpRight className="t-arrow-reveal h-3.5 w-3.5 text-white/80" />
								</div>
							</div>
						</div>

						{/* 3. Missões */}
						<div className="hero-stat group t-hover-lift relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-3 sm:p-5 shadow-sm shadow-black/5 backdrop-blur-md hover:border-white/30 hover:bg-white/15">
							<Link
								to="/quests"
								aria-label={"Abrir Missões"}
								className="absolute inset-0 z-[1] rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
							/>
							<div className="flex items-center justify-between gap-2 w-full">
								<p className="text-[11px] font-semibold uppercase tracking-wider text-white/90 [overflow-wrap:anywhere]">
									Missões
								</p>
								<div className="t-icon-spring hidden sm:flex h-7.5 w-7.5 min-h-[30px] min-w-[30px] max-h-[30px] max-w-[30px] shrink-0 aspect-square items-center justify-center rounded-lg border border-white/10 bg-white/10 text-white/80 group-hover:border-white/30 group-hover:bg-white/10 group-hover:text-white/80">
									<RpgQuest className="h-3.5 w-3.5 shrink-0" />
								</div>
							</div>
							<div className="mt-3">
								<p className="font-display text-3xl sm:text-4xl font-bold leading-none text-white tabular-nums">
									<DashboardCount
										value={counts.quests}
										status={countStatus}
										label="missões"
									/>
								</p>
								<div className="mt-1.5 flex items-center justify-between text-xs text-white/80">
									<span>Objetivos</span>
									<ArrowUpRight className="t-arrow-reveal h-3.5 w-3.5 text-white/80" />
								</div>
							</div>
						</div>

						{/* 4. Itens & Tesouros */}
						<div className="hero-stat group t-hover-lift relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-3 sm:p-5 shadow-sm shadow-black/5 backdrop-blur-md hover:border-white/30 hover:bg-white/15">
							<Link
								to="/items"
								aria-label={"Abrir Itens"}
								className="absolute inset-0 z-[1] rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
							/>
							<div className="flex items-center justify-between gap-2 w-full">
								<p className="text-[11px] font-semibold uppercase tracking-wider text-white/90 [overflow-wrap:anywhere]">
									Itens
								</p>
								<div className="t-icon-spring hidden sm:flex h-7.5 w-7.5 min-h-[30px] min-w-[30px] max-h-[30px] max-w-[30px] shrink-0 aspect-square items-center justify-center rounded-lg border border-white/10 bg-white/10 text-white/80 group-hover:border-white/30 group-hover:bg-white/10 group-hover:text-white/80">
									<RpgChest className="h-3.5 w-3.5 shrink-0" />
								</div>
							</div>
							<div className="mt-3">
								<p className="font-display text-3xl sm:text-4xl font-bold leading-none text-white tabular-nums">
									<DashboardCount
										value={counts.items}
										status={countStatus}
										label="itens"
									/>
								</p>
								<div className="mt-1.5 flex items-center justify-end text-xs text-white/80">
									<ArrowUpRight className="t-arrow-reveal h-3.5 w-3.5 text-white/80" />
								</div>
							</div>
						</div>
					</div>
				</div>
			</div>
		</header>
	);
}
