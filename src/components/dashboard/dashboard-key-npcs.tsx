import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Plus, Skull } from "lucide-react";
import { useMemo } from "react";
import { RpgMap, RpgParty } from "@/components/icons/rpg-icons";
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

const SKELETON_CARDS_3 = ["a", "b", "c"] as const;

interface DashboardKeyNpcsProps {
	npcs: Npc[];
	isViewer: boolean;
	isLoading?: boolean;
	/** Falha global da carga: estado neutro, sem vazio, CTA ou contagem. */
	isUnavailable?: boolean;
}

const IMPORTANCE_LABELS: Record<string, { label: string; className: string }> =
	{
		boss: {
			label: "Ameaça Maior / Boss",
			className: "border-rose-500/40 bg-rose-500/15 text-rose-300",
		},
		major: {
			label: "Principal",
			className: "border-border bg-foreground/5 text-muted-foreground",
		},
		supporting: {
			label: "Suporte",
			className: "border-border bg-foreground/5 text-muted-foreground",
		},
		minor: {
			label: "Secundário",
			className: "border-border/80 bg-muted/60 text-muted-foreground",
		},
		unknown: {
			label: "Figura Notável",
			className: "border-border/80 bg-muted/60 text-muted-foreground",
		},
	};

const DISPOSITION_STYLES: Record<string, { label: string; color: string }> = {
	friendly: {
		label: "Aliado",
		color: "text-muted-foreground border-border bg-foreground/5",
	},
	ally: {
		label: "Aliado",
		color: "text-muted-foreground border-border bg-foreground/5",
	},
	neutral: {
		label: "Neutro",
		color: "text-slate-300 border-slate-500/30 bg-slate-500/10",
	},
	hostile: {
		label: "Hostil",
		color: "text-rose-400 border-rose-500/30 bg-rose-500/10",
	},
	enemy: {
		label: "Inimigo",
		color: "text-rose-400 border-rose-500/30 bg-rose-500/10",
	},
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
		return (filtered.length > 0 ? filtered : npcs).slice(0, 4);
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
					iconClassName="border-border bg-foreground/5 text-muted-foreground"
					actionClassName="w-[172px]"
					title="NPCs Importantes & Ameaças"
				/>
				<DashboardSkeletonGroup className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
					{SKELETON_CARDS_3.map((key) => (
						<Skeleton key={key} className="h-[95px] w-full rounded-xl" />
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
			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
				<div className="flex items-center gap-2.5">
					<div className="dashboard-heading-icon flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-foreground/5 text-muted-foreground">
						<RpgParty className="h-4 w-4" />
					</div>
					<div>
						<h2 className="dashboard-heading text-sm font-bold uppercase tracking-wider text-foreground">
							NPCs Importantes & Ameaças
						</h2>
					</div>
				</div>

				<div className="flex items-center gap-2">
					<span className="shrink-0 whitespace-nowrap rounded-full border border-border bg-foreground/5 px-2.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
						{npcs.length} Registrado{npcs.length === 1 ? "" : "s"}
					</span>
					<Link
						to="/npcs"
						className="text-[11px] font-semibold text-muted-foreground hover:text-primary transition-colors inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
					>
						Ver todos
						<ArrowUpRight className="h-3 w-3" />
					</Link>
				</div>
			</div>

			{/* NPCs Grid */}
			{keyNpcs.length > 0 ? (
				<div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
					{keyNpcs.map((npc) => {
						const importanceMeta =
							IMPORTANCE_LABELS[npc.importance] || IMPORTANCE_LABELS.unknown;
						const dispositionKey = npc.disposition?.toLowerCase() || "neutral";
						const dispMeta = DISPOSITION_STYLES[dispositionKey] || {
							label: npc.disposition || "Neutro",
							color: "text-muted-foreground border-border/60 bg-muted/40",
						};

						return (
							<div
								key={npc.id}
								className={cn(
									"group t-hover-lift relative rounded-xl border border-border/60 bg-background/40 p-3.5 hover:border-foreground/30 hover:bg-background/60 flex flex-col justify-between",
									CARD_IGNORES_AVATAR_HOVER,
								)}
							>
								<div>
									<div className="flex items-start gap-3">
										<div className="relative shrink-0 has-[[data-avatar-viewer]]:z-10">
											<div className="h-10 w-10 overflow-hidden rounded-xl border border-border/70 bg-card">
												{npc.imageUrl ? (
													<img
														src={npc.imageUrl}
														alt={npc.name}
														className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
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
													<span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-400 inline-flex items-center gap-0.5">
														<Skull className="h-2.5 w-2.5" />
														Morto
													</span>
												)}
											</div>
											<p className="text-[11px] text-muted-foreground truncate">
												{npc.role || "NPC"} {npc.race ? `• ${npc.race}` : ""}
											</p>
										</div>
									</div>

									{/* Badges */}
									<div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px]">
										<span
											className={`rounded-md border px-2 py-0.5 font-bold uppercase tracking-wider ${importanceMeta.className}`}
										>
											{importanceMeta.label}
										</span>
										<span
											className={`rounded-md border px-2 py-0.5 font-semibold ${dispMeta.color}`}
										>
											{dispMeta.label}
										</span>
										{npc.location && (
											<span className="rounded-md border border-border/60 bg-card px-2 py-0.5 text-muted-foreground inline-flex items-center gap-1">
												<RpgMap className="h-2.5 w-2.5 text-muted-foreground" />
												<span className="truncate max-w-[100px]">
													{npc.location}
												</span>
											</span>
										)}
									</div>
								</div>

								{npc.motivations && (
									<p className="mt-2.5 text-[11px] leading-snug text-muted-foreground/90 line-clamp-2 italic border-t border-border/30 pt-2">
										"{npc.motivations}"
									</p>
								)}
							</div>
						);
					})}
				</div>
			) : (
				<div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 p-6 text-center bg-background/30 suave:border-transparent suave:bg-transparent suave:py-4">
					<div className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground/5 text-muted-foreground mb-2 suave:hidden">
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
