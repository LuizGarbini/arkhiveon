import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Plus } from "lucide-react";
import { useMemo } from "react";
import { RpgParty } from "@/components/icons/rpg-icons";
import {
	CARD_IGNORES_AVATAR_HOVER,
	EntityImageViewer,
} from "@/components/images/entity-image-viewer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Npc } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { DashboardSectionUnavailable } from "./dashboard-load-error";
import {
	DashboardSectionHeaderSkeleton,
	DashboardSkeletonGroup,
} from "./dashboard-skeleton";

const SKELETON_CARDS_2 = ["a", "b"] as const;

interface DashboardKeyNpcsProps {
	npcs: Npc[];
	isViewer: boolean;
	isLoading?: boolean;
	/** Falha global da carga: estado neutro, sem vazio, CTA ou contagem. */
	isUnavailable?: boolean;
}

const DISPOSITION_LABELS: Record<string, string> = {
	friendly: "Aliado",
	ally: "Aliado",
	neutral: "Neutro",
	hostile: "Hostil",
	enemy: "Inimigo",
};
export function DashboardKeyNpcs({
	npcs,
	isViewer,
	isLoading,
	isUnavailable,
}: DashboardKeyNpcsProps) {
	const keyNpcs = useMemo(() => {
		// Prioritize Boss, Major, Supporting NPCs
		const filtered = npcs.filter(
			(n) =>
				n.importance === "boss" ||
				n.importance === "major" ||
				n.importance === "supporting",
		);
		return (filtered.length > 0 ? filtered : npcs).slice(0, 2);
	}, [npcs]);

	if (isUnavailable) {
		return (
			<DashboardSectionUnavailable
				title="NPCs Importantes & Ameaças"
				icon={<RpgParty className="h-4 w-4" />}
			/>
		);
	}

	if (isLoading) {
		return (
			<div
				data-dash-section="key-npcs"
				className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm"
			>
				<DashboardSectionHeaderSkeleton
					icon={<RpgParty className="h-4 w-4" />}
					iconClassName="border-fuchsia-500/20 bg-fuchsia-500/10 text-fuchsia-400"
					actionClassName="w-[172px]"
					title="NPCs Importantes & Ameaças"
				/>
				<DashboardSkeletonGroup className="mt-2 grid gap-3">
					{SKELETON_CARDS_2.map((key) => (
						<Skeleton key={key} className="h-16 w-full rounded-xl" />
					))}
				</DashboardSkeletonGroup>
			</div>
		);
	}

	return (
		<div
			data-dash-section="key-npcs"
			className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm transition-all hover:border-border"
		>
			{/* Section Header */}
			<div className="flex flex-wrap items-center justify-between gap-3 mb-1">
				<div className="flex items-center gap-2.5">
					<div className="dashboard-heading-icon flex h-8 w-8 items-center justify-center rounded-lg border border-fuchsia-500/20 bg-fuchsia-500/10 text-fuchsia-400">
						<RpgParty className="h-4 w-4" />
					</div>
					<div>
						<h2 className="dashboard-heading text-sm font-bold uppercase tracking-wider text-foreground">
							NPCs em destaque
						</h2>
					</div>
				</div>

				<div className="flex items-center gap-2">
					<span className="sr-only shrink-0 whitespace-nowrap rounded-full border border-fuchsia-500/30 bg-fuchsia-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-fuchsia-300">
						{npcs.length} Registrado{npcs.length === 1 ? "" : "s"}
					</span>
					<Link
						to="/npcs"
						className="min-h-[44px] text-sm font-medium text-muted-foreground hover:text-primary transition-colors inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
					>
						Ver todos
						<ArrowUpRight className="h-3 w-3" />
					</Link>
				</div>
			</div>

			{/* NPCs Grid */}
			{keyNpcs.length > 0 ? (
				<div className="mt-2 divide-y divide-border">
					{keyNpcs.map((npc) => {
						const disposition =
							npc.disposition &&
							(DISPOSITION_LABELS[npc.disposition.toLowerCase()] ??
								npc.disposition);
						return (
							<div
								key={npc.id}
								className={cn(
									"group t-hover-lift panel-row relative [overflow-wrap:anywhere]",
									CARD_IGNORES_AVATAR_HOVER,
								)}
							>
								<div>
									<div className="flex items-center gap-3">
										<div className="relative shrink-0 has-[[data-avatar-viewer]]:z-10">
											<div className="size-[44px] overflow-hidden rounded-xl border border-border/70 bg-card">
												{npc.imageUrl ? (
													<img
														src={npc.imageUrl}
														alt={npc.name}
														className="h-full w-full object-cover"
													/>
												) : (
													<div className="flex h-full w-full items-center justify-center font-bold text-muted-foreground text-xs select-none">
														{npc.name?.charAt(0) || "?"}
													</div>
												)}
											</div>
											<EntityImageViewer
												variant="avatar"
												src={npc.imageUrl}
												name={npc.name ?? ""}
												className="rounded-xl"
											/>
										</div>

										<div className="min-w-0 flex-1">
											<div className="flex items-center justify-between gap-1">
												<Link
													to="/npcs/$npcId"
													params={{ npcId: npc.id }}
													search={{ edit: false }}
													className="font-bold text-sm text-foreground [overflow-wrap:anywhere] hover:text-primary transition-colors after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
												>
													{npc.name}
												</Link>
												{npc.isAlive === false && (
													<span className="text-xs font-medium text-muted-foreground">
														Morto
													</span>
												)}
											</div>
											<p className="panel-details">
												<span>{npc.role || "NPC"}</span>
												{npc.importance === "boss" && (
													<span>Ameaça Maior / Boss</span>
												)}
												{disposition && <span>{disposition}</span>}
												{npc.location && <span>{npc.location}</span>}
											</p>
											{npc.motivations && (
												<p className="line-clamp-2 text-sm text-muted-foreground">
													"{npc.motivations}"
												</p>
											)}
										</div>
									</div>
								</div>
							</div>
						);
					})}
				</div>
			) : (
				<div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 p-6 text-center bg-background/30 suave:border-transparent suave:bg-transparent suave:py-4">
					<div className="flex h-10 w-10 items-center justify-center rounded-full bg-fuchsia-500/10 text-fuchsia-400 mb-2 suave:hidden">
						<RpgParty className="h-5 w-5" />
					</div>
					<p className="text-sm font-bold text-foreground">
						Nenhum NPC registrado
					</p>
					<p className="mt-1 max-w-xs text-xs text-muted-foreground">
						Cadastre os aliados, vilões e figuras centrais que movem a história
						do seu mundo.
					</p>
					{!isViewer && (
						<Link to="/npcs" className="mt-3">
							<Button size="sm" variant="outline" className="gap-1.5 text-xs">
								<Plus className="h-3.5 w-3.5" />
								Criar NPC
							</Button>
						</Link>
					)}
				</div>
			)}
		</div>
	);
}
