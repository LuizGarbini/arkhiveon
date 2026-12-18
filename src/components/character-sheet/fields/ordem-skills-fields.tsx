import { useWatch } from "react-hook-form";
import { FormSection } from "@/components/ui/form-tabs";
import { Input } from "@/components/ui/input";
import { characterAttributeScore, formatModifier } from "@/core/rules";
import {
	ORDEM_SKILL_BONUS_MAX,
	ORDEM_SKILLS,
	ordemSkillBonuses,
	withOrdemSkillBonus,
} from "@/lib/ordem/skills";
import { type Character, getAttributeExtraInfo } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { CharacterControl, CharacterSetValue } from "../types";

const GRID = "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3";
const ROW =
	"flex min-h-[64px] items-center justify-between gap-3 rounded-xl border p-3";

/** Perícias de Ordem no formulário: um bônus por perícia. */
export function OrdemSkillsFields({
	control,
	setValue,
}: {
	control: CharacterControl;
	setValue: CharacterSetValue;
}) {
	const customFields = useWatch({ control, name: "customFields" });
	const bonuses = ordemSkillBonuses(customFields);
	return (
		<FormSection
			title="Perícias"
			description="Treinado soma 5, Veterano 10 e Expert 15. Inclua outros bônus da perícia no número."
		>
			<div className={GRID}>
				{ORDEM_SKILLS.map((skill) => (
					<div
						key={skill.id}
						className={cn(ROW, "border-border/50 bg-card/30")}
					>
						<span className="min-w-0">
							<span className="block truncate text-sm font-semibold text-foreground">
								{skill.name}
							</span>
							<span className="text-xs text-muted-foreground">
								{skill.attributeShort}
							</span>
						</span>
						<Input
							type="number"
							step={5}
							min={-ORDEM_SKILL_BONUS_MAX}
							max={ORDEM_SKILL_BONUS_MAX}
							placeholder="0"
							aria-label={`Bônus de ${skill.name}`}
							value={bonuses[skill.id] || ""}
							onChange={(event) =>
								setValue(
									"customFields",
									withOrdemSkillBonus(
										customFields,
										skill.id,
										Number(event.target.value) || 0,
									),
									{ shouldDirty: true },
								)
							}
							className="min-h-[44px] w-20 shrink-0 text-center tabular-nums"
						/>
					</div>
				))}
			</div>
		</FormSection>
	);
}

/** Perícias de Ordem na ficha: os dados do atributo e o bônus. */
export function OrdemSkillsReadOnly({ character }: { character: Character }) {
	const bonuses = ordemSkillBonuses(character.customFields);
	return (
		<ul aria-label="Perícias" className={GRID}>
			{ORDEM_SKILLS.map((skill) => {
				const bonus = bonuses[skill.id];
				return (
					<li
						key={skill.id}
						className={cn(
							ROW,
							bonus > 0
								? "border-primary/40 bg-primary/10"
								: "border-border/50 bg-card/30",
						)}
					>
						<span className="min-w-0">
							<span className="block truncate text-sm font-semibold text-foreground">
								{skill.name}
							</span>
							<span className="text-xs text-muted-foreground">
								{skill.attributeShort} ·{" "}
								{getAttributeExtraInfo(
									characterAttributeScore(character, skill.attributeKey),
									"ordem",
								)}
							</span>
						</span>
						<span className="font-mono text-sm font-semibold text-foreground tabular-nums">
							{formatModifier(bonus)}
						</span>
					</li>
				);
			})}
		</ul>
	);
}
