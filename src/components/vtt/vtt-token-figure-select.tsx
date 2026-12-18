import { useId } from "react";
import {
	SelectContent,
	SelectGroup,
	SelectGroupLabel,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	CREATURE_FIGURES,
	HERO_FIGURES,
	readTokenFigure,
	TOKEN_FIGURES,
	type TokenFigure,
} from "@/lib/vtt/token-figure";

import sprite from "./vtt-figure-sprite.webp";

export function FigurePreview({
	figure,
	compact = false,
}: {
	figure: TokenFigure;
	compact?: boolean;
}) {
	const index = TOKEN_FIGURES.findIndex(({ id }) => id === figure);
	return (
		<span
			aria-hidden="true"
			className={
				compact
					? "pointer-events-none size-9 shrink-0"
					: "pointer-events-none size-13 shrink-0"
			}
			style={{
				backgroundImage: `url(${sprite})`,
				backgroundSize: `${TOKEN_FIGURES.length * 100}% 100%`,
				backgroundPositionX: `${(index * 100) / (TOKEN_FIGURES.length - 1)}%`,
			}}
		/>
	);
}

function FigureOptions({
	title,
	items,
}: {
	title: string;
	items: typeof HERO_FIGURES | typeof CREATURE_FIGURES;
}) {
	return (
		<SelectGroup>
			<SelectGroupLabel className="px-3 pt-2 pb-1 font-medium">
				{title}
			</SelectGroupLabel>
			{items.map(({ id, label }) => (
				<SelectItem
					key={id}
					value={id}
					label={label}
					className="py-1 pl-1.5 data-selected:bg-primary/10 data-highlighted:bg-accent"
				>
					<span className="flex items-center gap-2.5">
						<FigurePreview figure={id} />
						<span className="whitespace-normal text-pretty leading-snug">
							{label}
						</span>
					</span>
				</SelectItem>
			))}
		</SelectGroup>
	);
}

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
				<SelectTrigger
					id={id}
					className="h-12 w-full text-base focus-visible:ring-2 md:text-sm"
				>
					{selected !== "auto" && <FigurePreview compact figure={selected} />}
					<SelectValue>{() => label}</SelectValue>
				</SelectTrigger>
				<SelectContent className="max-h-[min(38rem,var(--available-height))] overscroll-contain bg-popover/95 p-1 backdrop-blur-md">
					{allowPortrait && (
						<SelectItem value="auto" label="Retrato automático">
							Retrato automático
						</SelectItem>
					)}
					<FigureOptions title="Aventureiros" items={HERO_FIGURES} />
					<FigureOptions title="Criaturas" items={CREATURE_FIGURES} />
				</SelectContent>
			</SelectRoot>
		</div>
	);
}
