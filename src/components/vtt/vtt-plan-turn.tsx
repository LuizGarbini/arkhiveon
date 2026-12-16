import { LocateFixed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCombatStore } from "@/lib/vtt/combat-store";
import type { VTTCharacterOwner } from "@/lib/vtt/permissions";
import { openRightPanel } from "@/lib/vtt/right-panel";
import type { VTTToken } from "@/lib/vtt/types";
import { InitiativePortrait } from "./initiative-portrait";
import { ownsPlayableToken } from "./use-player-turn";

export function VTTPlanTurn({
	token,
	sceneId,
	round,
	userId,
	characterOwners,
	onLocate,
}: {
	token: VTTToken;
	sceneId: string;
	round: number;
	userId?: string;
	characterOwners: readonly VTTCharacterOwner[];
	onLocate: () => void;
}) {
	const open = useCombatStore((state) => state.panelOpen);
	if (open || !ownsPlayableToken(token, sceneId, userId, characterOwners))
		return null;
	return (
		<section
			aria-label="Seu turno na planta"
			className="absolute top-32 right-3 left-[4.75rem] z-20 mx-auto flex w-fit max-w-[calc(100%-6rem)] items-center gap-1 rounded-2xl border border-primary/40 bg-card/95 p-1 shadow-lg backdrop-blur-md select-none sm:left-3 sm:max-w-sm motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
		>
			<Button
				type="button"
				size="touch"
				variant="ghost"
				className="min-w-0 shrink gap-1 px-1 text-left sm:gap-2 sm:px-2"
				onClick={onLocate}
				aria-label={`Localizar ${token.name} na planta`}
				aria-description={`Sua vez na rodada ${round}`}
				title={`Localizar ${token.name} na planta`}
			>
				<span className="hidden sm:contents">
					<InitiativePortrait token={token} name={token.name} isGM={false} />
				</span>
				<span className="min-w-0" aria-live="polite" aria-atomic="true">
					<span className="block truncate text-xs font-semibold text-primary tabular-nums">
						Sua vez · Rodada {round}
					</span>
					<span className="block truncate text-sm text-foreground">
						{token.name}
					</span>
				</span>
				<LocateFixed
					aria-hidden="true"
					className="shrink-0 text-muted-foreground"
				/>
			</Button>
			<Button
				type="button"
				size="touch"
				variant="secondary"
				className="shrink-0 px-2"
				onClick={() => openRightPanel("combat")}
			>
				Combate
			</Button>
		</section>
	);
}
