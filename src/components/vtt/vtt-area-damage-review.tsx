import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSupabase } from "@/lib/supabase";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { VTTSaveRequest } from "./use-vtt-save-requests";

const successOptions = [
	{ value: "half", label: "Metade" },
	{ value: "none", label: "Zero" },
] as const;

export function VTTAreaDamageReview({
	batch,
	onRefresh,
	onImpact,
}: {
	batch: readonly VTTSaveRequest[];
	onRefresh: () => Promise<void>;
	onImpact?: (sceneId: string, batchId: string) => void;
}) {
	const [draft, setDraft] = useState("");
	const [onSuccess, setOnSuccess] = useState<"half" | "none">("half");
	const [review, setReview] = useState(false);
	const [saving, setSaving] = useState(false);
	const [applied, setApplied] = useState(false);
	const [error, setError] = useState("");
	const pending = useRef(false);
	const damageId = useId();
	const tokens = useVTTStore((state) => state.tokens);
	const damage = Number(draft);
	const valid = Number.isInteger(damage) && damage >= 1 && damage <= 9999;
	const first = batch[0];
	const poolIds = batch.flatMap((request) => {
		const token = tokens.find(({ id }) => id === request.token_id);
		return token?.characterId && !token.hasIndependentSheet
			? [token.characterId]
			: [];
	});
	const sharesHp = new Set(poolIds).size !== poolIds.length;

	async function confirm() {
		const client = getSupabase();
		if (
			!client ||
			pending.current ||
			applied ||
			!valid ||
			!review ||
			useVTTStore.getState().activeSceneId !== first.scene_id
		)
			return;
		pending.current = true;
		setSaving(true);
		setError("");
		try {
			const { error } = await client.rpc("apply_vtt_save_area_damage", {
				p_scene_id: first.scene_id,
				p_batch_id: first.batch_id,
				p_damage: damage,
				p_on_success: onSuccess,
			});
			if (error) {
				setError(
					error.code === "22023"
						? error.message
						: "A mesa não confirmou o dano. Tente novamente.",
				);
				return;
			}
			setApplied(true);
			onImpact?.(first.scene_id, first.batch_id);
			void onRefresh().catch(() => {});
		} catch {
			setError("A mesa não confirmou o dano. Tente novamente.");
		} finally {
			pending.current = false;
			setSaving(false);
		}
	}

	if (applied)
		return (
			<output className="block px-1 text-xs">Dano de área aplicado</output>
		);

	return (
		<details className="mt-1 border-t border-border/70 px-1">
			<summary className="min-h-11 cursor-pointer select-none rounded-lg px-1 py-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-primary">
				Resolver dano de área
			</summary>
			<form
				className="space-y-2 pb-2"
				onSubmit={(event) => {
					event.preventDefault();
					if (review) void confirm();
					else if (valid) setReview(true);
				}}
			>
				{review ? (
					<>
						<ul
							className="space-y-1 rounded-lg border border-border/70 bg-background/50 p-2"
							aria-label="Prévia do dano"
						>
							{batch.map((request) => {
								const name =
									tokens.find(({ id }) => id === request.token_id)?.name ??
									"Miniatura";
								const passed = (request.total ?? 0) >= request.dc;
								const amount = passed
									? onSuccess === "half"
										? Math.floor(damage / 2)
										: 0
									: damage;
								return (
									<li
										key={request.id}
										className="flex justify-between gap-2 text-xs"
									>
										<span className="min-w-0 break-words">{name}</span>
										<span className="shrink-0 font-medium tabular-nums">
											{amount} de dano
										</span>
									</li>
								);
							})}
						</ul>
						{sharesHp && (
							<p className="text-xs text-muted-foreground">
								Miniaturas que compartilham a ficha recebem o maior dano uma vez
								nos PV em comum.
							</p>
						)}
						<div className="flex flex-wrap gap-1">
							<Button
								type="submit"
								variant="secondary"
								size="touch"
								disabled={saving}
							>
								{saving ? "Aplicando…" : "Confirmar dano"}
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="touch"
								disabled={saving}
								onClick={() => {
									setReview(false);
									setError("");
								}}
							>
								Voltar
							</Button>
						</div>
					</>
				) : (
					<>
						<label
							htmlFor={damageId}
							className="flex items-center gap-2 text-xs"
						>
							Dano total
							<Input
								id={damageId}
								className="min-h-11 max-w-24 text-base tabular-nums"
								inputMode="numeric"
								required
								value={draft}
								onChange={(event) =>
									setDraft(event.target.value.replace(/\D/g, ""))
								}
							/>
						</label>
						<fieldset className="flex flex-wrap gap-1">
							<legend className="text-xs font-medium">Dano ao passar</legend>
							{successOptions.map(({ value, label }) => (
								<Button
									key={value}
									type="button"
									size="touch"
									variant={value === onSuccess ? "secondary" : "ghost"}
									aria-pressed={value === onSuccess}
									onClick={() => setOnSuccess(value)}
								>
									{label}
								</Button>
							))}
						</fieldset>
						<Button
							type="submit"
							size="touch"
							variant="outline"
							disabled={!valid}
						>
							Revisar dano
						</Button>
					</>
				)}
				{error && (
					<p role="alert" className="text-xs text-destructive">
						{error}
					</p>
				)}
			</form>
		</details>
	);
}
