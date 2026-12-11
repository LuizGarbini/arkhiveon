import {
	Box,
	Diamond,
	Dices,
	Hexagon,
	Minus,
	Octagon,
	Pentagon,
	RotateCcw,
	Triangle,
} from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DICE_COUNT_MAX, DICE_FORMULA_MAX_LENGTH } from "@/lib/vtt/dice";
import {
	changeStudioDiceCount,
	inspectStudioDiceDraft,
	type StudioDiceRoll,
	studioRollGroups,
} from "./studio-table-model";

const dice = [
	{ sides: 4, Icon: Triangle },
	{ sides: 6, Icon: Box },
	{ sides: 8, Icon: Diamond },
	{ sides: 10, Icon: Pentagon },
	{ sides: 12, Icon: Hexagon },
	{ sides: 20, Icon: Octagon },
	{ sides: 100, Icon: Dices },
];

export function StudioRollPanel({
	formula,
	setFormula,
	busy,
	error,
	rolls,
	onRoll,
}: {
	formula: string;
	setFormula: (value: string) => void;
	busy: boolean;
	error: string;
	rolls: (StudioDiceRoll & { id: number; label?: string })[];
	onRoll: () => void;
}) {
	const formulaId = useId();
	const draft = inspectStudioDiceDraft(formula);
	const counts = new Map<number, number>();
	for (const { faces, count } of draft?.pools ?? []) {
		counts.set(faces, (counts.get(faces) ?? 0) + count);
	}

	return (
		<section
			className="space-y-3 border-t border-border/70 pt-4"
			aria-label="Dados e resultados"
		>
			<div className="flex items-center justify-between gap-2">
				<h3 className="flex items-center gap-2 font-semibold">
					<Dices size={16} /> Dados
				</h3>
				<Button
					type="button"
					size="icon-touch"
					variant="ghost"
					aria-label="Limpar seleção de dados"
					title="Limpar seleção"
					disabled={busy || !formula}
					onClick={() => setFormula("")}
				>
					<RotateCcw />
				</Button>
			</div>

			<fieldset
				className="grid grid-cols-4 gap-1.5"
				aria-label="Adicionar dados"
			>
				{dice.map(({ sides, Icon }) => {
					const count = counts.get(sides) ?? 0;
					return (
						<Button
							key={sides}
							type="button"
							variant={count ? "secondary" : "outline"}
							size="touch"
							aria-label={`Adicionar d${sides}`}
							title={`Adicionar d${sides}`}
							disabled={
								busy ||
								(!!formula.trim() && !draft) ||
								(draft?.count ?? 0) >= DICE_COUNT_MAX
							}
							className={`relative h-14 min-w-0 flex-col gap-0.5 px-1 text-xs tabular-nums ${count ? "border-primary/45" : ""}`}
							onClick={() =>
								setFormula(changeStudioDiceCount(formula, sides, 1))
							}
						>
							<Icon
								className={count ? "text-primary" : "text-muted-foreground"}
							/>
							<span>d{sides}</span>
							{count > 0 && (
								<span
									aria-hidden="true"
									className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-md bg-primary px-0.5 text-[10px] leading-4 text-primary-foreground"
								>
									{count}
								</span>
							)}
						</Button>
					);
				})}
			</fieldset>

			{counts.size > 0 && (
				<fieldset
					className="flex flex-wrap gap-1.5"
					aria-label="Dados selecionados"
				>
					{[...counts].map(([faces, count]) => (
						<Button
							key={faces}
							type="button"
							variant="ghost"
							size="touch"
							aria-label={`Retirar um d${faces}`}
							title={`Retirar um d${faces}`}
							className="border border-border/70 px-2 text-xs tabular-nums"
							disabled={busy}
							onClick={() =>
								setFormula(changeStudioDiceCount(formula, faces, -1))
							}
						>
							{count}d{faces} <Minus className="text-muted-foreground" />
						</Button>
					))}
				</fieldset>
			)}

			<form
				className="grid min-w-0 gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					onRoll();
				}}
			>
				<label className="sr-only" htmlFor={formulaId}>
					Fórmula dos dados
				</label>
				<Input
					id={formulaId}
					className="min-h-[44px] tabular-nums"
					value={formula}
					placeholder="Ex.: 2d6 + 3"
					maxLength={DICE_FORMULA_MAX_LENGTH}
					aria-invalid={Boolean(error)}
					disabled={busy}
					onChange={(event) => setFormula(event.target.value)}
				/>
				<Button
					type="submit"
					size="touch"
					className="w-full"
					disabled={busy || !formula.trim()}
				>
					{busy
						? "Rolando…"
						: !draft
							? "Rolar dados"
							: draft.count === 1
								? "Rolar 1 dado"
								: `Rolar ${draft.count} dados`}
				</Button>
			</form>
			{error && <output className="text-sm text-destructive">{error}</output>}

			{rolls.length > 0 && (
				<div className="space-y-2 border-t border-border/70 pt-3">
					<h4 className="text-sm font-medium text-muted-foreground">
						Histórico
					</h4>
					<ol
						aria-label="Resultados recentes"
						aria-live="polite"
						className="max-h-52 space-y-1.5 overflow-y-auto overscroll-contain"
					>
						{rolls.map((roll) => (
							<li
								key={roll.id}
								className="flex items-start gap-2 rounded-lg border border-border/70 bg-background/60 p-2.5"
							>
								<div className="min-w-0 flex-1">
									{roll.label && (
										<p className="mb-0.5 break-words text-xs text-muted-foreground">
											{roll.label}
										</p>
									)}
									<p className="break-words text-sm font-semibold tabular-nums">
										{roll.formula}
									</p>
									<div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
										{studioRollGroups(roll).map(({ label, values }) => (
											<span className="break-all" key={label}>
												{label} [{values.join(", ")}]
											</span>
										))}
										{roll.modifier !== 0 && (
											<span>
												{roll.modifier > 0 ? "+" : "−"}
												{Math.abs(roll.modifier)}
											</span>
										)}
									</div>
								</div>
								<strong className="shrink-0 text-lg tabular-nums text-primary">
									<span className="sr-only">Total </span>
									{roll.total}
								</strong>
							</li>
						))}
					</ol>
				</div>
			)}
		</section>
	);
}
