import { Link } from "@tanstack/react-router";
import {
	ArrowUpRight,
	Footprints,
	Heart,
	Plus,
	Shield,
	Zap,
} from "lucide-react";
import { useCombatSummaries } from "@/components/character-sheet/use-linked-items";
import { RpgHero, RpgParty } from "@/components/icons/rpg-icons";
import {
	CARD_IGNORES_AVATAR_HOVER,
	EntityImageViewer,
} from "@/components/images/entity-image-viewer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { speedUnitOf } from "@/core/rules";
import { isOpenSeat } from "@/lib/hero-seats";
import { ordemInitiativeText } from "@/lib/ordem/skills";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";
import { formatModifier } from "@/lib/store/helpers";
import type { Character } from "@/lib/store/types";
import { SYSTEM_CONFIG } from "@/lib/systems";
import { cn } from "@/lib/utils";
import { useCampaignMasterId } from "./dashboard-hero-seats";
import { DashboardSectionUnavailable } from "./dashboard-load-error";
import {
	DashboardSectionHeaderSkeleton,
	DashboardSkeletonGroup,
} from "./dashboard-skeleton";

const SKELETON_CARDS_4 = ["a", "b", "c", "d"] as const;

interface DashboardPartyRosterProps {
	characters: Character[];
	isViewer: boolean;
	isLoading?: boolean;
	/** Falha global da carga: estado neutro, sem vazio, CTA ou contagem. */
	isUnavailable?: boolean;
}

/** O mestre deixa a ficha dele à espera de um jogador, ou fecha a vaga. */
function SeatToggle({ character }: { character: Character }) {
	const open = character.seat === "open";
	return (
		<button
			type="button"
			aria-pressed={open}
			onClick={() =>
				void useRPGStore
					.getState()
					.updateCharacter(character.id, { seat: open ? undefined : "open" })
			}
			className="relative z-10 inline-flex min-h-[44px] shrink-0 items-center rounded-md px-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
		>
			{open ? "Fechar vaga" : "Abrir vaga"}
		</button>
	);
}

export function DashboardPartyRoster({
	characters,
	isViewer,
	isLoading,
	isUnavailable,
}: DashboardPartyRosterProps) {
	const masterId = useCampaignMasterId();
	// Só o mestre abre e fecha vagas.
	const canManageSeats = useActiveCampaignRole() === "owner";
	// CA, iniciativa e deslocamento com os itens equipados, igual à ficha.
	const combat = useCombatSummaries(characters);
	if (isUnavailable) {
		return (
			<DashboardSectionUnavailable
				title="Grupo de Aventureiros"
				icon={<RpgParty className="h-4 w-4" />}
			/>
		);
	}

	if (isLoading) {
		return (
			<div
				data-dash-section="party-roster"
				className="@container rounded-2xl border border-border/70 bg-card p-4 sm:p-6 shadow-sm"
			>
				<DashboardSectionHeaderSkeleton
					icon={<RpgParty className="h-4 w-4" />}
					iconClassName="border-border bg-foreground/5 text-muted-foreground"
					title="Grupo de Aventureiros"
				/>
				<DashboardSkeletonGroup className="mt-4 grid grid-cols-1 gap-3 @min-[34rem]:grid-cols-2">
					{SKELETON_CARDS_4.map((key) => (
						<Skeleton key={key} className="h-[150px] w-full rounded-xl" />
					))}
				</DashboardSkeletonGroup>
			</div>
		);
	}

	const displayCharacters = characters.slice(0, 4);

	return (
		<div
			data-dash-section="party-roster"
			className="@container rounded-2xl border border-border/70 bg-card p-4 sm:p-6 shadow-sm transition-all hover:border-border"
		>
			{/* Section Header */}
			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
				<div className="flex items-center gap-2.5">
					<div className="dashboard-heading-icon flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-foreground/5 text-muted-foreground">
						<RpgParty className="h-4 w-4" />
					</div>
					<div>
						<h2 className="dashboard-heading text-sm font-bold uppercase tracking-wider text-foreground">
							Grupo de Aventureiros
						</h2>
					</div>
				</div>

				<div className="flex items-center gap-2 select-none">
					<span className="dashboard-count-label shrink-0 whitespace-nowrap rounded-full border border-border bg-foreground/5 px-2.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground tabular-nums">
						{characters.length} Herói{characters.length === 1 ? "" : "s"}
					</span>
					<Link
						to="/characters"
						className="text-[11px] font-semibold text-muted-foreground hover:text-primary transition-colors inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
					>
						Ver todos
						<ArrowUpRight className="h-3 w-3" />
					</Link>
				</div>
			</div>

			{/* Character Roster Cards */}
			{characters.length > 0 ? (
				<div className="mt-4 space-y-3">
					<div className="grid grid-cols-1 @min-[34rem]:grid-cols-2 gap-3">
						{displayCharacters.map((char) => {
							const speed = combat.get(char.id)?.speed ?? char.speed;
							const currentHp =
								typeof char.health === "number" ? char.health : 10;
							const maxHp =
								typeof char.healthMax === "number" && char.healthMax > 0
									? char.healthMax
									: 10;
							const hpPercent = Math.min(
								100,
								Math.max(0, Math.round((currentHp / maxHp) * 100)),
							);
							const isLowHp = hpPercent <= 30;

							return (
								<div
									key={char.id}
									className={cn(
										"group t-hover-lift relative flex flex-col justify-between rounded-xl border border-border/60 bg-background/40 p-3.5 hover:border-primary/40 hover:bg-background/60",
										CARD_IGNORES_AVATAR_HOVER,
									)}
								>
									<div>
										<div className="flex items-start gap-3">
											<div
												className={cn(
													"relative shrink-0",
													char.imageUrl && "z-10",
												)}
											>
												<div className="h-10 w-10 overflow-hidden rounded-xl border border-border/70 bg-card">
													{char.imageUrl ? (
														<img
															src={char.imageUrl}
															alt={char.characterName}
															className="h-full w-full object-cover"
														/>
													) : (
														<div className="flex h-full w-full items-center justify-center font-bold text-muted-foreground text-xs select-none group-hover:text-primary transition-colors">
															{char.characterName?.charAt(0) || "?"}
														</div>
													)}
												</div>
												<EntityImageViewer
													variant="avatar"
													src={char.imageUrl}
													name={char.characterName ?? ""}
													className="rounded-xl"
												/>
											</div>

											<div className="min-w-0 flex-1">
												<div className="flex items-start justify-between gap-1">
													<span className="min-w-0 text-sm font-bold leading-snug text-foreground [overflow-wrap:anywhere]">
														{char.characterName || "Sem nome"}
													</span>
													<span className="rounded-md border border-border/60 bg-card px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground shrink-0 select-none">
														Nv. {char.level || 1}
													</span>
												</div>
												<p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
													{char.class || "Aventureiro"} • {char.race || "Comum"}
												</p>
												{isOpenSeat(char, masterId) && (
													<span className="mt-1 inline-flex rounded-full border border-border bg-foreground/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
														Vaga aberta
													</span>
												)}
												{char.playerName && (
													<p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
														Jogador: {char.playerName}
													</p>
												)}
											</div>
										</div>

										{/* HP Bar */}
										<div className="mt-3">
											<div className="flex items-center justify-between text-[10px] font-semibold mb-1 select-none">
												<span className="flex items-center gap-1 text-muted-foreground">
													<Heart className="h-3 w-3 text-muted-foreground" />
													PV
												</span>
												<span
													className={cn(
														"font-mono font-bold tabular-nums",
														isLowHp ? "text-rose-400" : "text-muted-foreground",
													)}
												>
													{currentHp} / {maxHp}
												</span>
											</div>
											<div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/40">
												<div
													className={cn(
														"h-full transition-all duration-300",
														isLowHp ? "bg-rose-500" : "bg-foreground/60",
													)}
													style={{ width: `${hpPercent}%` }}
												/>
											</div>
										</div>
									</div>

									{/* Quick Vital Badges - CA, Inic, Desl */}
									<div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-2 text-[11px] select-none">
										<div className="flex flex-wrap items-center gap-2.5">
											<span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
												<Shield className="h-3 w-3 text-muted-foreground suave:text-muted-foreground" />
												CA:{" "}
												<strong className="text-foreground tabular-nums">
													{combat.get(char.id)?.armorClass ||
														char.armorClass ||
														10}
												</strong>
											</span>
											<span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
												<Zap className="h-3 w-3 text-muted-foreground suave:text-muted-foreground" />
												Inic:{" "}
												<strong className="text-foreground font-mono tabular-nums">
													{ordemInitiativeText(char) ??
														formatModifier(
															combat.get(char.id)?.initiative ??
																(typeof char.initiative === "number"
																	? char.initiative
																	: 0),
														)}
												</strong>
											</span>
											{typeof speed === "number" && Number.isFinite(speed) && (
												<span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
													<Footprints className="h-3 w-3 text-muted-foreground suave:text-muted-foreground" />
													<strong className="text-foreground tabular-nums">
														<span className="sr-only">Deslocamento </span>
														{speed}{" "}
														{speedUnitOf(
															char,
															SYSTEM_CONFIG[char.system]?.speedUnit ?? "m",
														)}
													</strong>
												</span>
											)}
										</div>

										{canManageSeats && char.createdBy === masterId && (
											<SeatToggle character={char} />
										)}
										<Link
											to="/sheets/$characterId"
											params={{ characterId: char.id }}
											aria-label={`Abrir ficha de ${char.characterName || "Sem nome"}`}
											className="shrink-0 text-xs font-semibold text-muted-foreground inline-flex items-center gap-0.5 after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
										>
											Ficha
											<ArrowUpRight className="t-arrow-reveal h-3 w-3" />
										</Link>
									</div>
								</div>
							);
						})}
					</div>

					{characters.length > 4 && (
						<div className="pt-1 text-center">
							<Link
								to="/characters"
								className="text-xs font-semibold text-foreground hover:underline inline-flex items-center gap-1"
							>
								+ {characters.length - 4} outro
								{characters.length - 4 === 1 ? "" : "s"} herói
								{characters.length - 4 === 1 ? "" : "s"} no grupo
								<ArrowUpRight className="h-3 w-3" />
							</Link>
						</div>
					)}
				</div>
			) : (
				<div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 p-6 text-center bg-background/30 suave:border-transparent suave:bg-transparent suave:py-4">
					<div className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground/5 text-muted-foreground mb-2 suave:hidden">
						<RpgHero className="h-5 w-5" />
					</div>
					<p className="text-sm font-bold text-foreground">
						Nenhum personagem cadastrado
					</p>
					<p className="mt-1 max-w-xs text-xs text-muted-foreground">
						{isViewer
							? "Só o mestre e o co-mestre criam fichas nesta campanha. Peça a sua a eles e ela aparece aqui."
							: "Crie as fichas dos jogadores da mesa para monitorar pontos de vida, estatísticas e recursos."}
					</p>
					{!isViewer && (
						<Link to="/sheets/new" className="mt-3">
							<Button size="sm" className="gap-1.5 text-xs text-white">
								<Plus className="h-3.5 w-3.5" />
								Criar Primeira Ficha
							</Button>
						</Link>
					)}
				</div>
			)}
		</div>
	);
}
