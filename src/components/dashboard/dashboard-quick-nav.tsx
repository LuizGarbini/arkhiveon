import { Link } from "@tanstack/react-router";
import {
	RpgBanner,
	RpgChest,
	RpgHero,
	RpgLineage,
	RpgMap,
	RpgParty,
	RpgQuest,
	RpgSession,
	RpgTome,
} from "@/components/icons/rpg-icons";
import { DashboardCount, type DashboardCountStatus } from "./dashboard-count";

interface DashboardQuickNavProps {
	counts: {
		characters: number;
		npcs: number;
		sessions: number;
		quests: number;
		items: number;
		locations: number;
		lores: number;
		factions?: number;
	};
	countStatus?: DashboardCountStatus;
}

const navItems = [
	{
		to: "/characters",
		title: "Personagens",
		key: "characters" as const,
		Icon: RpgHero,
		color: "text-muted-foreground bg-foreground/5 border-border",
	},
	{
		to: "/npcs",
		title: "NPCs & Criaturas",
		key: "npcs" as const,
		Icon: RpgParty,
		color: "text-muted-foreground bg-foreground/5 border-border",
	},
	{
		to: "/sessions",
		title: "Sessões & Diários",
		key: "sessions" as const,
		Icon: RpgSession,
		color: "text-muted-foreground bg-foreground/5 border-border",
	},
	{
		to: "/quests",
		title: "Missões & Objetivos",
		key: "quests" as const,
		Icon: RpgQuest,
		color: "text-muted-foreground bg-foreground/5 border-border",
	},
	{
		to: "/items",
		title: "Itens",
		key: "items" as const,
		Icon: RpgChest,
		color: "text-muted-foreground bg-foreground/5 border-border",
	},
	{
		to: "/locations",
		title: "Locais & Mapas",
		key: "locations" as const,
		Icon: RpgMap,
		color: "text-muted-foreground bg-foreground/5 border-border",
	},
	{
		to: "/lore",
		title: "Lore & Conhecimento",
		key: "lores" as const,
		Icon: RpgTome,
		color: "text-muted-foreground bg-foreground/5 border-border",
	},
	{
		to: "/factions",
		title: "Facções & Casas",
		key: "factions" as const,
		Icon: RpgBanner,
		color: "text-muted-foreground bg-foreground/5 border-border",
	},
];

export function DashboardQuickNav({
	counts,
	countStatus = "ready",
}: DashboardQuickNavProps) {
	return (
		<div
			data-dash-section="quick-nav"
			className="@container rounded-2xl border border-border/70 bg-card p-4 sm:p-6 shadow-sm"
		>
			<div className="flex items-center justify-between border-b border-border/50 pb-3 mb-4">
				<div className="flex items-center gap-2">
					<div className="dashboard-heading-icon flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-foreground/5 text-muted-foreground">
						<RpgLineage className="h-3.5 w-3.5" />
					</div>
					<h3 className="dashboard-heading text-xs font-bold uppercase tracking-wider text-foreground">
						Grimório da Mesa
					</h3>
				</div>
				<span className="hidden @min-[22rem]:inline text-[11px] font-semibold text-muted-foreground suave:hidden">
					Navegação Rápida
				</span>
			</div>

			<div className="quick-list grid grid-cols-1 @min-[30rem]:grid-cols-2 gap-2">
				{navItems.map((item) => {
					const count = counts[item.key] ?? 0;
					const Icon = item.Icon;

					return (
						<div
							key={item.to}
							className="quick-row group t-hover-lift relative flex min-h-[44px] min-w-0 items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/40 p-2.5 hover:border-primary/40 hover:bg-background/80 select-none"
						>
							<Link
								to={item.to}
								aria-label={`Abrir ${item.title}`}
								className="absolute inset-0 z-[1] rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
							/>
							<div className="flex items-center gap-2.5 min-w-0">
								<div
									className={`quick-icon t-icon-spring flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${item.color}`}
								>
									<Icon className="h-3.5 w-3.5" />
								</div>
								<span className="min-w-0 [overflow-wrap:anywhere] text-sm font-medium leading-snug text-foreground group-hover:text-primary transition-colors">
									{item.title}
								</span>
							</div>

							<span className="text-xs font-medium text-muted-foreground group-hover:text-primary transition-colors tabular-nums relative inline-flex min-w-[2ch] shrink-0 justify-end">
								<DashboardCount
									value={count}
									status={countStatus}
									label={item.title.toLowerCase()}
									compactTarget
								/>
							</span>
						</div>
					);
				})}
			</div>
		</div>
	);
}
