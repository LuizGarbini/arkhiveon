import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { hasSpellSlots, pickSlotFor, slotsRemaining } from "@/core/rules";
import type { SlotPool, SlotResult } from "@/lib/spell-slot-changes";
import type { Spell, SpellSlotsState } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { useSpellFxStore } from "@/lib/vtt/spell-fx/store";
import { useVTTStore } from "@/lib/vtt/vtt-store";

/** "free" é a escolha explícita de não gastar espaço. */
type Choice = SlotPool | "free";
export type CastDraft = {
	eventId: string;
	choice: Choice | null;
	targetIds: string[];
	share: boolean;
	/** O pedido saiu e a resposta se perdeu: só vale repetir igual. */
	error?: { message: string; uncertain: boolean };
};
export type CastRequest = Omit<CastDraft, "error" | "choice"> & {
	slot: SlotPool | null;
	slotLevel: number | null;
};

const MAX_TARGETS = 20;

/** Espaços que servem para a magia e ainda têm saldo, do menor para o maior. */
export function castOptions(slots: SpellSlotsState, spellLevel: number) {
	const options: {
		id: SlotPool;
		level: number;
		left: number;
		total: number;
		label: string;
	}[] = [];
	for (let level = spellLevel; level <= 9; level++) {
		const entry = slots.slots[String(level)];
		if (entry && slotsRemaining(entry) > 0)
			options.push({
				id: String(level),
				level,
				left: slotsRemaining(entry),
				total: entry.total,
				label: `Nível ${level}`,
			});
	}
	const { pact } = slots;
	if (pact && pact.level >= spellLevel && slotsRemaining(pact) > 0)
		options.push({
			id: "pact",
			level: pact.level,
			left: slotsRemaining(pact),
			total: pact.total,
			label: `Pacto, nível ${pact.level}`,
		});
	return options;
}

export function newCastDraft(slots: SpellSlotsState, level: number): CastDraft {
	const best = level > 0 ? pickSlotFor(slots, level) : null;
	return {
		eventId: crypto.randomUUID(),
		// Sem saldo, nada vem marcado: conjurar de graça é sempre uma escolha.
		choice:
			best !== null
				? String(best)
				: level === 0 || !hasSpellSlots(slots)
					? "free"
					: null,
		targetIds: [],
		share: true,
	};
}

/** A mesa só calcula quem está à vista enquanto este painel existe. */
const reveal = (node: HTMLElement | null) =>
	node?.scrollIntoView?.({ block: "nearest" });
const revealFooter = (node: HTMLElement | null) =>
	reveal((node?.nextElementSibling as HTMLElement | null) ?? node);
const open = (node: HTMLElement | null) => {
	reveal(node);
	useSpellFxStore.setState({ picking: true, sight: null });
	return () => useSpellFxStore.setState({ picking: false, sight: null });
};

const chip = (active: boolean) =>
	cn(
		"min-h-11 cursor-pointer select-none rounded-lg border px-3 text-left text-xs transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50",
		active
			? "border-primary/50 bg-primary/15 text-foreground"
			: "border-white/[0.08] bg-black/25 text-muted-foreground [@media(hover:hover)]:hover:bg-white/[0.05] [@media(hover:hover)]:hover:text-foreground",
	);

/**
 * Confirmação da magia, logo abaixo dela. Abrir, escolher e cancelar não gastam
 * nada: só o botão de lançar envia o pedido.
 */
export function SpellCastPanel({
	spell,
	level,
	slots,
	draft,
	casterTokenId,
	isStaff,
	marksArea = false,
	onChange,
	onCast,
	onDone,
	onClose,
}: {
	spell: Spell;
	level: number;
	slots: SpellSlotsState;
	draft: CastDraft;
	casterTokenId?: string;
	isStaff: boolean;
	/** No celular, lançar já leva ao mapa para marcar a área. */
	marksArea?: boolean;
	onChange: (draft: CastDraft) => void;
	onCast: (request: CastRequest) => Promise<SlotResult>;
	onDone: (message: string) => void;
	onClose: () => void;
}) {
	const [sending, setSending] = useState(false);
	const tokens = useVTTStore((state) => state.tokens);
	const sceneId = useVTTStore((state) => state.activeSceneId);
	const sight = useSpellFxStore((state) => state.sight);
	const options = castOptions(slots, level);
	const uncertain = draft.error?.uncertain === true;
	// Depois de uma resposta perdida o espaço pode já ter saído daqui: o pedido
	// repetido vale pelo id, não pelo saldo que a tela mostra.
	const chosen = options.find(({ id }) => id === draft.choice);
	const ready = draft.choice === "free" || Boolean(chosen) || uncertain;
	const locked = sending || uncertain;

	const seen = new Set(sight?.split(","));
	const targets = casterTokenId
		? tokens.filter(
				(token) =>
					token.sceneId === sceneId &&
					token.layer !== "map" &&
					(isStaff || seen.has(token.id)),
			)
		: [];
	const targetIds = draft.targetIds.filter((id) =>
		targets.some((token) => token.id === id),
	);

	const confirm = async () => {
		if (!ready || sending) return;
		setSending(true);
		const slot = draft.choice === "free" ? null : draft.choice;
		const result = await onCast({
			eventId: draft.eventId,
			slot,
			slotLevel:
				slot === "pact" ? (slots.pact?.level ?? null) : Number(slot) || null,
			targetIds: uncertain ? draft.targetIds : targetIds,
			share: draft.share,
		});
		setSending(false);
		if (result.ok) {
			onDone(`${spell.name} foi lançada.`);
			return;
		}
		onChange({
			...draft,
			targetIds: uncertain ? draft.targetIds : targetIds,
			// Recusa definitiva: a próxima tentativa é outro pedido.
			eventId: result.uncertain ? draft.eventId : crypto.randomUUID(),
			error: result,
		});
	};

	const cost = uncertain
		? "O mesmo pedido será repetido."
		: level === 0
			? "Truque: não gasta espaço."
			: draft.choice === "free"
				? "Nenhum espaço será gasto."
				: chosen
					? `Gasta 1 espaço (${chosen.label.toLowerCase()}). Depois sobram ${chosen.left - 1} de ${chosen.total}.`
					: "Escolha como pagar a magia.";

	return (
		<section
			ref={open}
			aria-label={`Lançar ${spell.name}`}
			aria-busy={sending}
			onKeyDown={(event) => {
				if (event.key !== "Escape" || sending) return;
				event.stopPropagation();
				onClose();
			}}
			className="mb-3 flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/[0.05] p-3"
		>
			{level > 0 ? (
				<fieldset className="m-0 min-w-0 border-0 p-0" disabled={locked}>
					<legend className="mb-1.5 text-[11px] font-medium text-muted-foreground">
						Espaço de magia
					</legend>
					<div className="flex flex-wrap gap-1.5">
						{options.map((option) => (
							<button
								key={option.id}
								type="button"
								aria-pressed={draft.choice === option.id}
								className={chip(draft.choice === option.id)}
								onClick={() =>
									onChange({ ...draft, choice: option.id, error: undefined })
								}
							>
								<span className="block font-medium">{option.label}</span>
								<span className="block tabular-nums opacity-80">
									{option.left} de {option.total}
								</span>
							</button>
						))}
						<button
							type="button"
							aria-pressed={draft.choice === "free"}
							className={chip(draft.choice === "free")}
							onClick={() =>
								onChange({ ...draft, choice: "free", error: undefined })
							}
						>
							<span className="block font-medium">Sem gastar espaço</span>
							<span className="block opacity-80">ritual, item ou PM</span>
						</button>
					</div>
				</fieldset>
			) : null}

			{targets.length > 0 && !marksArea ? (
				<fieldset className="m-0 min-w-0 border-0 p-0" disabled={locked}>
					<legend className="mb-1.5 text-[11px] font-medium text-muted-foreground">
						Alvos na mesa (opcional)
					</legend>
					<div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto p-0.5">
						{targets.map((token) => {
							const active = targetIds.includes(token.id);
							return (
								<button
									key={token.id}
									type="button"
									aria-pressed={active}
									disabled={!active && targetIds.length >= MAX_TARGETS}
									className={chip(active)}
									onClick={() =>
										onChange({
											...draft,
											error: undefined,
											targetIds: active
												? targetIds.filter((id) => id !== token.id)
												: [...targetIds, token.id],
										})
									}
								>
									{token.name}
									{token.id === casterTokenId ? " (você)" : ""}
								</button>
							);
						})}
					</div>
				</fieldset>
			) : null}

			{isStaff && casterTokenId ? (
				// biome-ignore lint/a11y/noLabelWithoutControl: o Checkbox é o controle
				<label className="flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-xs text-muted-foreground">
					<Checkbox
						checked={draft.share}
						disabled={locked}
						onCheckedChange={(share) => onChange({ ...draft, share })}
					/>
					Mostrar o efeito para a mesa
				</label>
			) : null}

			<p className="text-xs text-foreground/90 tabular-nums">{cost}</p>
			{draft.error ? (
				// Aparece acima dos botões e traz os dois para a vista.
				<p
					ref={revealFooter}
					role="alert"
					className="text-xs font-medium text-destructive"
				>
					{draft.error.message}
				</p>
			) : null}
			<div className="flex flex-wrap justify-end gap-2">
				<Button
					type="button"
					variant="ghost"
					className="min-h-11"
					disabled={sending}
					onClick={onClose}
				>
					{uncertain ? "Fechar" : "Cancelar"}
				</Button>
				<Button
					type="button"
					className="min-h-11"
					disabled={!ready || sending}
					onClick={confirm}
				>
					{sending
						? "Lançando…"
						: draft.error
							? "Tentar de novo"
							: marksArea
								? "Lançar e marcar a área"
								: "Lançar agora"}
				</Button>
			</div>
		</section>
	);
}
