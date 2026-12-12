import { useId } from "react";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	readTokenFigure,
	TOKEN_FIGURES,
	type TokenFigure,
} from "@/lib/vtt/token-figure";

export function VTTTokenFigureSelect({
	figure,
	onChange,
	disabled,
	allowPortrait = true,
}: {
	figure: TokenFigure | null;
	onChange: (figure: TokenFigure | null) => void;
	disabled?: boolean;
	allowPortrait?: boolean;
}) {
	const id = useId();
	const selected = figure ?? (allowPortrait ? "auto" : "traveler");
	const label =
		TOKEN_FIGURES.find(({ id }) => id === selected)?.label ??
		"Retrato automático";
	return (
		<div className="space-y-1.5">
			<label htmlFor={id} className="text-xs font-medium text-muted-foreground">
				Aparência na vista 3D
			</label>
			<SelectRoot<string>
				value={selected}
				disabled={disabled}
				onValueChange={(value) => {
					const next = readTokenFigure(value);
					if (
						value === selected ||
						(!next && (!allowPortrait || value !== "auto"))
					)
						return;
					onChange(next);
				}}
			>
				<SelectTrigger id={id} className="h-11 w-full text-sm">
					<SelectValue>{() => label}</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{allowPortrait && (
						<SelectItem value="auto" label="Retrato automático">
							Retrato automático
						</SelectItem>
					)}
					{TOKEN_FIGURES.map(({ id, label }) => (
						<SelectItem key={id} value={id} label={label}>
							{label}
						</SelectItem>
					))}
				</SelectContent>
			</SelectRoot>
		</div>
	);
}
