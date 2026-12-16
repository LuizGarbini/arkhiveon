import { useId, useRef, useState } from "react";
import { SAVING_THROWS_LIST } from "@/components/character-sheet/fields/skills-fields";
import { useCombatStats } from "@/components/character-sheet/use-linked-items";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatModifier } from "@/core/rules";
import type { Character } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { ImpactHandler } from "@/lib/vtt/area-impact";
import { D20_ROLL_MODES, type D20RollMode } from "@/lib/vtt/dice";
import { isHeroToken } from "@/lib/vtt/fallen";
import { answeredHere, revealSaveRow } from "@/lib/vtt/reveal-outcomes";
import { useAnyRollInAir, useRollInAir } from "@/lib/vtt/roll-reveal";
import { sheetSavingThrow } from "@/lib/vtt/sheet-saving-throws";
import { selectFollowOfBatch, useSpellFollow } from "@/lib/vtt/spell-follow";
import { characterStats, tokenCharacter } from "@/lib/vtt/token-character";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useSavesPlace } from "./use-scene-controls-place";
import type { VTTSaveRequest } from "./use-vtt-save-requests";
import { useVTTSheetTarget } from "./use-vtt-sheet-target";
import { VTTAreaDamageReview } from "./vtt-area-damage-review";

type RequestProps = {
	request: VTTSaveRequest;
	onRefresh: () => Promise<void>;
	onAnswer: (id: string) => void;
};

type CardProps = RequestProps & {
	name: string;
	ability: (typeof SAVING_THROWS_LIST)[number];
};

function SaveRequest(props: RequestProps) {
	const { request } = props;
	const { token, character } = useVTTSheetTarget(request.token_id);
	const ability = SAVING_THROWS_LIST.find(({ key }) => key === request.ability);
	if (!token || token.sceneId !== request.scene_id || !ability) return null;
	const card = { ...props, name: token.name, ability };
	if (
		request.total === null &&
		(character?.system === "dnd5e" || character?.system === "dnd2024")
	) {
		return <SheetRequest {...card} character={character} />;
	}
	return <SaveCard {...card} />;
}

function SheetRequest({
	character,
	...props
}: CardProps & { character: Character }) {
	const stats = useCombatStats(character);
	return (
		<SaveCard
			{...props}
			modifier={sheetSavingThrow(character, stats, props.ability.key)}
		/>
	);
}

function SaveCard({
	name,
	ability,
	modifier,
	...props
}: CardProps & { modifier?: number }) {
	const { request } = props;
	return (
		<li className="min-w-0 rounded-xl border border-border/70 bg-background/55 p-2.5 tabular-nums">
			<div className="flex items-start justify-between gap-2">
				<div className="min-w-0">
					<p className="break-words text-sm font-semibold leading-5">{name}</p>
					<p className="flex flex-wrap gap-x-1.5 text-xs leading-4 text-muted-foreground">
						<span>{ability.label}</span>
						{modifier !== undefined && (
							<span className="font-medium text-primary">
								{formatModifier(modifier)} da ficha
							</span>
						)}
					</p>
				</div>
				<span className="shrink-0 rounded-md bg-card-elevated px-2 py-1 text-sm font-semibold ring-1 ring-inset ring-border/70">
					CD {request.dc}
				</span>
			</div>
			{request.total !== null ? (
				<SaveOutcome
					request={request}
					total={request.total}
					physical={request.physical}
				/>
			) : (
				<SaveReply {...props} sheetModifier={modifier} />
			)}
		</li>
	);
}

function outcomeLabel(request: VTTSaveRequest, total: number) {
	const passed = total >= request.dc;
	if (request.concentration_damage != null)
		return passed ? "Concentração mantida" : "Concentração perdida";
	return passed ? "Passou" : "Falhou";
}

function SaveOutcome({
	request,
	total,
	physical,
	rollId,
}: {
	request: VTTSaveRequest;
	total: number;
	physical?: boolean;
	/** A resposta desta tela chega antes da releitura do pedido. */
	rollId?: string | null;
}) {
	const rolling = useRollInAir(rollId ?? request.roll_id);
	if (rolling)
		return (
			<output className="mt-1.5 block text-xs font-medium text-muted-foreground">
				Rolando…
			</output>
		);
	return (
		<output className="mt-1.5 block text-xs font-medium tabular-nums">
			{outcomeLabel(request, total)} · {total}
			{physical && " · Dado físico"}
			{request.damage_applied != null &&
				` · ${request.damage_applied} de dano na resolução`}
		</output>
	);
}

function SaveReply({
	request,
	onRefresh,
	onAnswer,
	sheetModifier,
}: RequestProps & { sheetModifier?: number }) {
	const [manual, setManual] = useState("");
	const [physical, setPhysical] = useState(false);
	const [reported, setReported] = useState("");
	const [mode, setMode] = useState<D20RollMode>("normal");
	const [outcome, setOutcome] = useState<{
		total: number;
		physical: boolean;
		rollId: string | null;
	}>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(false);
	const pending = useRef(false);
	const inputId = useId();
	const warningId = useId();
	const concentration = request.concentration_damage != null;
	const draft = physical ? reported : manual;
	const numeric = /^[+-]?\d+$/.test(draft) ? Number(draft) : Number.NaN;
	const value = physical ? numeric : (sheetModifier ?? numeric);
	const valid = Number.isSafeInteger(value) && Math.abs(value) <= 1000000;
	const showField = physical || sheetModifier === undefined;
	const invalid = showField && !!draft && !valid;
	const action = physical
		? "Confirmar total"
		: valid
			? `Rolar ${formatModifier(value)}`
			: "Rolar";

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
		onAnswer(request.id);
		answeredHere(request.id);
		setBusy(true);
		setError(false);
		try {
			const { data, error } = physical
				? await client.rpc("answer_vtt_physical_save", {
						p_request_id: request.id,
						p_total: value,
					})
				: await client.rpc("answer_vtt_save", {
						p_request_id: request.id,
						p_mode: mode,
						p_modifier: value,
					});
			if (
				error ||
				!data ||
				typeof data !== "object" ||
				Array.isArray(data) ||
				typeof data.total !== "number"
			)
				throw new Error();
			// Outra pessoa pode ter respondido primeiro, até por outro método.
			setOutcome({
				total: data.total,
				physical: data.physical === true,
				rollId: typeof data.roll_id === "string" ? data.roll_id : null,
			});
			revealSaveRow({
				...request,
				total: data.total,
				roll_id: data.roll_id ?? null,
			});
			void onRefresh().catch(() => {});
		} catch {
			setError(true);
		} finally {
			pending.current = false;
			setBusy(false);
		}
	}
	if (outcome) return <SaveOutcome request={request} {...outcome} />;

	return (
		<form
			className="mt-1.5 space-y-1.5"
			onSubmit={(event) => {
				event.preventDefault();
				void answer();
			}}
		>
			{concentration && (
				<p id={warningId} className="text-xs leading-4 text-foreground">
					Se falhar, a concentração termina.
				</p>
			)}
			{showField && (
				<label
					htmlFor={inputId}
					className="flex items-center justify-between gap-2 text-xs text-muted-foreground"
				>
					{physical ? "Total com bônus" : "Modificador"}
					<Input
						id={inputId}
						className="min-h-11 w-28 text-base tabular-nums md:text-base"
						placeholder={physical ? "Ex. 15" : "+0"}
						autoComplete="off"
						disabled={busy}
						aria-invalid={invalid}
						value={draft}
						onChange={(event) =>
							(physical ? setReported : setManual)(event.target.value.trim())
						}
					/>
				</label>
			)}
			{invalid && (
				<p role="alert" className="text-xs text-destructive">
					Use um inteiro entre −1.000.000 e 1.000.000.
				</p>
			)}
			{!physical && (
				<fieldset className="flex min-w-0 flex-wrap gap-0.5 rounded-lg bg-card">
					<legend className="sr-only">Modo da rolagem</legend>
					{D20_ROLL_MODES.map(({ value, label }) => (
						<Button
							key={value}
							type="button"
							size="touch"
							className="grow px-1 text-xs active:scale-[0.98]"
							variant={mode === value ? "secondary" : "ghost"}
							aria-pressed={mode === value}
							disabled={busy}
							onClick={() => setMode(value)}
						>
							{label}
						</Button>
					))}
				</fieldset>
			)}
			<div className="flex flex-wrap gap-1.5">
				<Button
					type="button"
					size="touch"
					variant="outline"
					className="grow px-2 text-xs active:scale-[0.98]"
					disabled={busy}
					onClick={() => {
						setPhysical(!physical);
						setError(false);
					}}
				>
					{physical ? "Dado virtual" : "Dado físico"}
				</Button>
				<Button
					type="submit"
					size="touch"
					className="grow-[2] px-2 text-xs active:scale-[0.98]"
					aria-describedby={concentration ? warningId : undefined}
					disabled={!valid || busy}
				>
					{busy ? (physical ? "Enviando…" : "Rolando…") : action}
				</Button>
			</div>
			{error && (
				<p role="alert" className="text-xs text-destructive">
					A mesa não confirmou a resposta. Tente novamente.
				</p>
			)}
		</form>
	);
}

/** Depois disso, um teste respondido é história, não tarefa. */
const ANSWERED_MS = 6 * 60 * 60 * 1000;

/** Falta responder, ou falta o mestre decidir o dano. */
function needsAction(
	batch: readonly VTTSaveRequest[],
	staff: boolean,
	noDamage: (batch: VTTSaveRequest) => boolean,
) {
	if (hasPending(batch)) return true;
	return (
		staff &&
		batch.every(
			({ damage_applied, concentration_damage }) =>
				damage_applied == null && concentration_damage == null,
		) &&
		!(Date.now() - Date.parse(batch[0].created_at) > ANSWERED_MS) &&
		!noDamage(batch[0])
	);
}

const CLOSED_KEY = "arkhiveon-vtt-closed-saves";
function readClosed(): string[] {
	try {
		const stored: unknown = JSON.parse(
			localStorage.getItem(CLOSED_KEY) ?? "[]",
		);
		return Array.isArray(stored)
			? stored.filter((id) => typeof id === "string")
			: [];
	} catch {
		return [];
	}
}

/** Responde de uma vez pelas criaturas do mestre, com o bônus de cada ficha. */
function EnemySaves({
	batch,
	onAnswer,
	onRefresh,
}: {
	batch: readonly VTTSaveRequest[];
	onAnswer: RequestProps["onAnswer"];
	onRefresh: () => Promise<void>;
}) {
	const tokens = useVTTStore((state) => state.tokens);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(false);
	const enemies = batch.filter((request) => {
		const token = tokens.find(({ id }) => id === request.token_id);
		return (
			request.total === null &&
			request.concentration_damage == null &&
			token &&
			!isHeroToken(token)
		);
	});
	if (enemies.length < 2 && !busy && !error) return null;
	const bare = enemies.some(({ token_id }) => !tokenCharacter(token_id));
	async function rollAll() {
		const client = getSupabase();
		if (!client || busy) return;
		setBusy(true);
		setError(false);
		let failed = false;
		for (const request of enemies) {
			const character = tokenCharacter(request.token_id);
			const ability = SAVING_THROWS_LIST.find(
				({ key }) => key === request.ability,
			);
			const modifier =
				character && ability
					? sheetSavingThrow(character, characterStats(character), ability.key)
					: 0;
			onAnswer(request.id);
			answeredHere(request.id);
			try {
				const { data, error } = await client.rpc("answer_vtt_save", {
					p_request_id: request.id,
					p_mode: "normal",
					p_modifier: modifier,
				});
				const total = (data as { total?: unknown } | null)?.total;
				if (error || typeof total !== "number") throw new Error();
				revealSaveRow({
					...request,
					total,
					roll_id: (data as { roll_id?: unknown }).roll_id ?? null,
				});
			} catch {
				failed = true;
			}
		}
		setError(failed);
		setBusy(false);
		void onRefresh().catch(() => {});
	}
	return (
		<div className="space-y-1">
			{enemies.length > 0 && (
				<Button
					type="button"
					size="touch"
					className="w-full tabular-nums"
					disabled={busy}
					onClick={() => void rollAll()}
				>
					{busy
						? "Rolando…"
						: `Rolar pelas ${enemies.length} criaturas do mestre`}
				</Button>
			)}
			{bare && !busy && (
				<p className="px-1 text-xs text-muted-foreground">
					Criatura sem ficha rola com +0.
				</p>
			)}
			{error && (
				<p role="alert" className="px-1 text-xs text-destructive">
					Parte dos testes não foi confirmada. Os que faltam continuam aqui.
				</p>
			)}
		</div>
	);
}

function hasPending(batch: readonly VTTSaveRequest[]) {
	return batch.some(({ total }) => total === null);
}

// O tamanho muda ao responder, recolher o histórico ou usar um dado físico.
// Mantém os controles da ficha junto ao painel sem ocupar o centro do mapa.
function reserveSaveSpace(panel: HTMLDetailsElement | null) {
	const surface = panel?.closest<HTMLElement>(".vtt-surface");
	if (!panel || !surface || typeof ResizeObserver === "undefined") return;
	const measure = () => {
		surface.style.setProperty(
			"--vtt-saves-panel-height",
			`${panel.offsetHeight}px`,
		);
	};
	measure();
	const observer = new ResizeObserver(measure);
	observer.observe(panel);
	return () => {
		observer.disconnect();
		surface.style.removeProperty("--vtt-saves-panel-height");
	};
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
	const sceneId = useVTTStore((state) => state.activeSceneId);
	const [submitted, setSubmitted] = useState<string>();
	const [closed, setClosed] = useState(readClosed);
	const follows = useSpellFollow((state) => state.casts);
	const noDamage = (request: VTTSaveRequest) => {
		const plan = selectFollowOfBatch(request)({ casts: follows })?.plan;
		return Boolean(plan && !plan.damage);
	};
	const place = useSavesPlace();
	const answer = requests.find(({ id }) => id === submitted);
	const answerInAir = useRollInAir(answer?.roll_id);
	function close(batchId: string) {
		const next = [...closed, batchId].slice(-100);
		setClosed(next);
		try {
			localStorage.setItem(CLOSED_KEY, JSON.stringify(next));
		} catch {
			// Sem armazenamento, vale até recarregar.
		}
	}
	const visibleIds = new Set(
		tokens
			.filter(
				(token) =>
					token.sceneId === sceneId &&
					token.layer !== "map" &&
					(isGM || (!token.isHidden && token.layer !== "gm")),
			)
			.map(({ id }) => id),
	);
	const batches = new Map<string, VTTSaveRequest[]>();
	let unanswered = 0;
	let recent: string | undefined;
	for (const request of requests) {
		if (
			request.cancelled ||
			request.scene_id !== sceneId ||
			!visibleIds.has(request.token_id)
		)
			continue;
		if (request.total === null) unanswered++;
		else if (request.id === submitted)
			recent = answerInAir
				? "Rolando…"
				: `${outcomeLabel(request, request.total)} · ${request.total}${request.physical ? " · Dado físico" : ""}`;
		const batch = batches.get(request.batch_id);
		if (batch) batch.push(request);
		else batches.set(request.batch_id, [request]);
	}
	if (!batches.size) return null;
	// O resolvido continua no histórico da mesa. Aqui fica só o que espera
	// alguém, e para o jogador a resposta que ele acabou de dar.
	const ordered = [...batches.values()]
		.filter(
			(batch) =>
				(!closed.includes(batch[0].batch_id) || hasPending(batch)) &&
				(needsAction(batch, canCancel, noDamage) ||
					(!canCancel &&
						batch.some(
							({ id, damage_applied }) =>
								id === submitted && damage_applied == null,
						))),
		)
		.sort((a, b) => Number(hasPending(b)) - Number(hasPending(a)));
	if (!ordered.length) return null;
	const summary = !canCancel && unanswered === 0 ? recent : undefined;

	return (
		<details
			ref={reserveSaveSpace}
			data-vtt-saves=""
			open={canCancel || unanswered > 0}
			className={cn(
				"group/saves pointer-events-auto absolute bottom-24 z-[35] w-[min(23rem,calc(100%-1.5rem))] rounded-2xl border border-border/70 bg-card/95 shadow-xl backdrop-blur-md",
				place,
			)}
		>
			<summary className="min-h-[44px] cursor-pointer select-none rounded-2xl px-3 py-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-primary">
				<span
					className={summary ? "hidden group-open/saves:inline" : undefined}
				>
					Salvaguardas da cena
				</span>
				{summary && (
					<span
						aria-live="polite"
						className="text-xs tabular-nums group-open/saves:hidden"
					>
						{summary}
					</span>
				)}
				{unanswered > 0 && (
					<span className="ml-1 text-xs tabular-nums text-muted-foreground">
						{unanswered} {unanswered === 1 ? "pendente" : "pendentes"}
					</span>
				)}
			</summary>
			<div className="max-h-[var(--vtt-saves-height,38dvh)] space-y-2 overflow-auto overscroll-contain px-2 pb-2">
				{ordered.map((batch, index) => (
					<SaveBatch
						key={batch[0].batch_id}
						batch={batch}
						older={index > 0 && !hasPending(batch)}
						canCancel={canCancel}
						onRefresh={onRefresh}
						onAnswer={setSubmitted}
						onImpact={onImpact}
						onClose={close}
					/>
				))}
			</div>
		</details>
	);
}

const clock = new Intl.DateTimeFormat("pt-BR", {
	hour: "2-digit",
	minute: "2-digit",
});

function SaveBatch({
	batch,
	older,
	onAnswer,
	onRefresh,
	onImpact,
	canCancel,
	onClose,
}: {
	batch: VTTSaveRequest[];
	/** Pedido anterior já respondido: fica em uma linha até alguém abrir. */
	older: boolean;
	onAnswer: RequestProps["onAnswer"];
	onRefresh: () => Promise<void>;
	canCancel: boolean;
	onImpact?: ImpactHandler;
	onClose: (batchId: string) => void;
}) {
	const anyPending = hasPending(batch);
	const [cancelError, setCancelError] = useState(false);
	const [cancelling, setCancelling] = useState(false);
	const first = batch[0];
	const [opened, setOpened] = useState(false);
	const folded = older && !opened;
	const inAir = useAnyRollInAir(batch.map(({ roll_id }) => roll_id));
	const names = useVTTStore((state) =>
		batch
			.slice(0, 2)
			.map(
				({ token_id }) =>
					state.tokens.find(({ id }) => id === token_id)?.name ?? "Miniatura",
			)
			.join(", "),
	);
	const date = new Date(first.created_at);
	const askedAt = Number.isNaN(date.getTime()) ? "" : clock.format(date);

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
				<div className="min-w-0 flex flex-wrap items-baseline gap-x-2 text-xs">
					<h3 className="min-w-0 truncate font-semibold text-foreground">
						{first.label}
					</h3>
					{askedAt && (
						<time
							dateTime={first.created_at}
							className="tabular-nums text-muted-foreground"
						>
							{askedAt}
						</time>
					)}
					{folded && (
						<span className="basis-full truncate text-muted-foreground">
							{names}
							{batch.length > 2 && ` e mais ${batch.length - 2}`}
						</span>
					)}
					{first.concentration_damage != null && (
						<span className="font-semibold tabular-nums">
							{first.concentration_damage} de dano
						</span>
					)}
				</div>
				{canCancel && anyPending && (
					<Button
						type="button"
						variant="ghost"
						size="touch"
						className="px-1.5 text-xs"
						disabled={cancelling}
						onClick={() => void cancel()}
					>
						{first.concentration_damage != null
							? "Cancelar"
							: "Cancelar pendentes"}
					</Button>
				)}
				{folded && (
					<Button
						type="button"
						variant="ghost"
						size="touch"
						className="ml-auto px-1.5 text-xs"
						aria-label={`Abrir ${first.label} de ${askedAt}`}
						onClick={() => setOpened(true)}
					>
						Abrir
					</Button>
				)}
				{!anyPending && (
					<Button
						type="button"
						variant="ghost"
						size="touch"
						className="px-1.5 text-xs"
						title="Tirar da tela. O resultado continua no histórico."
						onClick={() => onClose(first.batch_id)}
					>
						Concluir
					</Button>
				)}
			</header>
			{cancelError && (
				<p role="alert" className="text-xs text-destructive">
					Não foi possível cancelar os pedidos.
				</p>
			)}
			{canCancel && (
				<EnemySaves batch={batch} onAnswer={onAnswer} onRefresh={onRefresh} />
			)}
			{canCancel &&
				!anyPending &&
				!folded &&
				!inAir &&
				batch.every(
					({ damage_applied, concentration_damage }) =>
						damage_applied == null && concentration_damage == null,
				) && (
					<VTTAreaDamageReview
						batch={batch}
						onRefresh={onRefresh}
						onImpact={onImpact}
					/>
				)}
			{!folded && (
				<ul className="space-y-1">
					{[...batch]
						.sort((a, b) => Number(a.total !== null) - Number(b.total !== null))
						.map((request) => (
							<SaveRequest
								key={request.id}
								request={request}
								onAnswer={onAnswer}
								onRefresh={onRefresh}
							/>
						))}
				</ul>
			)}
		</section>
	);
}
