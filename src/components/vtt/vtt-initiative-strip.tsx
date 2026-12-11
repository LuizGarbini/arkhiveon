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
	disableSelection = false,
}: {
	round: number;
	tokenId: string | null;
	combatants: readonly Combatant[];
	tokens: readonly StudioToken[];
	isGM: boolean;
	onSelect: (id: string) => void;
	disableSelection?: boolean;
}) {
	const busy = useCombatStore((state) => state.busy);
	const byId = new Map(tokens.map((token) => [token.id, token]));
	const rows = visibleCombatants(combatants, new Set(byId.keys()));
	const active = tokenId ? byId.get(tokenId) : null;

	return (
		<section
			aria-label="Iniciativa no tabuleiro"
			className="absolute inset-x-3 top-32 z-20 mx-auto flex w-fit max-w-[min(44rem,calc(100%-1.5rem))] min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border/70 bg-card/95 p-2 shadow-lg backdrop-blur-md sm:flex-nowrap"
		>
			<div className="min-w-0 max-w-full px-1 sm:max-w-48">
				<p className="text-xs tabular-nums text-muted-foreground">
					Rodada {round}
				</p>
				<p aria-live="polite" className="truncate text-sm font-semibold">
					{active ? `Vez de ${active.name}` : "Vez do mestre"}
				</p>
			</div>
			<ol className="order-last flex min-w-0 max-w-full flex-1 basis-full gap-1 overflow-x-auto overscroll-contain sm:order-none sm:basis-auto">
				{rows.map((row) => {
					const token = byId.get(row.tokenId);
					if (!token) return null;
					const current = token.id === tokenId;
					return (
						<li
							key={row.id}
							className="shrink-0"
							aria-current={current ? "step" : undefined}
						>
							<Button
								type="button"
								size="icon-touch"
								variant={current ? "outline" : "ghost"}
								aria-label={`${token.name}${row.initiative !== null ? `, iniciativa ${row.initiative}` : ""}`}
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
			{isGM && (
				<Button
					className="ml-auto shrink-0"
					type="button"
					variant="secondary"
					size="touch"
					disabled={busy}
					onClick={() => void useCombatStore.getState().next()}
				>
					Próximo turno
				</Button>
			)}
		</section>
	);
}
