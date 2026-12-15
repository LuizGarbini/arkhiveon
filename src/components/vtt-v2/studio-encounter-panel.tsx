import { DoorOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AreaEffectPicker } from "@/components/vtt/area-effect-picker";
import type { AreaEffect, AreaFootprint } from "@/lib/vtt/area-impact";
import type { WallPoint } from "@/lib/vtt/walls";
import { aimStatusLabels } from "./studio-aim-status";
import {
	ENCOUNTER_ACTIONS,
	ENCOUNTER_SPEED,
	type encounterAimMarkers,
	type previewEncounterAction,
	type StudioCombatAction,
	type StudioEncounter,
} from "./studio-encounter";
import type { StudioTableScene } from "./studio-table-model";

export type StudioTarget = { point: WallPoint; tokenId?: string };
export type StudioBoardCue = {
	point: WallPoint;
	radius: number;
	kind: "preview" | "invalid" | StudioCombatAction;
	key?: number;
	footprint?: AreaFootprint;
	effect?: AreaEffect;
};

function HpChange({ from, to }: { from: number; to: number }) {
	return (
		<span className="block basis-full text-right font-semibold tabular-nums text-foreground">
			{from} → {to} PV
		</span>
	);
}

export function StudioEncounterPanel({
	encounter,
	scene,
	action,
	effect,
	onEffect,
	busy,
	preview,
	aimMarkers,
	approachCosts,
	target,
	approach,
	onTarget,
	onAction,
	onConfirm,
	onAdvance,
	onOpenDoor,
	onReset,
}: {
	encounter: StudioEncounter;
	scene: StudioTableScene;
	action: StudioCombatAction | null;
	busy: boolean;
	effect: AreaEffect;
	onEffect: (effect: AreaEffect) => void;
	aimMarkers?: ReturnType<typeof encounterAimMarkers>;
	approachCosts?: ReadonlyMap<string, number>;
	preview: ReturnType<typeof previewEncounterAction> | null;
	target: StudioTarget | null;
	approach: { cost: number; onMove: () => void } | null;
	onTarget: (id: string) => void;
	onAction: (action: StudioCombatAction | null) => void;
	onConfirm: () => void;
	onAdvance: () => void;
	onOpenDoor: (id: string) => void;
	onReset: () => void;
}) {
	const current = encounter.actors.find(({ id }) => id === encounter.turnId);
	const name = (id: string) =>
		scene.tokens.find((token) => token.id === id)?.name ?? id;
	const last = encounter.lastAction;
	const opponent =
		last && last.action !== "flare"
			? encounter.actors.find((actor) => actor.id === last.targetIds[0])
			: undefined;
	const ended = encounter.outcome !== "active";
	const playerTurn = !ended && current?.side === "party";
	const candidates = encounter.actors.filter(
		(actor) => actor.hp > 0 && (action === "flare" || actor.side === "enemy"),
	);
	const affectsParty = preview?.affected.some((id) =>
		encounter.actors.some((actor) => actor.id === id && actor.side === "party"),
	);

	return (
		<section
			aria-label="Combate da mesa de teste"
			className="space-y-3 rounded-xl border border-border/70 bg-card-elevated p-3 sm:p-4"
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h3 className="font-semibold">
						{scene.theme === "tavern"
							? "Encontro na estalagem"
							: "Encontro na cripta"}
					</h3>
					<p className="text-xs text-muted-foreground">
						Rodada {encounter.round} · Mesa de teste
					</p>
				</div>
				<Button type="button" size="touch" variant="ghost" onClick={onReset}>
					Reiniciar
				</Button>
			</div>
			<ol className="divide-y divide-border/65">
				{encounter.actors.map((actor) => (
					<li
						key={actor.id}
						aria-current={actor.id === encounter.turnId ? "step" : undefined}
						className="flex min-w-0 items-center justify-between gap-2 py-2 text-sm aria-[current=step]:font-semibold aria-[current=step]:text-primary"
					>
						<span className="min-w-0 break-words">
							{actor.initiative} · {name(actor.id)}
						</span>
						<span className="shrink-0 text-xs tabular-nums text-muted-foreground">
							{actor.hp}/{actor.maxHp} PV
						</span>
					</li>
				))}
			</ol>
			<div aria-live="polite" className="space-y-1 text-sm">
				<p className="font-semibold">
					{encounter.outcome === "victory"
						? "Vitória"
						: encounter.outcome === "defeat"
							? "O grupo foi derrotado"
							: current
								? `Turno de ${name(current.id)}`
								: "Fim do combate"}
				</p>
				{playerTurn && (
					<p className="text-xs tabular-nums text-muted-foreground">
						{Math.max(0, ENCOUNTER_SPEED - encounter.moved).toLocaleString(
							"pt-BR",
							{ maximumFractionDigits: 1 },
						)}{" "}
						casas disponíveis ·{" "}
						{encounter.actionUsed ? "Ação usada" : "1 ação disponível"}
					</p>
				)}
				{last?.action === "flare" ? (
					<div className="space-y-1 text-xs tabular-nums">
						<p className="font-medium">
							Explosão arcana ·{" "}
							{last.rolls.length
								? `${last.rolls[0].total} de dano · CD ${ENCOUNTER_ACTIONS.flare.saveDC}`
								: "Nenhum alvo atingido"}
						</p>
						{last.damage.map(({ targetId, amount }, index) => {
							const total = last.rolls[index + 1].total;
							return (
								<p
									key={targetId}
									className="flex flex-wrap justify-between gap-x-2 text-muted-foreground"
								>
									<span className="min-w-0 break-words">
										{name(targetId)} · {total} ·{" "}
										{total >= ENCOUNTER_ACTIONS.flare.saveDC
											? "Resistiu"
											: "Falhou"}
									</span>
									<span className="ml-auto shrink-0 text-foreground">
										{amount} de dano
									</span>
									{last.hp[targetId] && <HpChange {...last.hp[targetId]} />}
								</p>
							);
						})}
					</div>
				) : (
					last &&
					opponent && (
						<div className="space-y-1 text-xs tabular-nums">
							<p className="font-medium">
								{ENCOUNTER_ACTIONS[last.action].label} · {last.rolls[0].total}{" "}
								contra CA {opponent.armorClass}
								{last.rolls[0].values[0] === 20 && " · Crítico"}
							</p>
							<p className="text-muted-foreground">
								{last.damage
									.map(({ targetId, amount }) =>
										amount
											? `${name(targetId)} sofreu ${amount} de dano`
											: `${name(targetId)} escapou do ataque`,
									)
									.join(" · ")}
							</p>
							{last.damage.map(
								({ targetId, amount }) =>
									amount > 0 &&
									last.hp[targetId] && (
										<HpChange key={targetId} {...last.hp[targetId]} />
									),
							)}
						</div>
					)
				)}
			</div>
			{playerTurn && (
				<fieldset
					aria-label="Ações de combate"
					className="flex min-w-0 flex-wrap gap-1.5"
				>
					{(["blade", "bolt", "flare"] as const).map((id) => (
						<Button
							key={id}
							type="button"
							variant={action === id ? "secondary" : "outline"}
							size="touch"
							className="h-auto min-h-[44px] flex-auto whitespace-normal px-2 leading-tight"
							aria-pressed={action === id}
							disabled={busy || encounter.actionUsed}
							onClick={() => onAction(action === id ? null : id)}
						>
							{ENCOUNTER_ACTIONS[id].label}
						</Button>
					))}
					{action && (
						<div className="min-w-0 basis-full space-y-2">
							<p className="text-xs tabular-nums text-foreground">
								Alcance de{" "}
								{ENCOUNTER_ACTIONS[action].range.toLocaleString("pt-BR")} casas
								{action === "bolt" && " · Ataque +5 · Dano 1d10"}
								{action === "flare" &&
									` · Raio de ${ENCOUNTER_ACTIONS.flare.radius.toLocaleString("pt-BR")} casas · Resistência CD ${ENCOUNTER_ACTIONS.flare.saveDC}`}
							</p>
							<p aria-live="polite" className="text-xs text-muted-foreground">
								{preview?.reason ??
									(target
										? "Alvo em alcance."
										: action !== "flare"
											? "Escolha um inimigo."
											: "Marque um ponto no mapa ou use um token como centro.")}
							</p>
							{action === "flare" && (
								<AreaEffectPicker
									value={effect}
									onChange={onEffect}
									disabled={busy}
								/>
							)}
							<fieldset
								aria-label={
									action !== "flare" ? "Alvos do ataque" : "Centro da explosão"
								}
								className="grid gap-1"
							>
								{candidates.map(({ id }) => {
									const mark = aimMarkers?.get(id);
									const cost = approachCosts?.get(id);
									const label =
										cost !== undefined
											? `Avançar ${cost.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${cost === 1 ? "casa" : "casas"}`
											: mark
												? aimStatusLabels[mark]
												: undefined;
									return (
										<Button
											key={id}
											type="button"
											size="touch"
											variant={target?.tokenId === id ? "secondary" : "ghost"}
											className="h-auto min-h-[44px] flex-wrap justify-between gap-1 whitespace-normal text-left"
											aria-label={name(id)}
											aria-description={label}
											aria-pressed={target?.tokenId === id}
											disabled={busy}
											onClick={() => onTarget(id)}
										>
											<span className="min-w-0 break-words">{name(id)}</span>
											{label && (
												<span className="text-xs font-normal text-muted-foreground">
													{label}
												</span>
											)}
										</Button>
									);
								})}
							</fieldset>
							{action === "flare" && preview?.valid && (
								<div aria-live="polite" className="space-y-1 text-xs">
									<p className="text-foreground">
										{preview.affected.length
											? `Na área: ${preview.affected.map(name).join(", ")}.`
											: "Nenhum personagem será atingido."}
									</p>
									{affectsParty && (
										<p className="font-medium text-destructive">
											A explosão também atinge o seu grupo.
										</p>
									)}
								</div>
							)}
							{preview?.doorId && (
								<Button
									type="button"
									size="touch"
									variant="secondary"
									className="w-full"
									disabled={busy}
									onClick={() => preview.doorId && onOpenDoor(preview.doorId)}
								>
									<DoorOpen />{" "}
									{scene.theme === "tavern" ? "Abrir porta" : "Abrir portão"}
								</Button>
							)}
							{approach ? (
								<Button
									type="button"
									size="touch"
									variant="secondary"
									className="w-full h-auto min-h-[44px] whitespace-normal tabular-nums"
									disabled={busy}
									onClick={approach.onMove}
								>
									Avançar{" "}
									{approach.cost.toLocaleString("pt-BR", {
										maximumFractionDigits: 1,
									})}{" "}
									{approach.cost === 1 ? "casa" : "casas"}
								</Button>
							) : (
								target && (
									<Button
										type="button"
										size="touch"
										className="w-full"
										onClick={onConfirm}
										disabled={busy || !preview?.valid}
									>
										Confirmar ação
									</Button>
								)
							)}
						</div>
					)}
				</fieldset>
			)}
			{!ended && (
				<Button
					type="button"
					size="touch"
					variant="secondary"
					className="w-full"
					disabled={busy}
					onClick={onAdvance}
				>
					{playerTurn ? "Encerrar turno" : "Resolver turno inimigo"}
				</Button>
			)}
		</section>
	);
}
