import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { applyTargetedDamage } from "@/lib/vtt/feed-sync";
import { useRollStore } from "@/lib/vtt/roll-store";
import { useVTTStore } from "@/lib/vtt/vtt-store";

export function VTTTargetedDamage({
	rollId,
	sceneId,
}: {
	rollId: string;
	sceneId: string | null;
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
	const [reviewing, setReviewing] = useState(false);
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
	if (!canApply || sceneId !== activeScene || !target) return null;

	async function confirm() {
		if (pending.current || !target || !attack) return;
		const board = useVTTStore.getState();
		const feed = useRollStore.getState();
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
					<p className="break-words text-sm text-foreground">
						Aplicar <strong className="tabular-nums">{result.total}</strong> de
						dano a <strong>{target.name}</strong>?
					</p>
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
					onClick={() => setReviewing(true)}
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
