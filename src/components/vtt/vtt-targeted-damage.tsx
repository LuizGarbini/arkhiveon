import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRPGStore } from "@/lib/store";
import { characterSheetOwnsHp } from "@/lib/vtt/character-hp";
import { applyTargetedDamage } from "@/lib/vtt/feed-sync";
import { planHpDelta } from "@/lib/vtt/hp-delta";
import { useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";

const formatHp = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export function VTTTargetedDamage({
	rollId,
	sceneId,
	onReviewTarget,
	showReviewHint = false,
	onCancelReview,
	onApplied,
}: {
	rollId: string;
	sceneId: string | null;
	showReviewHint?: boolean;
	onCancelReview?: () => void;
	onApplied?: () => void;
	onReviewTarget?: (tokenId: string) => void;
}) {
	const result = useRollStore((state) => state.results[rollId]);
	const attack = result?.attackDamage;
	const activeScene = useVTTStore((state) => state.activeSceneId);
	const canApply = useVTTStore((state) => state.isGM || state.isCoGM);
	const target = useVTTStore((state) =>
		attack && sceneId
			? state.tokens.find(
					(token) =>
						token.id === attack.targetId &&
						token.sceneId === sceneId &&
						token.layer !== "map" &&
						(state.isGM || (!token.isHidden && token.layer !== "gm")),
				)
			: undefined,
	);
	const linkedId = target?.hasIndependentSheet
		? undefined
		: target?.characterId;
	const linked = useRPGStore((state) =>
		canApply && linkedId
			? state.characters.find(({ id }) => id === linkedId)
			: undefined,
	);
	const [reviewing, setReviewing] = useState(Boolean(onCancelReview));
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const pending = useRef(false);

	if (
		!result ||
		!attack ||
		!Number.isInteger(result.total) ||
		result.total <= 0 ||
		result.total > 9999
	)
		return null;
	if (attack.applied)
		return (
			<output className="mt-2 block text-xs font-medium text-foreground">
				Dano aplicado
			</output>
		);
	if (sceneId !== activeScene || !target) return null;
	if (!canApply)
		return showReviewHint ? (
			<p className="mt-2 text-xs text-muted-foreground">
				O mestre pode revisar o dano em <strong>Rolagens e chat</strong>.
			</p>
		) : null;

	const sheet = characterSheetOwnsHp(linked) ? linked : undefined;
	const current = sheet?.health ?? target.hpCurrent;
	const max = sheet?.healthMax ?? target.hpMax ?? current;
	const temp = Math.max(0, sheet?.tempHealth ?? target.tempHp ?? 0);
	const projected =
		reviewing &&
		(!linkedId || linked) &&
		typeof current === "number" &&
		Number.isFinite(current) &&
		typeof max === "number" &&
		max > 0 &&
		Number.isFinite(max) &&
		Number.isFinite(temp)
			? planHpDelta(-result.total, { current, max, temp, canTemp: true })
			: undefined;
	async function confirm() {
		if (pending.current || !target || !attack || !result) return;
		const board = useVTTStore.getState();
		const feed = useRollStore.getState();
		const currentRoll = feed.results[rollId];
		const entry = feed.entries.find(({ id }) => id === rollId);
		const live = board.tokens.find(({ id }) => id === target.id);
		if (
			!(board.isGM || board.isCoGM) ||
			!live ||
			live.sceneId !== sceneId ||
			board.activeSceneId !== sceneId ||
			live.layer === "map" ||
			(!board.isGM && (live.isHidden || live.layer === "gm")) ||
			!entry ||
			feed.status !== "ready" ||
			entry.kind !== "roll" ||
			entry.campaignId !== useRPGStore.getState().activeCampaignId ||
			currentRoll?.rollId !== rollId ||
			currentRoll.total !== result.total ||
			currentRoll.attackDamage?.targetId !== live.id ||
			currentRoll.attackDamage.applied ||
			entry.sceneId !== sceneId ||
			entry.sessionId !== feed.sessionId ||
			(!board.isGM && entry.isSecret)
		) {
			setError("O alvo ou a rolagem saiu da cena ativa.");
			return;
		}
		pending.current = true;
		setSaving(true);
		setError(null);
		try {
			await applyTargetedDamage(rollId);
			onApplied?.();
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: "Não foi possível aplicar o dano.",
			);
		} finally {
			pending.current = false;
			setSaving(false);
		}
	}

	return (
		<div className="mt-2 space-y-2">
			{reviewing ? (
				<>
					<p className="text-sm text-foreground [overflow-wrap:anywhere]">
						Aplicar <strong className="tabular-nums">{result.total}</strong> de
						dano a <strong>{target.name}</strong>?
					</p>
					{projected && typeof current === "number" && (
						<dl
							aria-label="Prévia de PV"
							className="space-y-1 rounded-lg border border-border/70 bg-background/55 px-3 py-2 text-xs"
						>
							<div className="flex flex-wrap items-baseline justify-between gap-x-3">
								<dt className="text-muted-foreground">PV</dt>
								<dd className="font-medium tabular-nums">
									{formatHp.format(current)} →{" "}
									{formatHp.format(projected.current ?? current)}
								</dd>
							</div>
							{projected.temp !== undefined && (
								<div className="flex flex-wrap items-baseline justify-between gap-x-3">
									<dt className="text-muted-foreground">PV temporários</dt>
									<dd className="font-medium tabular-nums">
										{formatHp.format(temp)} → {formatHp.format(projected.temp)}
									</dd>
								</div>
							)}
						</dl>
					)}
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							size="touch"
							disabled={saving}
							onClick={() => void confirm()}
						>
							{saving ? "Aplicando…" : "Confirmar dano"}
						</Button>
						<Button
							type="button"
							size="touch"
							variant="ghost"
							disabled={saving}
							onClick={() => {
								onCancelReview?.();
								setReviewing(false);
								setError(null);
							}}
						>
							Cancelar
						</Button>
					</div>
				</>
			) : (
				<Button
					type="button"
					size="touch"
					variant="outline"
					onClick={() => {
						setReviewing(true);
						onReviewTarget?.(target.id);
					}}
				>
					Revisar dano
				</Button>
			)}
			{error && (
				<p role="alert" className="text-xs text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}
