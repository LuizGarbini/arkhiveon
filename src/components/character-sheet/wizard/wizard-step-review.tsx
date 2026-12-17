import { Pencil } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import type { Character, SheetModuleConfig } from "@/lib/store";
import type { SystemConfig } from "@/lib/systems";
import { cn } from "@/lib/utils";
import type { CharacterFormValues } from "../types";
import { useCombatStats } from "../use-linked-items";
import { buildNewCharacter } from "./new-character";
import {
	buildReviewAbilities,
	buildReviewStats,
	type ReviewStat,
	STAT_SOURCE_LABELS,
} from "./review-stats";

export function WizardStepReview({
	config,
	values,
	modules,
	selectedTemplateName,
	onBackToDetails,
}: {
	config: SystemConfig;
	values: CharacterFormValues;
	modules: SheetModuleConfig[];
	selectedTemplateName?: string;
	onBackToDetails: () => void;
}) {
	const enabledModules = modules.filter((m) => m.enabled);
	const character = useMemo<Character>(
		() => ({
			...buildNewCharacter(values, { system: config.value, modules }),
			id: "revisao",
			createdAt: 0,
		}),
		[values, config.value, modules],
	);
	const combat = useCombatStats(character);
	const stats = buildReviewStats(values, character, combat, config);
	const abilities = buildReviewAbilities(values, combat, config);

	return (
		<div className="space-y-6">
			<div className="border-b border-border/40 pb-4">
				<h2 className="text-lg font-bold text-foreground">
					Confira antes de criar
				</h2>
				<p className="mt-1 text-sm text-muted-foreground">
					Veja os números da ficha e de onde cada um vem. Dá para voltar e
					ajustar sem perder nada.
				</p>
			</div>

			<dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
				<ReviewFact
					label="Personagem"
					value={values.characterName?.trim() || "Sem nome"}
				/>
				<ReviewFact
					label="Classe e nível"
					value={`${values.class?.trim() || "Classe não definida"}, nível ${character.level || 1}`}
				/>
				<ReviewFact
					label="Raça ou origem"
					value={
						values.race?.trim() || values.background?.trim() || "Não definida"
					}
				/>
				<ReviewFact
					label="Sistema"
					value={selectedTemplateName || config.label}
				/>
			</dl>

			<section aria-label="Números de jogo" className="space-y-2">
				<div className="flex flex-wrap items-center justify-between gap-x-3">
					<h3 className="text-sm font-bold text-foreground">Números de jogo</h3>
					<Button
						type="button"
						variant="ghost"
						onClick={onBackToDetails}
						className="min-h-[44px] gap-2 text-primary"
					>
						<Pencil className="h-4 w-4" />
						Editar detalhes
					</Button>
				</div>
				<ul className="divide-y divide-border/50 rounded-2xl border border-border/70 bg-background/45">
					{stats.map((stat) => (
						<StatRow key={stat.id} stat={stat} />
					))}
				</ul>
			</section>

			{abilities.length > 0 && (
				<section aria-label="Bônus de atributo">
					<h3 className="text-sm font-bold text-foreground">
						Bônus de atributo
					</h3>
					<p className="mt-1 text-sm text-muted-foreground">
						Calculados pelo valor de cada atributo.
						{abilities.some((ability) => ability.assumed) &&
							" Atributo vazio conta como 10."}
					</p>
					<ul className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-border/70 bg-border/50 sm:grid-cols-6">
						{abilities.map((ability) => (
							<li
								key={ability.key}
								className="bg-background px-1 py-3 text-center"
							>
								<span className="block text-xs text-muted-foreground">
									{ability.label}
								</span>
								<span className="mt-1 block text-lg font-bold tabular-nums text-foreground">
									{ability.modifier}
								</span>
								<span className="block text-xs tabular-nums text-muted-foreground">
									{ability.assumed
										? `vazio (${ability.score})`
										: `valor ${ability.score}`}
								</span>
							</li>
						))}
					</ul>
				</section>
			)}

			<section aria-label="Partes da ficha">
				<h3 className="text-sm font-bold text-foreground">Partes da ficha</h3>
				<p className="mt-1 text-sm leading-relaxed text-muted-foreground">
					{enabledModules.map((m) => m.title || m.kind).join(", ") ||
						"Nenhuma parte ativa."}
				</p>
			</section>
		</div>
	);
}

function ReviewFact({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0">
			<dt className="text-xs text-muted-foreground">{label}</dt>
			<dd className="mt-0.5 text-base font-bold text-foreground [overflow-wrap:anywhere]">
				{value}
			</dd>
		</div>
	);
}

function StatRow({ stat }: { stat: ReviewStat }) {
	return (
		<li className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[12rem_5.5rem_minmax(0,1fr)]">
			<span className="text-sm font-semibold text-foreground">
				{stat.label}
			</span>
			<span
				className={cn(
					"text-right text-lg font-bold tabular-nums sm:text-left",
					stat.source === "missing"
						? "text-muted-foreground"
						: "text-foreground",
				)}
			>
				{stat.value}
			</span>
			<span className="col-span-2 text-sm leading-relaxed text-muted-foreground sm:col-span-1">
				<strong className="font-semibold text-foreground">
					{STAT_SOURCE_LABELS[stat.source]}.
				</strong>{" "}
				{stat.origin}
			</span>
		</li>
	);
}
