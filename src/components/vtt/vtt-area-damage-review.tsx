import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";
import {
	AREA_EFFECTS,
	type AreaEffect,
	type AreaFootprint,
	type ImpactHandler,
	readAreaFootprint,
	suggestAreaEffect,
} from "@/lib/vtt/area-impact";
import { rollOnTable } from "@/lib/vtt/feed-sync";
import { rollStopped } from "@/lib/vtt/roll-reveal";
import {
	claimSpellRoll,
	selectFollowOfBatch,
	spellRollLabel,
	useSpellFollow,
	useSpellRoll,
} from "@/lib/vtt/spell-follow";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { AreaEffectPicker } from "./area-effect-picker";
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
	onImpact?: ImpactHandler;
}) {
	const follow = useSpellFollow(selectFollowOfBatch(batch[0]));
	const planned = follow?.plan.damage;
	const rollLabel = spellRollLabel(batch[0].label, "Dano");
	const { total: rolled, rolling: inAir } = useSpellRoll(follow, rollLabel);
	const campaignId = useRPGStore((state) => state.activeCampaignId);
	const [sending, setRolling] = useState(false);
	const rolling = sending || inAir;
	const [typed, setDraft] = useState<string | null>(null);
	// A rolagem do dano já na mesa preenche o total; digitar por cima vale mais.
	const draft = typed ?? (rolled === undefined ? "" : String(rolled));
	const [picked, setOnSuccess] = useState<"half" | "none" | null>(null);
	const onSuccess = picked ?? planned?.onSuccess ?? "half";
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
	const [effect, setEffect] = useState<AreaEffect>(() =>
		suggestAreaEffect(first.label),
	);
	const [previewing, setPreviewing] = useState(false);
	// SaveBatch é montado por lote e cena. O contorno salvo é imutável.
	const previewFootprint = useRef<AreaFootprint | null>(null);
	const poolIds = batch.flatMap((request) => {
		const token = tokens.find(({ id }) => id === request.token_id);
		return token?.characterId && !token.hasIndependentSheet
			? [token.characterId]
			: [];
	});
	const sharesHp = new Set(poolIds).size !== poolIds.length;

	async function preview(button: HTMLButtonElement) {
		if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
			setError(
				"A prévia está desativada pela preferência de movimento reduzido.",
			);
			return;
		}
		const client = getSupabase();
		if (!client || pending.current) return;
		setPreviewing(true);
		setError("");
		try {
			if (!previewFootprint.current) {
				const { data, error } = await client
					.from("vtt_save_area_footprints")
					.select("footprint")
					.eq("scene_id", first.scene_id)
					.eq("batch_id", first.batch_id)
					.maybeSingle();
				if (error) throw error;
				previewFootprint.current = readAreaFootprint(data?.footprint);
			}
			const board = useVTTStore.getState();
			if (
				!button.isConnected ||
				!board.isGM ||
				board.activeSceneId !== first.scene_id ||
				!button.closest("details")?.open
			)
				return;
			const footprint = previewFootprint.current;
			// Prévia local, sem consumir a janela de deduplicação dos eventos da sala.
			useVTTStore.setState({
				areaImpact: {
					startedAt: performance.now(),
					id: crypto.randomUUID(),
					sceneId: first.scene_id,
					tokenIds: batch.map(({ token_id }) => token_id),
					effect,
					...(footprint && { footprint }),
				},
			});
		} catch {
			setError("Não foi possível exibir a prévia no mapa.");
		} finally {
			setPreviewing(false);
		}
	}

	async function rollDamage() {
		if (!planned || !campaignId || rolling) return;
		setRolling(true);
		setError("");
		const result = await rollOnTable({
			campaignId,
			sceneId: first.scene_id,
			formula: planned.formula,
			secret: false,
			characterId: null,
			label: rollLabel,
		}).catch(() => ({ ok: false as const, message: "" }));
		if (result.ok) {
			if (follow) claimSpellRoll(follow.id, result.rollId);
			await rollStopped(result.rollId);
		}
		setRolling(false);
		if (result.ok) setDraft(String(result.total));
		else setError(result.message || "Não foi possível rolar o dano.");
	}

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
			onImpact?.(first.scene_id, first.batch_id, effect);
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
		<details
			className="px-1 pb-1"
			open={Boolean(planned)}
			onToggle={(event) => {
				if (!event.currentTarget.open) return;
				// Libera a vista ao trocar da mira para a resolução. Os moldes colocados permanecem.
				const board = useVTTStore.getState();
				if (board.activeTool === "template") board.setActiveTool("select");
				else if (board.showTemplateControls)
					board.setShowTemplateControls(false);
			}}
		>
			<summary className="min-h-[44px] cursor-pointer select-none rounded-lg px-1 py-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-primary">
				Resolver dano de área
			</summary>
			<form
				className="space-y-2 pb-2"
				onSubmit={(event) => {
					event.preventDefault();
					if (review) void confirm();
					else if (valid) {
						setError("");
						setReview(true);
					}
				}}
			>
				{review ? (
					<>
						<p className="text-xs text-muted-foreground">
							Efeito visual · {AREA_EFFECTS[effect].label}
						</p>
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
						<div className="sticky bottom-0 -mx-1 flex flex-wrap gap-1 bg-card px-1 py-1">
							<Button type="submit" size="touch" disabled={saving}>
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
						<div className="flex items-center gap-2">
							<label
								htmlFor={damageId}
								className="flex min-w-0 items-center gap-2 text-xs"
							>
								Dano total
								<Input
									id={damageId}
									className="min-h-[44px] w-20 text-[16px] tabular-nums"
									inputMode="numeric"
									required
									value={draft}
									onChange={(event) =>
										setDraft(event.target.value.replace(/\D/g, ""))
									}
								/>
							</label>
							<Button
								type="submit"
								size="touch"
								className="grow"
								variant={planned ? "default" : "outline"}
								disabled={!valid}
							>
								Revisar dano
							</Button>
						</div>
						{planned && (
							<Button
								type="button"
								size="touch"
								variant={draft ? "ghost" : "secondary"}
								className="tabular-nums"
								disabled={rolling}
								onClick={() => void rollDamage()}
							>
								{rolling
									? "Rolando…"
									: `${draft ? "Rolar de novo" : "Rolar"} ${planned.formula}`}
							</Button>
						)}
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
						<AreaEffectPicker
							value={effect}
							onChange={setEffect}
							disabled={previewing}
						/>
						<div className="flex flex-wrap gap-1">
							<Button
								type="button"
								size="touch"
								variant="ghost"
								disabled={previewing}
								aria-busy={previewing}
								onClick={(event) => void preview(event.currentTarget)}
							>
								Prévia só para mim
							</Button>
						</div>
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
