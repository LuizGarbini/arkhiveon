import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Plus } from "lucide-react";
import { useMemo } from "react";
import { RpgChest } from "@/components/icons/rpg-icons";
import {
	CARD_IGNORES_AVATAR_HOVER,
	EntityImageViewer,
} from "@/components/images/entity-image-viewer";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { resolveItemImageUrl } from "@/lib/character-images";
import { useActiveCampaignRole, useImageAssetLookup } from "@/lib/store";
import type { Item } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { DashboardSectionUnavailable } from "./dashboard-load-error";
import {
	DashboardSectionHeaderSkeleton,
	DashboardSkeletonGroup,
} from "./dashboard-skeleton";

const SKELETON_CARDS_2 = ["a", "b"] as const;

interface DashboardQuickVaultProps {
	items: Item[];
	isViewer: boolean;
	isLoading?: boolean;
	/** Falha global da carga: estado neutro, sem vazio, CTA ou contagem. */
	isUnavailable?: boolean;
}

export function DashboardQuickVault({
	items,
	isViewer,
	isLoading,
	isUnavailable,
}: DashboardQuickVaultProps) {
	const imageAssetLookup = useImageAssetLookup();
	const activeCampaignRole = useActiveCampaignRole();
	const highlightedItems = useMemo(() => {
		// Prioritize attuned, equipped, or rare items
		const attunedOrEquipped = items.filter(
			(i) =>
				i.requiresAttunement ||
				i.equipped ||
				i.rarity === "legendary" ||
				i.rarity === "artifact",
		);
		return (attunedOrEquipped.length > 0 ? attunedOrEquipped : items).slice(
			0,
			2,
		);
	}, [items]);

	if (isUnavailable) {
		return (
			<DashboardSectionUnavailable
				title="Itens & Tesouros Relevantes"
				icon={<RpgChest className="h-4 w-4" />}
			/>
		);
	}

	if (isLoading) {
		return (
			<div
				data-dash-section="quick-vault"
				className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm"
			>
				<DashboardSectionHeaderSkeleton
					icon={<RpgChest className="h-4 w-4" />}
					iconClassName="border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
					actionClassName="w-20"
					title="Itens & Tesouros Relevantes"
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
			data-dash-section="quick-vault"
			className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm transition-all hover:border-border"
		>
			{/* Section Header */}
			<div className="flex flex-wrap items-center justify-between gap-3 mb-1">
				<div className="flex items-center gap-2.5">
					<div className="dashboard-heading-icon flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
						<RpgChest className="h-4 w-4" />
					</div>
					<div>
						<h2 className="dashboard-heading text-sm font-bold uppercase tracking-wider text-foreground">
							Acervo da mesa
						</h2>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2 select-none">
					<Link
						to="/items"
						className="min-h-[44px] text-sm font-medium text-muted-foreground hover:text-primary transition-colors inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
					>
						Ver todos ({items.length})
						<ArrowUpRight className="h-3 w-3" />
					</Link>
				</div>
			</div>

			{/* Items Content */}
			{highlightedItems.length > 0 ? (
				<div className="mt-2 divide-y divide-border">
					{highlightedItems.map((item) => {
						return (
							<div
								key={item.id}
								className={cn(
									"group t-hover-lift panel-row relative [overflow-wrap:anywhere]",
									CARD_IGNORES_AVATAR_HOVER,
								)}
							>
								<div className="flex items-center gap-3">
									<div className="relative shrink-0 has-[[data-avatar-viewer]]:z-10">
										<div className="size-[44px] overflow-hidden rounded-lg border border-border/70 bg-card">
											{item.imageUrl ? (
												<img
													src={item.imageUrl}
													alt={item.name}
													className="h-full w-full object-cover"
												/>
											) : (
												<div className="flex h-full w-full items-center justify-center font-bold text-muted-foreground text-xs">
													<RpgChest className="h-4 w-4" />
												</div>
											)}
										</div>
										<EntityImageViewer
											variant="avatar"
											src={resolveItemImageUrl(
												item,
												imageAssetLookup,
												activeCampaignRole,
											)}
											name={item.name ?? ""}
											className="rounded-lg"
										/>
									</div>

									<div className="min-w-0 flex-1">
										<div className="flex items-center justify-between gap-1">
											<Link
												to="/items/$itemId"
												params={{ itemId: item.id }}
												search={{ edit: false }}
												className="font-bold text-sm text-foreground [overflow-wrap:anywhere] hover:text-primary transition-colors after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
											>
												{item.name}
											</Link>
										</div>
										<p className="panel-details">
											<span>{item.type || "Item"}</span>
											{item.owner && <span>{item.owner}</span>}
											{item.rarity && <span>{item.rarity}</span>}
											{item.equipped && <span>Equipado</span>}
											{item.requiresAttunement && (
												<span>
													{item.attunedTo
														? `Sintonizado: ${item.attunedTo}`
														: "Requer sintonização"}
												</span>
											)}
										</p>
									</div>
								</div>
							</div>
						);
					})}
				</div>
			) : (
				<div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 p-6 text-center bg-background/30 suave:border-transparent suave:bg-transparent suave:py-4">
					<div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 mb-2 suave:hidden">
						<RpgChest className="h-5 w-5" />
					</div>
					<p className="text-sm font-bold text-foreground">
						Nenhum item cadastrado
					</p>
					<p className="mt-1 max-w-xs text-xs text-muted-foreground">
						Organize tesouros, armas mágicas e artefatos conquistados pelo
						grupo.
					</p>
					{!isViewer && (
						<Link to="/items" className="mt-3">
							<Button size="sm" variant="outline" className="gap-1.5 text-xs">
								<Plus className="h-3.5 w-3.5" />
								Adicionar Item
							</Button>
						</Link>
					)}
				</div>
			)}
		</div>
	);
}
