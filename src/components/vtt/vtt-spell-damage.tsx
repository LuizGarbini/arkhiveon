import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDamageFormula } from "@/core/rules";
import {
	DICE_COUNT_MAX,
	DICE_FORMULA_MAX_LENGTH,
	tryParseDiceFormula,
} from "@/lib/vtt/dice";

const dice = [4, 6, 8, 10, 12];

export function VTTSpellDamage({
	value,
	onChange,
	critical,
	busy,
	onRoll,
}: {
	value: string;
	onChange: (formula: string) => void;
	critical: boolean;
	busy: boolean;
	onRoll: (formula: string) => void;
}) {
	const id = useId();
	const hintId = useId();
	const [edited, setEdited] = useState(false);
	const empty = !value.trim();
	const parsed = empty ? null : tryParseDiceFormula(value);
	const base = parsed?.keep ? null : parsed;
	const terms =
		base?.pools.map(({ count, faces }) => ({ count, sides: faces })) ?? [];
	const flat = base?.modifier ?? 0;
	const limit = critical ? DICE_COUNT_MAX / 2 : DICE_COUNT_MAX;
	const formula =
		base && base.count <= limit
			? critical
				? formatDamageFormula(
						terms.map(({ count, sides }) => ({ count: count * 2, sides })),
						flat,
					)
				: base.formula
			: null;
	const invalid = !empty && !formula;
	const showError = invalid && (edited || Boolean(base));

	return (
		<form
			aria-label="Dano da magia"
			className="mt-2 min-w-0 space-y-2 border-t border-border/70 pt-2"
			onSubmit={(event) => {
				event.preventDefault();
				if (!busy && formula) onRoll(formula);
			}}
		>
			<div className="flex min-w-0 items-center gap-2">
				<label htmlFor={id} className="flex-1 text-xs font-medium">
					Fórmula de dano
				</label>
				<Input
					id={id}
					className="min-h-[44px] w-32 text-right tabular-nums"
					autoComplete="off"
					autoCapitalize="none"
					spellCheck={false}
					placeholder="2d6+3"
					aria-describedby={hintId}
					aria-invalid={showError}
					disabled={busy}
					value={value}
					maxLength={DICE_FORMULA_MAX_LENGTH}
					onBlur={() => setEdited(true)}
					onChange={(event) => {
						setEdited(false);
						onChange(event.target.value);
					}}
				/>
			</div>
			<div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1 sm:gap-0.5">
				{dice.map((sides) => (
					<Button
						key={sides}
						type="button"
						size="touch"
						variant="outline"
						className="min-w-11 px-0 text-xs tabular-nums"
						aria-label={`Adicionar d${sides}`}
						disabled={busy || invalid || (base?.count ?? 0) >= limit}
						onClick={() =>
							onChange(
								formatDamageFormula([...terms, { count: 1, sides }], flat),
							)
						}
					>
						d{sides}
					</Button>
				))}
			</div>
			<p
				id={hintId}
				aria-live="polite"
				className={
					showError
						? "text-xs text-destructive"
						: "text-xs text-muted-foreground"
				}
			>
				{showError
					? base
						? `Use até ${limit} dados na fórmula base do crítico.`
						: "Use uma fórmula como 2d6+3."
					: critical
						? "O crítico dobra os dados e mantém o bônus."
						: "Toque para somar dados ou digite a fórmula."}
			</p>
			<Button
				type="submit"
				size="touch"
				className="w-full min-w-0"
				disabled={busy || !formula}
				aria-label={
					critical ? "Rolar dano crítico da magia" : "Rolar dano da magia"
				}
			>
				{critical ? "Rolar crítico" : "Rolar dano"}
				{formula && <span className="truncate tabular-nums">{formula}</span>}
			</Button>
		</form>
	);
}
