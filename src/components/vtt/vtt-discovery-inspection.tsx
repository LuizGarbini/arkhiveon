import {
	lazy,
	Suspense,
	useCallback,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { DND5E_SKILLS } from "@/components/character-sheet/fields/skills-fields";
import { useCampaignItems } from "@/components/character-sheet/use-linked-items";
import { EntityLinkChips } from "@/components/entity-links";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { TrayDie } from "@/components/vtt-v2/studio-dice-model";
import {
	calculateSheetSkillModifier,
	computeEffectiveStats,
	formatModifier,
} from "@/core/rules";
import { normalizeForSearch } from "@/lib/library/library-search";
import {
	attemptSceneDiscovery,
	claimDiscoveryReward,
	type DiscoveryAttempt,
	type DiscoveryRewardStatus,
	type DiscoveryShareStatus,
	type PlayerDiscovery,
	shareDiscoveryLetter,
} from "@/lib/vtt/discovery-sync";

import { useVTTSheetTarget } from "./use-vtt-sheet-target";

import { VTTLetter } from "./vtt-letter";

const DiceTray = lazy(() => import("@/components/vtt-v2/studio-dice-tray"));

const diceInputClass =
	"h-11 text-base tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

export function DiscoveryInspection({
	entry,
	sceneId,
	tokenId,
	hasCharacter = false,
	inReach,
	checkingReach,
	syncedRewardStatus,
	shareStatus,
	sharedCard,
	letterRemoved,
	hiddenByFog = false,
	onClose,
	onResolved,
}: {
	entry: PlayerDiscovery;
	sceneId: string;
	tokenId?: string;
	hasCharacter?: boolean;
	inReach: boolean;
	checkingReach: boolean;
	syncedRewardStatus?: DiscoveryRewardStatus;
	shareStatus?: DiscoveryShareStatus;
	letterRemoved?: boolean;
	sharedCard?: PlayerDiscovery["card"];
	hiddenByFog?: boolean;
	onClose: () => void;
	/** `missed`: o teste terminou sem revelar nada. */
	onResolved: (missed?: boolean) => void;
}) {
	const [result, setResult] = useState<DiscoveryAttempt | null>(null);
	const [rolling, setRolling] = useState<{
		result: DiscoveryAttempt;
		dice: TrayDie[];
		seed: number;
	} | null>(null);
	const [rewardStatus, setRewardStatus] =
		useState<DiscoveryRewardStatus | null>(null);
	const [busy, setBusy] = useState(false);
	const [shared, setShared] = useState(false);
	const [error, setError] = useState("");
	const pending = useRef(false);
	const id = useId();
	const { character } = useVTTSheetTarget(tokenId ?? null);
	const { byId } = useCampaignItems();
	const sheetModifier = useMemo(() => {
		if (character?.system !== "dnd2024" && character?.system !== "dnd5e")
			return null;
		const skillLabel = normalizeForSearch(entry.skill);
		const check = skillLabel.match(/\(([^()]+)\)$/)?.[1] ?? skillLabel;
		const skill = DND5E_SKILLS.find(
			({ id, name }) =>
				normalizeForSearch(id) === check || normalizeForSearch(name) === check,
		);
		if (!skill) return null;
		const stats = computeEffectiveStats(character, byId);
		const modifier = calculateSheetSkillModifier(
			character,
			skill.id,
			stats.scores[skill.attributeKey],
		);
		return Number.isInteger(modifier) && modifier >= -99 && modifier <= 99
			? modifier
			: null;
	}, [character, byId, entry.skill]);
	const [manualModifier, setManualModifier] = useState<{
		tokenId: string | undefined;
		value: string;
	} | null>(null);
	const hasOverride =
		manualModifier !== null && manualModifier.tokenId === tokenId;
	const modifierValue = hasOverride
		? manualModifier.value
		: String(sheetModifier ?? 0);
	const card = (rolling ? null : sharedCard) ?? result?.card ?? entry.card;
	const reward = card?.reward;
	const claimStatus = rewardStatus ?? syncedRewardStatus ?? reward?.status;
	const canInspect = Boolean(tokenId && inReach && !hiddenByFog);
	const total = result?.total ?? entry.total;
	const letterShared = shared || shareStatus === "shared";
	const finishRoll = useCallback(() => {
		if (!rolling) return;
		setResult(rolling.result);
		setRolling(null);
		onResolved(!rolling.result.card);
	}, [rolling, onResolved]);

	const isTalk = normalizeForSearch(entry.skill) === "conversa";
	async function attempt(
		roll?: { total: number } | { modifier: number } | { talk: true },
	) {
		if (
			!tokenId ||
			!canInspect ||
			pending.current ||
			result ||
			entry.card ||
			rolling
		)
			return;
		pending.current = true;
		setBusy(true);
		setError("");
		try {
			const next = await attemptSceneDiscovery(
				sceneId,
				entry.id,
				tokenId,
				roll,
			);
			if (next.die && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
				setRolling({
					result: next,
					dice: [{ sides: 20, landed: next.die }],
					seed: crypto.getRandomValues(new Uint32Array(1))[0],
				});
			} else {
				setResult(next);
				onResolved(!next.card);
			}
		} catch {
			setError(
				"A pista está fora de alcance ou a mesa ainda está sincronizando. Confira a posição e tente novamente.",
			);
		} finally {
			pending.current = false;
			setBusy(false);
		}
	}

	async function share() {
		if (!card || pending.current || shareStatus !== "available" || letterShared)
			return;
		pending.current = true;
		setBusy(true);
		setError("");
		try {
			await shareDiscoveryLetter(sceneId, entry.id, {
				title: card.title,
				body: card.body,
			});
			setShared(true);
			onResolved();
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: "Não foi possível compartilhar a carta.",
			);
		} finally {
			setBusy(false);
			pending.current = false;
		}
	}

	async function claim() {
		if (
			!tokenId ||
			!hasCharacter ||
			!canInspect ||
			pending.current ||
			claimStatus !== "available"
		)
			return;
		pending.current = true;
		setBusy(true);
		setError("");
		try {
			const status = await claimDiscoveryReward(sceneId, entry.id, tokenId);
			setRewardStatus(status);
			onResolved();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Não foi possível recolher o tesouro.",
			);
		} finally {
			pending.current = false;
			setBusy(false);
		}
	}

	const isLetter =
		card?.kind === "letter" ||
		(card && !card.kind && !card.triggered && !card.reward);
	if (isLetter && letterRemoved)
		return (
			<Dialog
				open
				onOpenChange={(open) => {
					if (!open) onClose();
				}}
			>
				<DialogContent closeButtonSize="icon-touch">
					<DialogHeader className="pr-10">
						<DialogTitle>Carta indisponível</DialogTitle>
						<DialogDescription>
							{letterShared
								? "Esta carta saiu do Diário da campanha."
								: "Esta pista foi retirada da cena."}
						</DialogDescription>
					</DialogHeader>
					<Button type="button" size="touch" onClick={onClose}>
						Voltar à mesa
					</Button>
				</DialogContent>
			</Dialog>
		);

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !pending.current) {
					if (rolling) onResolved(!rolling.result.card);
					onClose();
				}
			}}
		>
			<DialogContent
				closeButtonSize="icon-touch"
				className="vtt-dialog max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-4 overflow-auto overscroll-contain p-4 [overflow-wrap:anywhere] sm:p-6"
			>
				<DialogHeader className="pr-10">
					<DialogTitle className="font-display text-xl leading-tight">
						{card?.title ?? entry.label}
					</DialogTitle>
					<DialogDescription>
						{letterShared
							? entry.sharedBy
								? `${entry.sharedBy} mostrou à mesa.`
								: "Carta compartilhada com a mesa."
							: entry.directOpen
								? entry.hint ||
									(card ? "Baú aberto." : "Abra o baú para ver o conteúdo.")
								: total === null || entry.noTest
									? entry.hint ||
										(entry.noTest ? "" : `Teste de ${entry.skill}`)
									: `${entry.skill} · Total ${total}${result?.die ? ` (d20: ${result.die})` : ""}`}
					</DialogDescription>
				</DialogHeader>
				{card ? (
					<div className="space-y-3">
						{isLetter ? (
							<VTTLetter title={card.title} body={card.body} />
						) : (
							<article className="whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-card p-4 text-sm leading-relaxed">
								{card.body}
							</article>
						)}
						{card.trapDamage && (
							<p className="text-sm font-medium text-foreground">
								{card.trapDamage.applied
									? `${card.trapDamage.amount} de dano aplicado.`
									: `${card.trapDamage.amount} de dano pendente. A miniatura está sem PV cadastrados.`}
							</p>
						)}
						{card.entityLinks && !card.triggered && (
							<EntityLinkChips
								links={card.entityLinks}
								openInNewTab
								hideMissing
							/>
						)}
						{letterShared && (
							<p className="text-sm text-muted-foreground">
								Você pode reler esta carta no Diário da campanha.
							</p>
						)}
						{shareStatus === "available" && !letterShared && (
							<Button
								type="button"
								size="touch"
								variant="secondary"
								disabled={busy}
								onClick={() => void share()}
							>
								{busy ? "Compartilhando…" : "Compartilhar com a mesa"}
							</Button>
						)}
						{reward && (
							<div className="space-y-2 rounded-xl border border-border/70 bg-card p-4">
								<p className="break-words font-medium">
									{reward.name}{" "}
									<span className="tabular-nums text-muted-foreground">
										×{reward.quantity}
									</span>
								</p>
								{claimStatus === "available" ? (
									<>
										<Button
											type="button"
											size="touch"
											disabled={busy || !hasCharacter || !canInspect}
											onClick={() => void claim()}
										>
											{busy ? "Guardando…" : "Guardar no inventário"}
										</Button>
										{(!hasCharacter || !canInspect) && (
											<p className="text-sm text-muted-foreground">
												{checkingReach && hasCharacter && !hiddenByFog
													? "Conferindo a posição do token…"
													: "Aproxime um token ligado à sua ficha para recolher a recompensa."}
											</p>
										)}
									</>
								) : (
									<output className="block text-sm text-muted-foreground">
										{claimStatus === "claimed"
											? "Recompensa guardada no inventário."
											: "Outra pessoa do grupo já recolheu a recompensa."}
									</output>
								)}
							</div>
						)}
					</div>
				) : result ? (
					<output className="block space-y-1 text-sm">
						<span className="block font-medium text-foreground">
							Você não achou nada desta vez.
						</span>
						<span className="block text-muted-foreground">
							Conte ao mestre se quiser tentar de outro jeito. Ele pode permitir
							uma nova tentativa.
						</span>
					</output>
				) : rolling ? (
					<>
						<output>Resolvendo o teste de {entry.skill}…</output>
						<Suspense
							fallback={
								<Button type="button" variant="secondary" onClick={finishRoll}>
									Mostrar resultado
								</Button>
							}
						>
							<DiceTray
								dice={rolling.dice}
								seed={rolling.seed}
								total={rolling.result.total}
								onSettle={finishRoll}
								onClose={finishRoll}
								viewportControls
							/>
						</Suspense>
					</>
				) : entry.directOpen ? (
					<div className="space-y-2">
						<Button
							type="button"
							size="touch"
							disabled={!canInspect || busy}
							onClick={() => void attempt()}
						>
							{busy ? "Abrindo…" : "Abrir baú"}
						</Button>
						{!canInspect && (
							<output className="block text-sm text-muted-foreground">
								{hiddenByFog
									? "Volte a enxergar o baú para abri-lo."
									: checkingReach
										? "Conferindo a posição do token…"
										: "Aproxime seu token do baú."}
							</output>
						)}
					</div>
				) : entry.noTest ? (
					<div className="space-y-2">
						<Button
							type="button"
							size="touch"
							disabled={!canInspect || busy}
							onClick={() => void attempt({ talk: true })}
						>
							{isTalk
								? busy
									? "Conversando…"
									: "Conversar"
								: busy
									? "Examinando…"
									: "Examinar"}
						</Button>
						{!canInspect && (
							<output className="block text-sm text-muted-foreground">
								{hiddenByFog
									? "Volte a enxergar este ponto para continuar."
									: checkingReach
										? "Conferindo a posição do token…"
										: "Aproxime seu token para continuar."}
							</output>
						)}
					</div>
				) : (
					<div className="space-y-4">
						{!canInspect && (
							<output className="block text-sm text-muted-foreground">
								{hiddenByFog
									? "A névoa cobre a pista. Volte a enxergá-la para fazer o teste."
									: checkingReach
										? "Conferindo a posição do token…"
										: "Aproxime seu token da pista para fazer o teste."}
							</output>
						)}
						<form
							className="flex items-end gap-2"
							onSubmit={(event) => {
								event.preventDefault();
								void attempt({
									modifier: Number(
										new FormData(event.currentTarget).get("modifier"),
									),
								});
							}}
						>
							<label
								className="block min-w-0 flex-1 space-y-1 text-sm font-medium"
								htmlFor={`${id}-modifier`}
							>
								Bônus de {entry.skill}
								<Input
									id={`${id}-modifier`}
									name="modifier"
									type="number"
									inputMode="numeric"
									min={-99}
									max={99}
									value={modifierValue}
									onChange={(event) =>
										setManualModifier({ tokenId, value: event.target.value })
									}
									aria-describedby={
										sheetModifier !== null ? `${id}-sheet-bonus` : undefined
									}
									className={diceInputClass}
									required
								/>
							</label>
							<Button type="submit" size="touch" disabled={!canInspect || busy}>
								Rolar d20
							</Button>
						</form>
						{sheetModifier !== null && (
							<div className="flex flex-wrap items-center justify-between gap-x-2">
								<p
									id={`${id}-sheet-bonus`}
									className="text-xs text-muted-foreground"
								>
									Bônus da ficha {formatModifier(sheetModifier)}
								</p>
								{hasOverride && (
									<Button
										type="button"
										size="touch"
										variant="ghost"
										disabled={busy}
										onClick={() => setManualModifier(null)}
									>
										Usar bônus da ficha
									</Button>
								)}
							</div>
						)}
						<form
							className="flex items-end gap-2 border-t border-border/70 pt-3"
							onSubmit={(event) => {
								event.preventDefault();
								void attempt({
									total: Number(new FormData(event.currentTarget).get("total")),
								});
							}}
						>
							<label
								className="block min-w-0 flex-1 space-y-1 text-sm font-medium"
								htmlFor={`${id}-total`}
							>
								Total com dado físico
								<Input
									id={`${id}-total`}
									name="total"
									type="number"
									inputMode="numeric"
									min={-999}
									max={999}
									placeholder="Ex. 14"
									className={diceInputClass}
									required
								/>
							</label>
							<Button
								type="submit"
								size="touch"
								variant="secondary"
								disabled={!canInspect || busy}
							>
								Confirmar
							</Button>
						</form>
					</div>
				)}
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
			</DialogContent>
		</Dialog>
	);
}
