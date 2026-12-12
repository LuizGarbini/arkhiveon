import { MapPin } from "lucide-react";
import { useEffect, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import { type Combatant, visibleCombatants } from "@/lib/vtt/combat";
import { useCombatStore } from "@/lib/vtt/combat-store";

export function VTTInitiativeStrip({
	round,
	tokenId,
	combatants,
	tokens,
	isGM,
	onSelect,
	onLocate,
	followTurns,
	onToggleFollow,
	disableSelection = false,
	playerTurn,
}: {
	round: number;
	tokenId: string | null;
	combatants: readonly Combatant[];
	tokens: readonly StudioToken[];
	isGM: boolean;
	onSelect: (id: string) => void;
	onLocate: (id: string) => void;
	followTurns: boolean;
	onToggleFollow: () => void;
	disableSelection?: boolean;
	playerTurn?: { pending: boolean; finish: () => void };
}) {
	const busy = useCombatStore((state) => state.busy);
	const byId = new Map(tokens.map((token) => [token.id, token]));
	const rows = visibleCombatants(combatants, new Set(byId.keys()));
	const active = tokenId ? byId.get(tokenId) : null;
	const activeIndex = rows.findIndex((row) => row.tokenId === tokenId);
	const strip = useRef<HTMLOListElement>(null);
	const activePortrait = useRef<HTMLLIElement>(null);
	useEffect(() => {
		const list = strip.current;
		const portrait = activePortrait.current;
		if (!list || !portrait || !tokenId || activeIndex < 0) return;
		const row = portrait.getBoundingClientRect();
		const viewport = list.getBoundingClientRect();
		if (row.left >= viewport.left && row.right <= viewport.right) return;
		const delta =
			row.left < viewport.left
				? row.left - viewport.left
				: row.right - viewport.right;
		list.scrollBy({
			left: delta,
			behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
				? "instant"
				: "smooth",
		});
	}, [tokenId, activeIndex]);

	return (
		<section
			aria-label="Iniciativa no tabuleiro"
			className="absolute inset-x-3 top-32 z-20 mx-auto flex w-fit max-w-[min(36rem,calc(100%-1.5rem))] min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border/70 bg-card/95 p-2 shadow-lg backdrop-blur-md"
		>
			<div className="flex min-w-0 max-w-full flex-1 flex-wrap items-center gap-x-4 gap-y-2">
				<div className="min-w-0 flex-1 basis-28 px-1">
					<p className="text-xs tabular-nums text-muted-foreground">
						Rodada {round}
					</p>
					<div aria-live="polite" className="min-w-0 text-sm font-semibold">
						{active && !disableSelection ? (
							<Button
								type="button"
								size="touch"
								variant="ghost"
								className="-ms-2 max-w-full justify-start gap-1.5 px-2"
								aria-label={`Vez de ${active.name}. Localizar no mapa`}
								title="Localizar no mapa"
								onClick={() => onLocate(active.id)}
							>
								<MapPin className="size-3.5 shrink-0 text-primary" />
								<span className="truncate">Vez de {active.name}</span>
							</Button>
						) : (
							<p className="truncate py-3">
								{active ? `Vez de ${active.name}` : "Vez do mestre"}
							</p>
						)}
					</div>
				</div>
				{(!disableSelection || isGM) && (
					<div className="ms-auto flex max-w-full flex-wrap items-center justify-end gap-2">
						{!disableSelection && (
							<Button
								type="button"
								size="touch"
								variant="outline"
								aria-pressed={followTurns}
								className="aria-pressed:border-primary/65 aria-pressed:bg-primary/15 aria-pressed:text-primary dark:aria-pressed:border-primary/65 dark:aria-pressed:bg-primary/15"
								onClick={onToggleFollow}
							>
								Seguir turnos
							</Button>
						)}
						{playerTurn && (
							<Button
								type="button"
								size="touch"
								disabled={playerTurn.pending}
								onClick={playerTurn.finish}
							>
								{playerTurn.pending ? "Encerrando…" : "Encerrar meu turno"}
							</Button>
						)}
						{isGM && (
							<Button
								type="button"
								variant="secondary"
								size="touch"
								disabled={busy}
								onClick={() => void useCombatStore.getState().next()}
							>
								Próximo turno
							</Button>
						)}
					</div>
				)}
			</div>
			{rows.length > 0 && (
				<ol
					ref={strip}
					className="flex min-w-0 max-w-full basis-full gap-1 overflow-x-auto overscroll-contain"
				>
					{rows.map((row) => {
						const token = byId.get(row.tokenId);
						if (!token) return null;
						const current = token.id === tokenId;
						return (
							<li
								key={row.id}
								ref={current ? activePortrait : undefined}
								className="shrink-0"
								aria-current={current ? "step" : undefined}
							>
								<Button
									type="button"
									size="icon-touch"
									variant={current ? "outline" : "ghost"}
									aria-label={`Enquadrar ${token.name}${row.initiative !== null ? `, iniciativa ${row.initiative}` : ""}`}
									title={token.name}
									disabled={disableSelection}
									onClick={() => onSelect(token.id)}
								>
									<Avatar aria-hidden="true" className="size-7">
										{token.portrait && (
											<AvatarImage src={token.portrait} alt="" />
										)}
										<AvatarFallback className="text-[10px]">
											{token.name.slice(0, 2).toLocaleUpperCase("pt-BR")}
										</AvatarFallback>
									</Avatar>
								</Button>
							</li>
						);
					})}
				</ol>
			)}
		</section>
	);
}
