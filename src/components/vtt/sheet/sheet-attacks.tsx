import { type CSSProperties, useMemo, useRef, useState } from "react";
import { useIsPhone } from "@/components/character-sheet/view/number-detail";
import { OriginChipItem } from "@/components/character-sheet/view/ui-primitives";
import { Button } from "@/components/ui/button";
import {
	DAMAGE_TYPE_LABELS,
	describeSpellOrigin,
	type EffectiveStats,
	formatModifier,
	hasSpellSlots,
	pickSlotFor,
	slotsRemaining,
	spellSlotsOf,
} from "@/core/rules";
import type {
	Character,
	Item,
	Spell,
	SpellSlotsState,
} from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { setSpellNext, useSpellNext } from "@/lib/vtt/spell-next";
import { planHasNext, spellPlan } from "@/lib/vtt/spell-plan";
import {
	ArcaneShieldGlyph,
	BowTargetGlyph,
	CrossedBladesGlyph,
	SpellRuneGlyph,
} from "./sheet-icons";
import type { SheetRolls } from "./sheet-types";
import {
	type CastDraft,
	type CastRequest,
	newCastDraft,
	SpellCastPanel,
} from "./spell-cast-panel";
import { markSpellArea, SpellNextPanel } from "./spell-next-panel";
import type { SheetResourceApi } from "./use-sheet-resources";
import { useSheetWeaponAttacks } from "./use-sheet-weapon-attacks";

const pill =
	"min-h-9 [@media(pointer:coarse)]:min-h-11 cursor-pointer select-none rounded-lg border px-2.5 font-mono text-xs font-semibold tabular-nums shadow-[inset_0_1px_0_oklch(1_0_0/0.06)] transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50";

function spellLevelTitle(level: number) {
	return level === 0 ? "Truques" : `Nível ${level}`;
}

/** "Ação · 36 m · evocação": o que a ficha sabe sobre a magia. */
function spellSubtitle(spell: Spell) {
	return [spell.casting_time, spell.range, spell.school]
		.map((part) => part?.trim())
		.filter(Boolean)
		.join(" · ");
}

/** O que o cabeçalho do nível diz sobre os espaços: restam, ou de onde sai o espaço. */
function levelHint(level: number, slots: SpellSlotsState): string {
	if (level === 0) return "à vontade";
	const entry = slots.slots[String(level)];
	if (entry && slotsRemaining(entry) > 0) {
		return `${slotsRemaining(entry)} de ${entry.total} espaços`;
	}
	const pick = pickSlotFor(slots, level);
	if (pick === "pact" && slots.pact) {
		return `usa espaço de Pacto (nível ${slots.pact.level})`;
	}
	if (typeof pick === "number") return `usa espaço de nível ${pick}`;
	if (entry) return `0 de ${entry.total} espaços`;
	return hasSpellSlots(slots) ? "sem espaços" : "";
}

function EmptyWeapons({
	compact,
	onOpenEquipment,
}: {
	/** Quem vive de magia não pode rolar a tela por causa de um aviso. */
	compact: boolean;
	onOpenEquipment?: () => void;
}) {
	if (compact)
		return (
			<div className="flex items-center justify-between gap-2 pl-1 text-xs text-muted-foreground">
				Nenhuma arma equipada
				{onOpenEquipment && (
					<Button
						type="button"
						size="touch"
						variant="ghost"
						className="px-2.5 text-xs"
						onClick={onOpenEquipment}
					>
						Abrir equipamento
					</Button>
				)}
			</div>
		);
	return (
		<div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-white/[0.1] bg-black/25 px-5 py-7 text-center shadow-[inset_0_1px_0_oklch(1_0_0/0.03)]">
			<span className="flex size-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-primary/85 shadow-[inset_0_1px_0_oklch(1_0_0/0.06)]">
				<CrossedBladesGlyph className="size-5" />
			</span>
			<div>
				<p className="text-sm font-semibold">Nenhuma arma equipada</p>
				<p className="mx-auto mt-1 max-w-[16rem] text-xs text-muted-foreground">
					Equipe uma arma com dano cadastrado para ver acerto e dano aqui.
				</p>
			</div>
			{onOpenEquipment && (
				<Button
					type="button"
					variant="outline"
					className="group min-h-10 gap-2 rounded-lg border-white/[0.09] bg-linear-to-b from-white/[0.04] to-black/30 text-xs font-medium shadow-[inset_0_1px_0_oklch(1_0_0/0.07)] hover:border-primary/40 hover:bg-primary/10 hover:text-primary [@media(pointer:coarse)]:min-h-11"
					onClick={onOpenEquipment}
				>
					<ArcaneShieldGlyph className="t-icon-spring size-3.5" />
					Abrir equipamento
				</Button>
			)}
		</div>
	);
}

// Pedidos cuja resposta se perdeu. Ficam fora do componente: trocar de aba ou
// fechar a ficha não pode transformar a repetição num segundo gasto.
const unanswered = new Map<string, CastDraft>();

/**
 * Ataques das armas equipadas (acerto e dano vão para o chat da mesa), o ataque
 * e a CD de magia, e as magias da ficha por nível. Lançar abre a confirmação, já
 * com o espaço do nível marcado (sem ele, o de Pacto ou o mais próximo acima).
 */
export function AttacksTab({
	character,
	stats,
	itemsById,
	rolls,
	resources,
	onOpenEquipment,
}: {
	character: Character;
	stats: EffectiveStats;
	itemsById: ReadonlyMap<string, Item>;
	rolls: SheetRolls;
	resources: SheetResourceApi;
	onOpenEquipment?: () => void;
}) {
	const attacks = useSheetWeaponAttacks(character, stats, itemsById);

	const slots = spellSlotsOf(character);
	const spells = useMemo(() => {
		const byLevel = new Map<number, Spell[]>();
		for (const spell of character.spellsList ?? []) {
			const level = Math.max(0, Math.min(9, Math.trunc(spell.level) || 0));
			byLevel.set(level, [...(byLevel.get(level) ?? []), spell]);
		}
		return [...byLevel.entries()].sort((a, b) => a[0] - b[0]);
	}, [character.spellsList]);
	const spellAttack = stats.spellAttack.total;
	const spellDc = stats.spellDc.total;
	const hasSpellAttack =
		spellAttack !== 0 || stats.spellAttack.parts.length > 0;
	const hasSpellDc = spellDc > 0 || stats.spellDc.parts.length > 0;
	const hasCasting = hasSpellAttack || hasSpellDc || spells.length > 0;
	const spellOriginParts = [
		...stats.spellAttack.parts.map((part) =>
			describeSpellOrigin("attack", part),
		),
		...stats.spellDc.parts.map((part) => describeSpellOrigin("dc", part)),
	];
	const seenOrigins = new Map<string, number>();
	const spellOrigins = spellOriginParts.map((origin) => {
		const count = (seenOrigins.get(origin.label) ?? 0) + 1;
		seenOrigins.set(origin.label, count);
		return {
			key: count === 1 ? origin.label : `${origin.label}#${count}`,
			...origin,
		};
	});

	const [casting, setCasting] = useState<{
		spellId: string;
		draft: CastDraft;
	} | null>(null);
	const sheetKey =
		(resources.independent && resources.casterTokenId) || character.id;
	const next = useSpellNext((state) => state.byOwner[sheetKey]);
	const [announcement, setAnnouncement] = useState("");
	const isPhone = useIsPhone();
	/** Ficha da campanha assina as rolagens; a cópia de ficha não. */
	const signs = resources.independent ? null : character.id;
	const planOf = (spell: Spell, slotLevel: number | null) =>
		spellPlan({
			spell,
			slotLevel,
			character,
			dc: spellDc,
			attack: spellAttack,
		});
	const castButtons = useRef(new Map<string, HTMLButtonElement>());
	const draftKey = (spell: Spell) => `${sheetKey}:${spell.id}`;
	const openCast = (spell: Spell) => {
		setAnnouncement("");
		setSpellNext(sheetKey, null);
		setCasting({
			spellId: spell.id,
			draft:
				unanswered.get(draftKey(spell)) ?? newCastDraft(slots, spell.level),
		});
	};
	// A repetição fica guardada antes do envio: se a ficha fechar no meio, o
	// próximo toque em Lançar retoma o mesmo id.
	const sendCast = async (
		spell: Spell,
		draft: CastDraft,
		request: CastRequest,
	) => {
		const key = draftKey(spell);
		unanswered.set(key, {
			...draft,
			targetIds: request.targetIds,
			error: {
				message: "O último pedido desta magia ficou sem resposta.",
				uncertain: true,
			},
		});
		const result = await resources.cast(spell, request);
		if (result.ok || !result.uncertain) unanswered.delete(key);
		if (result.ok) {
			const plan = planOf(spell, request.slotLevel);
			if (planHasNext(plan))
				setSpellNext(sheetKey, { spellId: spell.id, plan });
			if (isPhone && plan.area)
				markSpellArea(plan, signs, resources.casterTokenId, true);
		}
		return result;
	};
	const closeCast = (spell: Spell) => {
		setCasting(null);
		castButtons.current.get(spell.id)?.focus();
	};

	return (
		<div className="flex flex-col gap-5">
			<section
				aria-label="Armas"
				className={cn(!attacks.length && spells.length > 0 && "order-last")}
			>
				{attacks.length === 0 ? (
					<EmptyWeapons
						compact={spells.length > 0}
						onOpenEquipment={onOpenEquipment}
					/>
				) : (
					<div>
						<ul className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.07] bg-linear-to-b from-white/[0.025] to-black/25 px-3 shadow-[inset_0_1px_0_oklch(1_0_0/0.04)]">
							{attacks.map(({ attack, ranged }, index) => (
								<li
									key={attack.itemId}
									style={
										{ "--stagger-index": Math.min(index, 7) } as CSSProperties
									}
									className="group t-stagger-item grid grid-cols-[2.25rem_minmax(0,1fr)_auto_auto] items-center gap-2.5 py-2.5"
								>
									<span className="flex size-9 items-center justify-center rounded-lg border border-white/[0.08] bg-black/35 text-primary/85 shadow-[inset_0_1px_0_oklch(1_0_0/0.06)] transition-colors duration-150 group-hover:border-primary/25">
										{ranged ? (
											<BowTargetGlyph className="t-icon-spring size-4" />
										) : (
											<CrossedBladesGlyph className="t-icon-spring size-4" />
										)}
									</span>
									<div className="min-w-0">
										<h4 className="truncate text-[13px] font-semibold">
											{attack.name}
										</h4>
										<p className="truncate text-xs text-muted-foreground">
											{attack.types
												.map((t) => DAMAGE_TYPE_LABELS[t].toLowerCase())
												.join(" / ")}
											{ranged ? " · usa munição" : ""}
										</p>
									</div>
									<button
										type="button"
										disabled={rolls.rolling}
										aria-label={`Rolar acerto de ${attack.name} (${formatModifier(attack.attackBonus)})`}
										onClick={() =>
											rolls.check(`${attack.name} · Ataque`, attack.attackBonus)
										}
										className={cn(
											pill,
											"min-w-13 border-primary/35 bg-linear-to-b from-primary/18 to-primary/8 text-primary [@media(hover:hover)]:hover:border-primary/50 [@media(hover:hover)]:hover:bg-primary/20",
										)}
									>
										{formatModifier(attack.attackBonus)}
									</button>
									<button
										type="button"
										disabled={rolls.rolling}
										aria-label={`Rolar dano de ${attack.name} (${attack.formula})`}
										onClick={() =>
											rolls.formula(`${attack.name} · Dano`, attack.formula)
										}
										className={cn(
											pill,
											"min-w-16 border-white/[0.08] bg-linear-to-b from-white/[0.04] to-black/30 text-foreground [@media(hover:hover)]:hover:border-white/[0.15] [@media(hover:hover)]:hover:bg-white/[0.06]",
										)}
									>
										{attack.formula}
									</button>
								</li>
							))}
						</ul>
						<p className="mt-2 text-right text-[11px] text-muted-foreground/80">
							acerto e dano vão para o chat da mesa
						</p>
					</div>
				)}
			</section>

			{hasCasting ? (
				<section aria-label="Magias" className="space-y-3.5">
					<output className="sr-only">{announcement}</output>
					{hasSpellAttack || hasSpellDc ? (
						<div className="space-y-1.5">
							<dl className="flex items-stretch gap-3 rounded-xl border border-white/[0.07] bg-linear-to-b from-white/[0.025] to-black/25 p-2.5 shadow-[inset_0_1px_0_oklch(1_0_0/0.04)]">
								<button
									type="button"
									disabled={rolls.rolling || spellAttack === 0}
									aria-label={`Rolar ataque de magia (${formatModifier(spellAttack)})`}
									onClick={() => rolls.check("Ataque de magia", spellAttack)}
									className="relative flex w-[4.75rem] shrink-0 cursor-pointer select-none flex-col items-center justify-center overflow-hidden rounded-lg border border-primary/35 bg-linear-to-b from-primary/16 to-primary/8 py-2 shadow-[inset_0_1px_0_oklch(1_0_0/0.08)] transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default [@media(hover:hover)]:hover:border-primary/50 [@media(hover:hover)]:hover:bg-primary/20"
								>
									<SpellRuneGlyph className="pointer-events-none absolute -top-2 -right-2 size-12 text-primary/[0.09]" />
									<dd className="relative font-mono text-[1.5rem] leading-none font-semibold text-foreground tabular-nums">
										{formatModifier(spellAttack)}
									</dd>
									<dt className="relative mt-1 text-[10.5px] font-medium text-primary/90">
										Ataque
									</dt>
								</button>
								<div className="flex min-w-0 flex-1 items-center gap-6 rounded-lg bg-black/25 px-3.5 py-2 ring-1 ring-white/[0.06]">
									<div>
										<dd className="font-mono text-[1.05rem] leading-tight font-semibold text-foreground tabular-nums">
											{hasSpellDc ? spellDc : "—"}
										</dd>
										<dt className="mt-0.5 text-[11px] text-muted-foreground">
											CD de salvaguarda
										</dt>
									</div>
								</div>
							</dl>
							{spellOrigins.length > 0 ? (
								<ul
									aria-label="Origem do ataque e da CD de magia"
									className="flex w-full min-w-0 max-w-full flex-wrap gap-1.5"
								>
									{spellOrigins.map((chip) => (
										<OriginChipItem
											key={chip.key}
											text={chip.text}
											label={chip.label}
											prefix={chip.prefix}
											name={chip.name}
											modifier={chip.modifier}
											className="border-border/70 bg-card/60 text-[11px]"
										/>
									))}
								</ul>
							) : null}
						</div>
					) : null}

					{spells.length === 0 ? (
						<p className="text-xs text-muted-foreground">
							Nenhuma magia cadastrada na ficha.
						</p>
					) : (
						spells.map(([level, list]) => {
							return (
								<div key={level} className="space-y-1.5">
									<div className="flex items-baseline justify-between gap-2">
										<h3 className="text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
											{spellLevelTitle(level)}
										</h3>
										<span className="text-[11px] text-muted-foreground/80 tabular-nums">
											{levelHint(level, slots)}
										</span>
									</div>
									<ul className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.07] bg-linear-to-b from-white/[0.025] to-black/25 px-3 shadow-[inset_0_1px_0_oklch(1_0_0/0.04)]">
										{list.map((spell, index) => {
											const open = casting?.spellId === spell.id;
											return (
												<li
													key={spell.id}
													style={
														{
															"--stagger-index": Math.min(index, 7),
														} as CSSProperties
													}
													className="group t-stagger-item"
												>
													<div className="flex items-center gap-3 py-2.5">
														<span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-black/35 text-primary/85 shadow-[inset_0_1px_0_oklch(1_0_0/0.06)] transition-colors duration-150 group-hover:border-primary/25">
															<SpellRuneGlyph className="t-icon-spring size-3.5" />
														</span>
														<div className="min-w-0 flex-1">
															<p className="truncate text-[13px] font-semibold">
																{spell.name}
															</p>
															<p className="truncate text-xs text-muted-foreground">
																{spellSubtitle(spell)}
															</p>
														</div>
														{resources.canEdit ? (
															<button
																type="button"
																ref={(node) => {
																	if (node)
																		castButtons.current.set(spell.id, node);
																	else castButtons.current.delete(spell.id);
																}}
																aria-label={`Lançar ${spell.name}`}
																aria-expanded={open}
																onClick={() =>
																	open ? closeCast(spell) : openCast(spell)
																}
																className={cn(
																	pill,
																	"border-white/[0.08] bg-linear-to-b from-white/[0.04] to-black/30 px-3 font-sans text-xs font-medium text-foreground [@media(hover:hover)]:hover:border-primary/40 [@media(hover:hover)]:hover:bg-primary/10 [@media(hover:hover)]:hover:text-primary",
																)}
															>
																Lançar
															</button>
														) : null}
													</div>
													{open && casting ? (
														<SpellCastPanel
															spell={spell}
															level={level}
															slots={slots}
															draft={casting.draft}
															casterTokenId={resources.casterTokenId}
															isStaff={resources.isStaff}
															marksArea={
																isPhone && Boolean(planOf(spell, null).area)
															}
															onChange={(draft) =>
																setCasting({ spellId: spell.id, draft })
															}
															onCast={(request) =>
																sendCast(spell, casting.draft, request)
															}
															onDone={(message) => {
																setAnnouncement(message);
																closeCast(spell);
															}}
															onClose={() => closeCast(spell)}
														/>
													) : next?.spellId === spell.id ? (
														<SpellNextPanel
															plan={next.plan}
															rolls={rolls}
															characterId={signs}
															casterTokenId={resources.casterTokenId}
															onClose={() => setSpellNext(sheetKey, null)}
														/>
													) : null}
												</li>
											);
										})}
									</ul>
								</div>
							);
						})
					)}
				</section>
			) : null}
		</div>
	);
}
