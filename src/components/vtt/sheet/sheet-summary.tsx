import { useMemo } from "react";
import { MissingNumberNotice } from "@/components/character-sheet/equipment/equipment-slot-tile";
import { SavingThrowBonusEditor } from "@/components/character-sheet/view/saving-throw-bonus-editor";
import { OriginChipItem } from "@/components/character-sheet/view/ui-primitives";
import {
	calculateProficiencyBonus,
	characterAttributeScore,
	computePassivePerception,
	describeItemEffects,
	describeSpellOrigin,
	type EffectiveStats,
	formatModifier,
	formatSpeed,
	formatStatPart,
	isWeaponAbilityKey,
	speedUnitOf,
} from "@/core/rules";
import { ordemInitiativeText } from "@/lib/ordem/skills";
import { armorLabel } from "@/lib/sheet-labels";
import {
	type Character,
	getAttributeExtraInfo,
	getAttributeFullName,
} from "@/lib/store";
import type { SystemConfig } from "@/lib/systems";
import { cn } from "@/lib/utils";
import { abilityModifier } from "@/lib/vtt/combat";
import { ordemCheckPool } from "@/lib/vtt/keep-roll";
import { sheetSavingThrow } from "@/lib/vtt/sheet-saving-throws";
import { ArcaneShieldGlyph } from "./sheet-icons";
import { OrdemResourcesSection } from "./sheet-ordem";
import { SheetResources } from "./sheet-resources";
import type { SheetRolls } from "./sheet-types";
import { VisionSection } from "./sheet-vision";
import type { SheetResourceApi } from "./use-sheet-resources";

/** "12m" → número e unidade pequena ao lado ("12ft", "6sq"). */
function splitUnit(value: string): [string, string] {
	const [, number, unit] = /^([+-−]?[\d.]+)([^\dd].*)?$/.exec(value) ?? [
		"",
		value,
		"",
	];
	return [number ?? value, unit ?? ""];
}

/** A CA é o único número com moldura: é o que mais se consulta no combate. */
function ArmorClass({ value, label }: { value: number; label: string }) {
	return (
		<div className="relative flex w-[4.75rem] shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-primary/35 bg-linear-to-b from-primary/20 to-primary/5 py-2 shadow-[inset_0_1px_0_oklch(1_0_0/0.12),0_8px_20px_-8px_var(--primary-glow)]">
			<ArcaneShieldGlyph className="pointer-events-none absolute -right-2 -bottom-2 size-11 text-primary/20" />
			<dd className="relative z-10 font-display text-[1.75rem] leading-none font-semibold text-foreground tabular-nums">
				{value}
			</dd>
			<dt className="relative z-10 mt-1 text-[10.5px] font-medium text-primary/90">
				{label}
			</dt>
		</div>
	);
}

/** Os demais números ficam soltos, sem caixa: valor em cima, nome embaixo. */
function Vital({ value, label }: { value: string; label: string }) {
	const [number, unit] = splitUnit(value);
	return (
		<div className="min-w-0 rounded-lg bg-black/25 px-2.5 py-1.5 ring-1 ring-white/[0.06] shadow-[inset_0_1px_0_oklch(1_0_0/0.04)] transition-colors hover:bg-white/[0.04] hover:ring-white/[0.12]">
			<dd className="truncate font-mono text-[1rem] leading-tight font-semibold text-foreground tabular-nums">
				{number}
				{unit ? (
					<span className="ml-0.5 text-xs font-medium text-muted-foreground">
						{unit}
					</span>
				) : null}
			</dd>
			<dt className="mt-0.5 wrap-anywhere text-[11px] leading-snug text-muted-foreground">
				{label}
			</dt>
		</div>
	);
}

const touch = "[@media(pointer:coarse)]:min-h-11";

/**
 * Resumo: CA e números de combate, atributos com as salvaguardas na mesma
 * coluna (o modificador é o número grande: é o que se rola) e recursos.
 */
export function SummaryTab({
	character,
	config,
	stats,
	sceneUnit,
	showPassive,
	rolls,
	resources,
}: {
	character: Character;
	config: SystemConfig;
	stats: EffectiveStats;
	/** Unidade da cena ativa (m, ft, sq): o deslocamento aparece nela. */
	sceneUnit?: string | null;
	showPassive: boolean;
	rolls: SheetRolls;
	resources: SheetResourceApi;
}) {
	const proficiency =
		character.proficiencyBonus ||
		calculateProficiencyBonus(character.level || 1);
	const isDnd = character.system.startsWith("dnd");
	const isOrdem = character.system === "ordem";
	const showSpellDc = stats.spellDc.total > 0 || stats.spellDc.parts.length > 0;
	const attributes = config.attributes;
	const distanceUnit = speedUnitOf(character, config.speedUnit);
	const origins = useMemo(() => {
		const chips: {
			key: string;
			text: string;
			label: string;
			prefix?: string;
			name?: string;
			modifier?: string;
		}[] = [];
		const seen = new Map<string, number>();
		const push = (
			text: string,
			label = text,
			parts?: { prefix: string; name: string; modifier: string },
		) => {
			const count = (seen.get(label) ?? 0) + 1;
			seen.set(label, count);
			chips.push({
				key: count === 1 ? label : `${label}#${count}`,
				text,
				label,
				prefix: parts?.prefix,
				name: parts?.name,
				modifier: parts?.modifier,
			});
		};
		if (stats.ac.source === "items") {
			for (const part of stats.ac.parts) {
				if (part.kind !== "sheet") push(`CA ${formatStatPart(part)}`);
			}
		}
		if (stats.initiative.source === "items") {
			for (const part of stats.initiative.parts) {
				if (part.kind !== "sheet") push(`Init. ${formatStatPart(part)}`);
			}
		}
		for (const part of stats.speed.parts) {
			push(
				`Desloc. ${part.label} ${formatSpeed(part.value, distanceUnit, sceneUnit, { signed: true })}`,
			);
		}
		for (const part of stats.spellDc.parts) {
			const origin = describeSpellOrigin("dc", part);
			push(origin.text, origin.label, origin);
		}
		return chips;
	}, [stats, distanceUnit, sceneUnit]);
	const silentEquipped = useMemo(
		() =>
			stats.linked.filter(
				(link) =>
					link.entry.location === "equipped" &&
					describeItemEffects(link.item).length === 0,
			),
		[stats.linked],
	);

	return (
		<div className="space-y-4">
			<dl className="flex items-stretch gap-3 rounded-xl border border-white/[0.07] bg-linear-to-b from-white/[0.025] to-black/25 p-2.5 shadow-[inset_0_1px_0_oklch(1_0_0/0.05)]">
				<ArmorClass
					value={stats.ac.total}
					label={armorLabel(character.system)}
				/>
				<div className="grid min-w-0 flex-1 grid-cols-2 content-center gap-2 @[23rem]:grid-cols-3">
					<Vital
						value={
							ordemInitiativeText(character) ??
							formatModifier(stats.initiative.total)
						}
						label="Iniciativa"
					/>
					<Vital
						value={formatSpeed(
							stats.speed.total,
							speedUnitOf(character, config.speedUnit),
							sceneUnit,
						)}
						label="Desloc."
					/>
					{showPassive ? (
						<Vital
							value={String(
								computePassivePerception(
									character,
									stats.abilities.wisdom.total,
								),
							)}
							label="Passiva"
						/>
					) : null}
					{showSpellDc ? (
						<Vital value={String(stats.spellDc.total)} label="CD magia" />
					) : null}
					{isDnd ? (
						<Vital value={formatModifier(proficiency)} label="Proficiência" />
					) : null}
				</div>
			</dl>
			{isOrdem ? <OrdemResourcesSection character={character} /> : null}
			{origins.length > 0 ? (
				<ul
					aria-label="Origem dos números"
					className="flex w-full min-w-0 max-w-full flex-wrap gap-1.5"
				>
					{origins.map((chip) => (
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
			{silentEquipped.length > 0 ? (
				<ul
					aria-label="Itens sem número na ficha"
					className="flex flex-col gap-2"
				>
					{silentEquipped.map((link) => (
						<li key={link.entry.id}>
							<MissingNumberNotice item={link.item} />
						</li>
					))}
				</ul>
			) : null}

			<VisionSection
				character={character}
				config={config}
				sceneUnit={sceneUnit}
				resources={resources}
			/>

			<section aria-label="Atributos">
				<div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
					<h3 className="text-xs font-medium text-muted-foreground">
						Atributos
					</h3>
				</div>
				<div
					className="grid divide-x divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-black/30 shadow-[inset_0_1px_0_oklch(1_0_0/0.04)]"
					style={{
						gridTemplateColumns: `repeat(${Math.min(Math.max(attributes.length, 3), 6)}, minmax(0, 1fr))`,
					}}
				>
					{attributes.map((attr) => {
						const baseScore = characterAttributeScore(character, attr.key);
						const withItems =
							!isOrdem && isWeaponAbilityKey(attr.key)
								? stats.abilities[attr.key]
								: undefined;
						const score = withItems?.total ?? baseScore;
						// Em Ordem o atributo é o número de d20, sem modificador.
						const mod = isOrdem ? 0 : abilityModifier(score);
						const dicePool = isOrdem
							? getAttributeExtraInfo(score, character.system)
							: null;
						const fullName = getAttributeFullName(
							isOrdem ? attr.key : attr.label,
						);
						const saveAbility =
							isDnd && isWeaponAbilityKey(attr.key) ? attr.key : undefined;
						const hasSave = saveAbility !== undefined;
						const proficient = Boolean(
							hasSave && character.savingThrowProficiencies?.[attr.key],
						);
						const saveMod = hasSave
							? sheetSavingThrow(character, stats, saveAbility)
							: 0;
						return (
							<div key={attr.key} className="flex min-w-0 flex-col">
								<button
									type="button"
									disabled={rolls.rolling}
									aria-label={`Rolar ${fullName} (${dicePool ?? formatModifier(mod)})`}
									onClick={() =>
										isOrdem
											? rolls.check(
													attr.label,
													0,
													fullName,
													ordemCheckPool(score),
												)
											: rolls.check(attr.label, mod, fullName)
									}
									className={cn(
										"group flex min-h-[4.75rem] cursor-pointer select-none flex-col items-center justify-center gap-1 bg-linear-to-b from-white/[0.035] to-transparent px-1 pt-2.5 pb-2 text-center transition-[background-color,transform] duration-150 active:scale-[0.97] focus-visible:z-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 [@media(hover:hover)]:hover:from-primary/[0.14] [@media(hover:hover)]:hover:to-transparent",
										touch,
									)}
								>
									<span className="text-[10.5px] font-medium tracking-wide text-muted-foreground transition-colors group-hover:text-primary/90">
										{attr.label}
									</span>
									<span className="font-mono text-[1.25rem] leading-none font-semibold text-foreground tabular-nums">
										{isOrdem ? score : formatModifier(mod)}
									</span>
									<span
										title={
											withItems && withItems.delta !== 0
												? `Ficha ${baseScore}, itens ${withItems.delta > 0 ? "+" : ""}${withItems.delta}`
												: undefined
										}
										className={cn(
											"rounded px-1.5 py-px font-mono text-[10px] tabular-nums",
											withItems && withItems.delta > 0
												? "bg-primary/15 font-semibold text-primary ring-1 ring-primary/25"
												: "bg-white/[0.05] text-muted-foreground",
										)}
									>
										{dicePool ?? score}
									</span>
								</button>
								{hasSave ? (
									<button
										type="button"
										disabled={rolls.rolling}
										aria-label={`Rolar salvaguarda de ${fullName} (${formatModifier(saveMod)})`}
										onClick={() =>
											rolls.check(`Salvaguarda de ${fullName}`, saveMod)
										}
										className={cn(
											"group flex min-h-9 cursor-pointer select-none items-center justify-center gap-1 border-t border-white/[0.06] font-mono text-[11px] font-medium transition-[background-color,transform] duration-150 active:scale-[0.97] focus-visible:z-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 [@media(hover:hover)]:hover:bg-white/[0.05]",
											touch,
											proficient
												? "bg-primary/12 text-foreground shadow-[inset_0_1px_0_var(--primary-muted)]"
												: "text-muted-foreground",
										)}
									>
										{proficient ? (
											<span
												role="img"
												aria-label="Salvaguarda proficiente"
												className="flex"
											>
												<ArcaneShieldGlyph
													filled
													className="t-icon-spring size-3.5 text-primary"
												/>
											</span>
										) : (
											<ArcaneShieldGlyph className="t-icon-spring size-3.5 text-muted-foreground/60" />
										)}
										<span className="tabular-nums">
											{formatModifier(saveMod)}
										</span>
									</button>
								) : null}
							</div>
						);
					})}
				</div>
				{isDnd && (
					<div className="flex flex-wrap items-center justify-between gap-x-2">
						<p className="text-xs text-muted-foreground">
							Escudos rolam os testes de resistência
						</p>
						{resources.canEdit && (
							<SavingThrowBonusEditor
								character={character}
								onSave={
									resources.saveIndependent
										? (changes) =>
												resources.saveIndependent?.({
													savingThrowBonuses: {
														...character.savingThrowBonuses,
														...changes,
													},
												}) ?? Promise.resolve()
										: undefined
								}
							/>
						)}
					</div>
				)}
			</section>

			{isDnd ? (
				<SheetResources character={character} resources={resources} />
			) : null}
		</div>
	);
}
