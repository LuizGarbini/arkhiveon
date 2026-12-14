import { useId, useRef, useState } from "react";
import { SAVING_THROWS_LIST } from "@/components/character-sheet/fields/skills-fields";
import { useCombatStats } from "@/components/character-sheet/use-linked-items";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatModifier } from "@/core/rules";
import type { Character, WeaponAbility } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import type { ImpactHandler } from "@/lib/vtt/area-impact";
import { D20_ROLL_MODES, type D20RollMode } from "@/lib/vtt/dice";
import { sheetSavingThrow } from "@/lib/vtt/sheet-saving-throws";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { VTTSaveRequest } from "./use-vtt-save-requests";
import { useVTTSheetTarget } from "./use-vtt-sheet-target";
import { VTTAreaDamageReview } from "./vtt-area-damage-review";

type RequestProps = {
	request: VTTSaveRequest;
	onRefresh: () => Promise<void>;
};

function SaveRequest({ request, onRefresh }: RequestProps) {
	const { token, character } = useVTTSheetTarget(request.token_id);
	const ability = SAVING_THROWS_LIST.find(({ key }) => key === request.ability);
	if (!token || token.sceneId !== request.scene_id || !ability) return null;
	return (
		<li className="rounded-xl border border-border/70 bg-background/55 p-2">
			<p className="break-words text-sm font-medium">{token.name}</p>
			<p className="text-xs text-muted-foreground">
				{ability.label} · CD {request.dc}
			</p>
			{request.total !== null ? (
				<SaveOutcome
					total={request.total}
					dc={request.dc}
					damage={request.damage_applied}
				/>
			) : character &&
				(character.system === "dnd5e" || character.system === "dnd2024") ? (
				<SheetReply
					request={request}
					character={character}
					ability={ability.key}
					onRefresh={onRefresh}
				/>
			) : (
				<SaveReply request={request} onRefresh={onRefresh} />
			)}
		</li>
	);
}

function SaveOutcome({
	total,
	dc,
	damage,
}: {
	total: number;
	dc: number;
	damage?: number | null;
}) {
	return (
		<output className="mt-1 block text-xs font-medium tabular-nums">
			{total >= dc ? "Passou" : "Falhou"} · {total}
			{damage != null && ` · ${damage} de dano na resolução`}
		</output>
	);
}

function SheetReply({
	request,
	onRefresh,
	character,
	ability,
}: RequestProps & { character: Character; ability: WeaponAbility }) {
	const stats = useCombatStats(character);
	return (
		<SaveReply
			request={request}
			onRefresh={onRefresh}
			sheetModifier={sheetSavingThrow(character, stats, ability)}
		/>
	);
}

function SaveReply({
	request,
	onRefresh,
	sheetModifier,
}: RequestProps & { sheetModifier?: number }) {
	const [manual, setManual] = useState("");
	const [mode, setMode] = useState<D20RollMode>("normal");
	const [total, setTotal] = useState<number>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(false);
	const pending = useRef(false);
	const modifierId = useId();
	const modifier =
		sheetModifier ?? (/^[+-]?\d+$/.test(manual) ? Number(manual) : Number.NaN);
	const valid = Number.isInteger(modifier) && Math.abs(modifier) <= 1000000;

	async function answer() {
		const client = getSupabase();
		if (
			!client ||
			pending.current ||
			!valid ||
			request.scene_id !== useVTTStore.getState().activeSceneId
		)
			return;
		pending.current = true;
		setBusy(true);
		setError(false);
		try {
			const { data, error } = await client.rpc("answer_vtt_save", {
				p_request_id: request.id,
				p_mode: mode,
				p_modifier: modifier,
			});
			if (
				error ||
				!data ||
				typeof data !== "object" ||
				Array.isArray(data) ||
				typeof data.total !== "number"
			)
				throw new Error();
			setTotal(data.total);
			void onRefresh().catch(() => {});
		} catch {
			setError(true);
		} finally {
			pending.current = false;
			setBusy(false);
		}
	}

	if (total !== undefined) return <SaveOutcome total={total} dc={request.dc} />;

	return (
		<form
			className="mt-2 space-y-1"
			onSubmit={(event) => {
				event.preventDefault();
				void answer();
			}}
		>
			{sheetModifier === undefined && (
				<label
					htmlFor={modifierId}
					className="flex items-center gap-2 text-xs text-muted-foreground"
				>
					Modificador
					<Input
						id={modifierId}
						inputMode="decimal"
						className="min-h-[44px] w-20 text-[16px]"
						placeholder="+0"
						value={manual}
						onChange={(event) => setManual(event.target.value.trim())}
					/>
				</label>
			)}
			<fieldset className="flex flex-wrap gap-0.5">
				<legend className="sr-only">Modo da rolagem</legend>
				{D20_ROLL_MODES.map(({ value, label }) => (
					<Button
						key={value}
						type="button"
						size="touch"
						className="px-1.5 text-xs"
						variant={mode === value ? "secondary" : "ghost"}
						aria-pressed={mode === value}
						disabled={busy}
						onClick={() => setMode(value)}
					>
						{label}
					</Button>
				))}
			</fieldset>
			<Button
				type="submit"
				size="touch"
				variant="secondary"
				disabled={!valid || busy}
			>
				{busy
					? "Rolando…"
					: `Rolar ${valid ? formatModifier(modifier) : ""}`.trim()}
			</Button>
			{error && (
				<p role="alert" className="text-xs text-destructive">
					A mesa não confirmou a resposta. Tente novamente.
				</p>
			)}
		</form>
	);
}

export function VTTSaveRequests({
	requests,
	onRefresh,
	onImpact,
	canCancel,
}: {
	requests: readonly VTTSaveRequest[];
	onRefresh: () => Promise<void>;
	canCancel: boolean;
	onImpact?: ImpactHandler;
}) {
	const tokens = useVTTStore((state) => state.tokens);
	const isGM = useVTTStore((state) => state.isGM);
	const visibleIds = new Set(
		tokens
			.filter((token) => isGM || (!token.isHidden && token.layer !== "gm"))
			.map(({ id }) => id),
	);
	const batches = new Map<string, VTTSaveRequest[]>();
	let unanswered = 0;
	for (const request of requests) {
		if (!visibleIds.has(request.token_id)) continue;
		if (request.total === null) unanswered++;
		const batch = batches.get(request.batch_id);
		if (batch) batch.push(request);
		else batches.set(request.batch_id, [request]);
	}
	if (batches.size === 0) return null;

	return (
		<details
			data-vtt-saves=""
			open={canCancel || unanswered > 0}
			className="pointer-events-auto absolute right-3 bottom-24 z-[35] w-[min(23rem,calc(100%-1.5rem))] rounded-2xl border border-border/70 bg-card/95 shadow-xl backdrop-blur-md"
		>
			<summary className="min-h-[44px] cursor-pointer select-none rounded-2xl px-3 py-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-primary">
				Salvaguardas da cena{" "}
				{unanswered > 0 && (
					<span className="ml-1 text-xs text-muted-foreground">
						{unanswered} {unanswered === 1 ? "pendente" : "pendentes"}
					</span>
				)}
			</summary>
			<div className="max-h-[var(--vtt-saves-height,38dvh)] space-y-2 overflow-auto overscroll-contain px-2 pb-2">
				{[...batches.values()].map((batch) => (
					<SaveBatch
						key={batch[0].batch_id}
						batch={batch}
						canCancel={canCancel}
						onRefresh={onRefresh}
						onImpact={onImpact}
					/>
				))}
			</div>
		</details>
	);
}

function SaveBatch({
	batch,
	onRefresh,
	onImpact,
	canCancel,
}: {
	batch: VTTSaveRequest[];
	onRefresh: () => Promise<void>;
	canCancel: boolean;
	onImpact?: ImpactHandler;
}) {
	const anyPending = batch.some(({ total }) => total === null);
	const [cancelError, setCancelError] = useState(false);
	const [cancelling, setCancelling] = useState(false);
	const first = batch[0];

	async function cancel() {
		const client = getSupabase();
		if (!client || cancelling) return;
		setCancelling(true);
		setCancelError(false);
		try {
			const { error } = await client.rpc("cancel_vtt_saves", {
				p_scene_id: first.scene_id,
				p_batch_id: first.batch_id,
			});
			if (error) throw error;
			void onRefresh().catch(() => {});
		} catch {
			setCancelError(true);
		} finally {
			setCancelling(false);
		}
	}

	return (
		<section className="space-y-1">
			<header className="flex items-center justify-between gap-1 px-1">
				<h3 className="min-w-0 truncate text-xs font-medium text-muted-foreground">
					{first.label}
				</h3>
				{canCancel && anyPending && (
					<Button
						type="button"
						variant="ghost"
						size="touch"
						className="px-1.5 text-xs"
						disabled={cancelling}
						onClick={() => void cancel()}
					>
						Cancelar pendentes
					</Button>
				)}
			</header>
			{cancelError && (
				<p role="alert" className="text-xs text-destructive">
					Não foi possível cancelar os pedidos.
				</p>
			)}
			<ul className="space-y-1">
				{batch.map((request) => (
					<SaveRequest
						key={request.id}
						request={request}
						onRefresh={onRefresh}
					/>
				))}
			</ul>
			{canCancel &&
				!anyPending &&
				batch.every(({ damage_applied }) => damage_applied == null) && (
					<VTTAreaDamageReview
						batch={batch}
						onRefresh={onRefresh}
						onImpact={onImpact}
					/>
				)}
		</section>
	);
}
