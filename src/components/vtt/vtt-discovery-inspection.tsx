import { lazy, Suspense, useCallback, useId, useRef, useState } from "react";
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
	attemptSceneDiscovery,
	claimDiscoveryReward,
	type DiscoveryAttempt,
	type DiscoveryRewardStatus,
	type PlayerDiscovery,
} from "@/lib/vtt/discovery-sync";

const DiceTray = lazy(() => import("@/components/vtt-v2/studio-dice-tray"));

export function DiscoveryInspection({
	entry,
	sceneId,
	tokenId,
	hasCharacter = false,
	syncedRewardStatus,
	hiddenByFog = false,
	onClose,
	onResolved,
}: {
	entry: PlayerDiscovery;
	sceneId: string;
	tokenId?: string;
	hasCharacter?: boolean;
	syncedRewardStatus?: DiscoveryRewardStatus;
	hiddenByFog?: boolean;
	onClose: () => void;
	onResolved: () => void;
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
	const [error, setError] = useState("");
	const pending = useRef(false);
	const id = useId();
	const card = result?.card ?? entry.card;
	const reward = card?.reward;
	const claimStatus = rewardStatus ?? syncedRewardStatus ?? reward?.status;
	const total = result?.total ?? entry.total;
	const finishRoll = useCallback(() => {
		if (!rolling) return;
		setResult(rolling.result);
		setRolling(null);
		onResolved();
	}, [rolling, onResolved]);

	async function attempt(roll: { total: number } | { modifier: number }) {
		if (
			!tokenId ||
			hiddenByFog ||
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
				onResolved();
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

	async function claim() {
		if (
			!tokenId ||
			!hasCharacter ||
			hiddenByFog ||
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

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !pending.current) {
					if (rolling) onResolved();
					onClose();
				}
			}}
		>
			<DialogContent className="max-h-[90dvh] overflow-auto">
				<DialogHeader>
					<DialogTitle className="font-display">
						{card?.title ?? entry.label}
					</DialogTitle>
					<DialogDescription>
						{total === null
							? entry.hint || `Teste de ${entry.skill}`
							: `${entry.skill} · Total ${total}${result?.die ? ` (d20: ${result.die})` : ""}`}
					</DialogDescription>
				</DialogHeader>
				{card ? (
					<div className="space-y-3">
						<article className="whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-card p-4 text-sm leading-relaxed">
							{card.body}
						</article>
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
											disabled={
												busy || !tokenId || !hasCharacter || hiddenByFog
											}
											onClick={() => void claim()}
										>
											{busy ? "Guardando…" : "Guardar no inventário"}
										</Button>
										{(!tokenId || !hasCharacter || hiddenByFog) && (
											<p className="text-sm text-muted-foreground">
												Aproxime um token ligado à sua ficha para recolher a
												recompensa.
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
					<output>A busca não revelou a carta.</output>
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
				) : (
					<div className="space-y-4">
						{hiddenByFog && (
							<output className="block text-sm text-muted-foreground">
								A névoa cobre a pista. Volte a enxergá-la para fazer o teste.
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
									defaultValue={0}
									required
								/>
							</label>
							<Button
								type="submit"
								size="touch"
								disabled={!tokenId || hiddenByFog || busy}
							>
								Rolar d20
							</Button>
						</form>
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
									required
								/>
							</label>
							<Button
								type="submit"
								size="touch"
								variant="secondary"
								disabled={!tokenId || hiddenByFog || busy}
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
