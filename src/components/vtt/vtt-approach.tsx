import { Button } from "@/components/ui/button";
import type { ApproachPlan } from "@/lib/vtt/campaign-approach";
import { formatDistance } from "@/lib/vtt/ruler-path";
import type { VTTGridScaleUnit } from "@/lib/vtt/types";

export type ApproachDraft = {
	itemId: string;
	plan: ApproachPlan;
	saving?: boolean;
	message?: string;
};

// A confirmação vale somente para o percurso que o jogador acabou de ver.
export function sameApproach(a: ApproachPlan, b: ApproachPlan) {
	return (
		a.cost === b.cost &&
		a.path.length === b.path.length &&
		a.path.every(
			({ x, y }, index) => x === b.path[index].x && y === b.path[index].y,
		)
	);
}

export function VTTApproach({
	draft,
	plan,
	name,
	unit,
	remaining,
	onBack,
	onAdvance,
	onReview,
}: {
	draft: ApproachDraft;
	plan?: ApproachPlan;
	name?: string;
	unit: VTTGridScaleUnit;
	remaining: number;
	onBack: () => void;
	onAdvance: () => void;
	onReview: () => void;
}) {
	const changed = plan && !sameApproach(draft.plan, plan);
	return (
		<section
			aria-label="Aproximação"
			data-vtt-focus-scope="approach"
			className="grid min-w-0 w-[28rem] max-w-full gap-1 sm:flex sm:items-center sm:gap-2"
		>
			<div className="min-w-0 flex-1 px-1">
				<p className="truncate text-sm font-semibold">
					{name ? `Aproximar-se de ${name}` : "Aproximação"}
				</p>
				<output
					aria-live="polite"
					className="block text-xs tabular-nums text-muted-foreground"
				>
					{draft.saving ? (
						"Salvando movimento…"
					) : !plan ? (
						"O caminho ficou indisponível. Confira a mira."
					) : (
						<>
							{draft.message && (
								<span className="block text-destructive">{draft.message}</span>
							)}
							{changed && <span className="block">O caminho mudou.</span>}
							Custo {formatDistance(plan.cost, unit)} · Sobram{" "}
							{formatDistance(Math.max(0, remaining - plan.cost), unit)}
						</>
					)}
				</output>
			</div>
			<div className="flex items-center gap-1">
				<Button
					type="button"
					size="touch"
					variant="ghost"
					className="flex-1 px-2"
					onClick={onBack}
					disabled={draft.saving}
				>
					Voltar
				</Button>
				{changed && !draft.saving ? (
					<Button
						type="button"
						size="touch"
						className="flex-1 px-2"
						onClick={onReview}
					>
						Rever rota
					</Button>
				) : (
					<Button
						type="button"
						size="touch"
						className="flex-1 px-2"
						disabled={!plan || draft.saving}
						onClick={onAdvance}
					>
						Avançar
					</Button>
				)}
			</div>
		</section>
	);
}
