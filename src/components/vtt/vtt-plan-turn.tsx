import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { turnText } from "@/lib/vtt/battle-log";
import { nextTurn, playerTurnView, visibleCombatants } from "@/lib/vtt/combat";
import {
	selectOrderedCombatants,
	useCombatStore,
} from "@/lib/vtt/combat-store";
import { fallenKind } from "@/lib/vtt/fallen";
import type { VTTCharacterOwner } from "@/lib/vtt/permissions";
import { openRightPanel } from "@/lib/vtt/right-panel";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { FallenNote } from "./fallen-note";
import { InitiativePortrait } from "./initiative-portrait";
import { usePlayerTurn } from "./use-player-turn";
import { MasterTurnControls } from "./vtt-initiative-strip";

/**
 * De quem é a vez, na planta, para a mesa inteira. A vista 3D já tem a faixa de
 * retratos; aqui a mesma informação cabe numa linha: quem joga, a rodada e quem
 * vem depois. Combatente fora da visão do jogador aparece como "Vez do mestre".
 */
export function VTTPlanTurn({
	scene,
	tokens,
	visibleIds,
	stamp,
	userId,
	characterOwners,
	onLocate,
}: {
	scene: Pick<VTTScene, "id" | "isActive">;
	tokens: readonly VTTToken[];
	visibleIds: ReadonlySet<string>;
	stamp: string;
	userId?: string;
	characterOwners: readonly VTTCharacterOwner[];
	onLocate: (token: VTTToken) => void;
}) {
	const panelOpen = useCombatStore((state) => state.panelOpen);
	const ready = useCombatStore(
		(state) => state.status === "ready" && state.sceneId === scene.id,
	);
	const round = useCombatStore((state) => state.round);
	const turnId = useCombatStore((state) => state.turnId);
	const combatId = useCombatStore((state) => state.combatId);
	const skipDefeated = useCombatStore((state) => state.skipDefeated);
	const ordered = useCombatStore(selectOrderedCombatants);
	const isGM = useVTTStore((state) => state.isGM);
	const isCoGM = useVTTStore((state) => state.isCoGM);
	const byId = useMemo(
		() => new Map(tokens.map((token) => [token.id, token])),
		[tokens],
	);
	const turn = { round, turnId };
	const view = playerTurnView(turn, ordered, visibleIds);
	const token = view.kind === "turn" ? byId.get(view.tokenId) : undefined;
	const playerTurn = usePlayerTurn({
		enabled: !isGM && !isCoGM && Boolean(scene.isActive),
		sceneId: scene.id,
		combatId,
		round,
		turnId,
		currentTurnToken: token,
		userId,
		characterOwners,
	});
	if (!ready || round === null || panelOpen) return null;

	const fallenOf = (item: VTTToken | undefined) =>
		item && fallenKind(item, stamp);
	// "Depois" só anda entre quem esta pessoa vê, como a faixa da vista 3D.
	const visible = visibleCombatants(ordered, visibleIds);
	const after =
		view.kind === "turn" && visible.length > 1
			? nextTurn(turn, visible, (row) =>
					Boolean(
						skipDefeated && fallenOf(byId.get(row.tokenId)) === "defeated",
					),
				)
			: null;
	const nextRow = visible.find(({ id }) => id === after?.turnId);
	const next =
		nextRow && nextRow.id !== turnId ? byId.get(nextRow.tokenId) : undefined;
	const fallen = fallenOf(token);
	// O banco passa pelo derrotado e a mesa do mestre segue adiante: para quem
	// joga, quem importa é quem vem agora.
	const passing = !isGM && skipDefeated && fallen === "defeated";
	const title = playerTurn
		? "Sua vez"
		: passing
			? next
				? `A seguir: ${next.name}`
				: "Passando a vez"
			: turnText(token?.name ?? null);
	const body = (
		<>
			{token && !passing && (
				<span className="hidden shrink-0 sm:contents">
					<InitiativePortrait token={token} name={token.name} isGM={isGM} />
				</span>
			)}
			<span className="min-w-0" aria-live="polite" aria-atomic="true">
				<span
					className={cn(
						"block truncate text-sm leading-5 font-semibold",
						playerTurn ? "text-primary" : "text-foreground",
					)}
				>
					{title}
					{token && fallen && !passing && (
						<FallenNote token={token} kind={fallen} className="ml-1.5" />
					)}
				</span>
				<span className="block truncate text-xs leading-4 text-muted-foreground tabular-nums">
					Rodada {round}
					{next && !passing && ` · depois ${next.name}`}
				</span>
			</span>
		</>
	);
	return (
		<section
			aria-label="Vez na planta"
			data-vtt-plan-turn=""
			className={cn(
				"absolute top-32 right-3 left-[4.75rem] z-20 mx-auto flex w-fit max-w-[calc(100%-5.5rem)] items-center gap-1 rounded-2xl border bg-card/95 p-1 shadow-lg backdrop-blur-md transition-colors duration-200 select-none sm:left-3 sm:max-w-lg motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150",
				playerTurn ? "border-primary/55" : "border-border/70",
			)}
		>
			{token && !passing ? (
				<Button
					type="button"
					size="touch"
					variant="ghost"
					className="h-auto min-h-[44px] min-w-0 shrink justify-start gap-2 px-2 py-0.5 text-left"
					onClick={() => onLocate(token)}
					aria-label={`Localizar ${token.name} na planta`}
					aria-description={`${title}, rodada ${round}`}
					title={`Localizar ${token.name} na planta`}
				>
					{body}
				</Button>
			) : (
				<div className="flex min-h-[44px] min-w-0 items-center gap-2 px-3">
					{body}
				</div>
			)}
			{playerTurn && (
				<Button
					type="button"
					size="touch"
					className="shrink-0 px-3"
					disabled={playerTurn.pending}
					onClick={playerTurn.finish}
				>
					{playerTurn.pending ? "Encerrando…" : "Encerrar turno"}
				</Button>
			)}
			{isGM && (
				<MasterTurnControls
					round={round}
					tokenId={token?.id ?? null}
					combatants={ordered}
					byId={byId}
				/>
			)}
			{!playerTurn && !isGM && (
				<Button
					type="button"
					size="touch"
					variant="secondary"
					className="shrink-0 px-3"
					onClick={() => openRightPanel("combat")}
				>
					Ordem
				</Button>
			)}
		</section>
	);
}
