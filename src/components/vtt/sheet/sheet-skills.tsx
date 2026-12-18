import { Search } from "lucide-react";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { DND5E_SKILLS } from "@/components/character-sheet/fields/skills-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	calculateSheetSkillModifier,
	characterAttributeScore,
	type EffectiveStats,
	formatModifier,
	type SkillProficiencyLevel,
} from "@/core/rules";
import { ORDEM_SKILLS, ordemSkillBonuses } from "@/lib/ordem/skills";
import { type Character, getAttributeFullName } from "@/lib/store";
import { cn } from "@/lib/utils";
import { type KeepPool, ordemCheckPool } from "@/lib/vtt/keep-roll";
import type { SheetRolls } from "./sheet-types";

function normalize(value: string): string {
	return value
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "");
}

interface SkillRow {
	id: string;
	name: string;
	attributeName: string;
	/** O que aparece ao lado do nome: "DES" ou, em Ordem, "AGI 3d20". */
	attributeShort: string;
	level: SkillProficiencyLevel;
	/** Nome do grau para leitores de tela (em Ordem: Treinado, Veterano, Expert). */
	levelLabel?: string;
	modifier: number;
	pool?: KeepPool;
}

/** Em Ordem, a perícia rola os d20 do atributo e soma o bônus. */
function ordemRows(character: Character): SkillRow[] {
	const bonuses = ordemSkillBonuses(character.customFields);
	return ORDEM_SKILLS.map((skill) => {
		const modifier = bonuses[skill.id];
		const pool = ordemCheckPool(
			characterAttributeScore(character, skill.attributeKey),
		);
		return {
			id: skill.id,
			name: skill.name,
			attributeName: getAttributeFullName(skill.attributeKey),
			attributeShort: `${skill.attributeShort} ${pool.count}d20${pool.keep === "lowest" ? " menor" : ""}`,
			level:
				modifier >= 10 ? "expertise" : modifier > 0 ? "proficient" : "none",
			levelLabel:
				modifier >= 15 ? "Expert" : modifier >= 10 ? "Veterano" : "Treinado",
			modifier,
			pool,
		};
	});
}

/** Marca de proficiência: anel vazio, meia, ponto cheio ou dois pontos (especialista). */
function Pips({
	level,
	label,
}: {
	level: SkillProficiencyLevel;
	label?: string;
}) {
	if (level === "none") {
		return (
			<span
				aria-hidden
				className="size-2 rounded-full border border-white/25 bg-black/30"
			/>
		);
	}
	if (level === "half") {
		return (
			<span
				role="img"
				aria-label="Meia proficiência"
				className="flex items-center"
			>
				<i className="size-2 rounded-full border border-primary/70 bg-primary/40" />
			</span>
		);
	}
	return (
		<span
			role="img"
			aria-label={
				label ?? (level === "expertise" ? "Especialista" : "Proficiente")
			}
			className="flex items-center gap-0.5"
		>
			<i className="size-2 rounded-full bg-primary shadow-[0_0_7px_var(--primary-glow)]" />
			{level === "expertise" ? (
				<i className="size-2 rounded-full bg-primary shadow-[0_0_7px_var(--primary-glow)]" />
			) : null}
		</span>
	);
}

/**
 * Perícias do D&D 5e numa lista densa: marca de proficiência, nome, atributo e,
 * à direita, o modificador (é o que se rola). Usa os atributos dos itens
 * equipados.
 */
export function SkillsTab({
	character,
	stats,
	rolls,
}: {
	character: Character;
	stats: EffectiveStats;
	rolls: SheetRolls;
}) {
	const searchId = useId();
	const [query, setQuery] = useState("");
	const deferred = useDeferredValue(query);
	const {
		level: characterLevel,
		proficiencyBonus,
		skillProficiencies,
	} = character;

	const isOrdem = character.system === "ordem";
	const ordem = useMemo(
		() => (isOrdem ? ordemRows(character) : null),
		[isOrdem, character],
	);
	const rows = useMemo((): SkillRow[] => {
		const q = normalize(deferred.trim());
		const all: SkillRow[] =
			ordem ??
			DND5E_SKILLS.map((skill) => {
				const level = skillProficiencies?.[skill.id] ?? "none";
				return {
					...skill,
					level,
					modifier: calculateSheetSkillModifier(
						{ level: characterLevel, proficiencyBonus, skillProficiencies },
						skill.id,
						stats.scores[skill.attributeKey],
					),
				};
			});
		return all.filter((row) => {
			return (
				!q ||
				normalize(row.name).includes(q) ||
				normalize(row.attributeName).includes(q) ||
				normalize(row.attributeShort).includes(q)
			);
		});
	}, [
		characterLevel,
		proficiencyBonus,
		skillProficiencies,
		stats.scores,
		deferred,
		ordem,
	]);

	return (
		<div className="space-y-3">
			<div className="relative">
				<label htmlFor={searchId} className="sr-only">
					Buscar perícia
				</label>
				<Search
					aria-hidden
					className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground/80"
				/>
				<Input
					id={searchId}
					type="search"
					spellCheck={false}
					autoComplete="off"
					placeholder="Buscar perícia…"
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					className="h-9 rounded-lg border-white/[0.08] bg-black/30 pl-9 text-sm shadow-[inset_0_1px_0_oklch(1_0_0/0.04)] placeholder:text-muted-foreground/60 [@media(pointer:coarse)]:h-11"
				/>
			</div>

			{rows.length === 0 ? (
				<div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-white/[0.1] bg-black/25 px-5 py-8 text-center shadow-[inset_0_1px_0_oklch(1_0_0/0.03)]">
					<p className="text-sm font-semibold">Nenhuma perícia encontrada</p>
					<Button
						type="button"
						variant="outline"
						className="min-h-10 rounded-lg border-white/[0.09] bg-linear-to-b from-white/[0.04] to-black/30 shadow-[inset_0_1px_0_oklch(1_0_0/0.07)] [@media(pointer:coarse)]:min-h-11"
						onClick={() => setQuery("")}
					>
						Limpar busca
					</Button>
				</div>
			) : (
				<ul className="grid gap-x-4 rounded-xl border border-white/[0.07] bg-linear-to-b from-white/[0.025] to-black/25 p-1.5 shadow-[inset_0_1px_0_oklch(1_0_0/0.04)] @[44rem]:grid-cols-2">
					{rows.map((row) => (
						<li
							key={row.id}
							className="border-b border-white/[0.05] last:border-b-0"
						>
							<button
								type="button"
								disabled={rolls.rolling}
								aria-label={`Rolar ${row.name} (${formatModifier(row.modifier)})`}
								onClick={() =>
									row.pool
										? rolls.check(row.name, row.modifier, undefined, row.pool)
										: rolls.check(row.name, row.modifier)
								}
								className="group grid min-h-9 w-full cursor-pointer select-none grid-cols-[1rem_minmax(0,1fr)_auto_2.75rem] items-center gap-2 rounded-lg px-2 text-left transition-[background-color,transform] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 [@media(hover:hover)]:hover:bg-white/[0.05] [@media(pointer:coarse)]:min-h-11"
							>
								<Pips level={row.level} label={row.levelLabel} />
								<span
									className={cn(
										"truncate text-[13px]",
										row.level === "none"
											? "font-medium text-foreground/80"
											: "font-semibold text-foreground",
									)}
								>
									{row.name}
								</span>
								<span className="font-mono text-[10px] tracking-[0.06em] text-muted-foreground/80">
									{row.attributeShort}
								</span>
								<span
									className={cn(
										"text-right font-mono text-[13px] font-semibold tabular-nums transition-colors duration-150",
										row.level === "none"
											? "text-foreground/85 group-hover:text-foreground"
											: "text-primary",
									)}
								>
									{formatModifier(row.modifier)}
								</span>
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
