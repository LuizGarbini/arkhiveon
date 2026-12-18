import { DoorOpen, Ellipsis, HeartPulse } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AreaEffectPicker } from "@/components/vtt/area-effect-picker";
import type { AreaEffect, AreaFootprint } from "@/lib/vtt/area-impact";
import { conditionDef } from "@/lib/vtt/conditions";
import type { WallPoint } from "@/lib/vtt/walls";
import { aimStatusLabels } from "./studio-aim-status";
import {
	ENCOUNTER_ACTIONS,
	ENCOUNTER_CONDITIONS,
	ENCOUNTER_SPEED,
	elementConditions,
	type encounterAimMarkers,
	type previewEncounterAction,
	SECOND_WIND,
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
	onLeave,
	onRest,
	doorCost,
	unseen,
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
	onLeave: () => void;
	/** Presente só quando a cura do encontro ainda pode ser usada. */
	onRest?: () => void;
	/** Peças que o grupo não vê agora. O painel não as nomeia nem mostra PV. */
	unseen: ReadonlySet<string>;
	/** Casas até a porta. Sem valor, ela não é alcançada neste turno. */
	doorCost: (id: string) => number | undefined;
}) {
	const current = encounter.actors.find(({ id }) => id === encounter.turnId);
	const name = (id: string) =>
		unseen.has(id)
			? "Inimigo oculto"
			: (scene.tokens.find((token) => token.id === id)?.name ?? id);
	const last = encounter.lastAction;
	const opponent =
		last && last.action !== "flare"
			? encounter.actors.find((actor) => actor.id === last.targetIds[0])
			: undefined;
	const ended = encounter.outcome !== "active";
	const playerTurn = !ended && current?.side === "party";
	const candidates = encounter.actors.filter(
		(actor) =>
			actor.hp > 0 &&
			!unseen.has(actor.id) &&
			(action === "flare" || actor.side === "enemy"),
	);
	const openingCost = preview?.doorId ? doorCost(preview.doorId) : undefined;
	// Só o que o grupo vê. O molde não denuncia quem está nas sombras.
	const affected = preview?.affected.filter((id) => !unseen.has(id)) ?? [];
	const burn = encounter.burn && !unseen.has(encounter.burn.actorId);
	const elementCondition = elementConditions[effect];
	const affectsParty = preview?.affected.some((id) =>
		encounter.actors.some((actor) => actor.id === id && actor.side === "party"),
	);

	return (
		<section aria-label="Combate da mesa de teste" className="space-y-2.5">
			<div className="flex items-center justify-between gap-2">
				<div className="min-w-0">
					<h3 className="text-sm font-semibold">
						{encounter.outcome === "victory"
							? "Vitória"
							: encounter.outcome === "defeat"
								? "O grupo foi derrotado"
								: current
									? `Turno de ${name(current.id)}`
									: "Fim do combate"}
					</h3>
					<p className="text-xs tabular-nums text-muted-foreground">
						Rodada {encounter.round}
						{playerTurn && (
							<>
								{" · "}
								{Math.max(0, ENCOUNTER_SPEED - encounter.moved).toLocaleString(
									"pt-BR",
									{ maximumFractionDigits: 1 },
								)}{" "}
								casas disponíveis ·{" "}
								{encounter.actionUsed ? "Ação usada" : "1 ação disponível"}
							</>
						)}
					</p>
				</div>
				{!ended && (
					<DropdownMenu>
						<DropdownMenuTrigger
							render={
								<Button
									type="button"
									size="icon-touch"
									variant="ghost"
									aria-label="Opções do encontro"
								/>
							}
						>
							<Ellipsis />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuItem className="min-h-[44px]" onClick={onReset}>
								Reiniciar encontro
							</DropdownMenuItem>
							<DropdownMenuItem className="min-h-[44px]" onClick={onLeave}>
								Sair do combate
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				)}
			</div>
			<ol
				aria-label="Ordem de iniciativa"
				className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] lg:flex-col [&::-webkit-scrollbar]:hidden"
			>
				{encounter.actors.map((actor) => (
					<li
						key={actor.id}
						aria-current={actor.id === encounter.turnId ? "step" : undefined}
						data-down={(actor.hp === 0 && !unseen.has(actor.id)) || undefined}
						className="grid min-w-[5.25rem] flex-1 rounded-lg px-2 py-1.5 text-xs lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-3 text-muted-foreground aria-[current=step]:bg-primary/12 aria-[current=step]:text-foreground data-[down]:opacity-45"
					>
						<span className="line-clamp-1 font-medium">{name(actor.id)}</span>
						<span className="flex justify-between gap-2 tabular-nums">
							<span>
								{unseen.has(actor.id)
									? "Fora de vista"
									: `${actor.hp}/${actor.maxHp} PV`}
							</span>
							<span title="Iniciativa">
								<span className="sr-only">Iniciativa </span>
								{actor.initiative}
							</span>
						</span>
						<span
							aria-hidden="true"
							className="mt-1 block h-1 overflow-hidden rounded-full bg-border/60 lg:col-span-2"
						>
							<span
								className={`block h-full origin-left rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none ${actor.side === "party" ? "bg-primary" : "bg-destructive"}`}
								style={{
									transform: `scaleX(${unseen.has(actor.id) ? 0 : actor.hp / actor.maxHp})`,
								}}
							/>
						</span>
						{!unseen.has(actor.id) &&
							actor.conditions?.map(({ id }) => (
								<span
									key={id}
									title={ENCOUNTER_CONDITIONS[id].hint}
									className={`mt-1 w-fit rounded-md border px-1.5 py-0.5 text-[0.6875rem] font-medium leading-tight lg:col-span-2 ${conditionDef(id).color}`}
								>
									{ENCOUNTER_CONDITIONS[id].label}
									<span className="sr-only">
										. {ENCOUNTER_CONDITIONS[id].hint}
									</span>
								</span>
							))}
					</li>
				))}
			</ol>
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
					{onRest && (
						<Button
							type="button"
							variant="ghost"
							size="touch"
							className="basis-full justify-between"
							aria-description="Cura uma vez por encontro, sem gastar a ação"
							disabled={busy}
							onClick={onRest}
						>
							<span className="flex items-center gap-2">
								<HeartPulse /> Retomar fôlego
							</span>
							<span className="text-xs font-normal tabular-nums text-muted-foreground">
								+{SECOND_WIND.replace("+", " + ")} PV
							</span>
						</Button>
					)}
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
								<>
									<AreaEffectPicker
										value={effect}
										onChange={onEffect}
										disabled={busy}
									/>
									{elementCondition && (
										<p className="text-xs text-muted-foreground">
											Quem falha fica{" "}
											{ENCOUNTER_CONDITIONS[
												elementCondition
											].label.toLowerCase()}
											. {ENCOUNTER_CONDITIONS[elementCondition].hint}.
										</p>
									)}
								</>
							)}
							{!candidates.length && (
								<p className="text-xs text-muted-foreground">
									Nenhum inimigo à vista. Explore ou abra uma porta.
								</p>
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
										{affected.length
											? `Na área: ${affected.map(name).join(", ")}.`
											: unseen.size
												? "Ninguém à vista será atingido."
												: "Nenhum personagem será atingido."}
									</p>
									{affectsParty && (
										<p className="font-medium text-destructive">
											A explosão também atinge o seu grupo.
										</p>
									)}
								</div>
							)}
							{preview?.doorId && openingCost === undefined && (
								<p className="text-xs text-muted-foreground">
									{scene.theme === "tavern"
										? "A porta está longe demais para este turno."
										: "O portão está longe demais para este turno."}
								</p>
							)}
							{preview?.doorId && openingCost !== undefined && (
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
									{openingCost > 0 && (
										<span className="text-xs font-normal tabular-nums text-muted-foreground">
											{openingCost.toLocaleString("pt-BR", {
												maximumFractionDigits: 1,
											})}{" "}
											{openingCost === 1 ? "casa" : "casas"}
										</span>
									)}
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
										onClick={(event) => {
											// A lista de alvos some ao confirmar. No celular, o painel
											// ficaria rolado para além das próprias ações.
											const panel = event.currentTarget.closest("section");
											onConfirm();
											requestAnimationFrame(() =>
												panel?.scrollIntoView?.({ block: "nearest" }),
											);
										}}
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
			{ended && (
				<div className="space-y-2">
					<p className="text-sm text-muted-foreground">
						{encounter.outcome === "victory"
							? "O caminho está livre para explorar."
							: "Volte ao começo do encontro e tente outra estratégia."}
					</p>
					<div className="flex flex-wrap gap-1.5">
						{encounter.outcome === "victory" && (
							<Button
								type="button"
								size="touch"
								className="flex-auto"
								onClick={onLeave}
							>
								Continuar explorando
							</Button>
						)}
						<Button
							type="button"
							size="touch"
							className="flex-auto"
							variant={encounter.outcome === "victory" ? "outline" : "default"}
							onClick={onReset}
						>
							Tentar de novo
						</Button>
					</div>
				</div>
			)}
			<div aria-live="polite" className="space-y-1 text-sm empty:hidden">
				{burn && encounter.burn && (
					<p className="text-xs tabular-nums text-destructive">
						{name(encounter.burn.actorId)} perde {encounter.burn.amount} PV para
						as chamas.
					</p>
				)}
				{last?.action === "flare" ? (
					<div className="space-y-1 text-xs tabular-nums">
						<p className="font-medium">
							Explosão arcana ·{" "}
							{last.targetIds.some((id) => !last.concealed?.has(id))
								? `${last.rolls[0].total} de dano · CD ${ENCOUNTER_ACTIONS.flare.saveDC}`
								: last.concealed?.size
									? "Ninguém à vista foi atingido"
									: "Nenhum alvo atingido"}
						</p>
						{last.damage.map(({ targetId, amount }, index) => {
							if (last.concealed?.has(targetId)) return null;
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
		</section>
	);
}
