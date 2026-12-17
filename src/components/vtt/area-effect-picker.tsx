import { Button } from "@/components/ui/button";
import { AREA_EFFECTS, type AreaEffect } from "@/lib/vtt/area-impact";

const effects = Object.keys(AREA_EFFECTS) as AreaEffect[];

export function AreaEffectPicker({
	value,
	onChange,
	disabled,
}: {
	value: AreaEffect;
	onChange: (next: AreaEffect) => void;
	disabled?: boolean;
}) {
	return (
		<fieldset className="min-w-0 space-y-1" disabled={disabled}>
			<legend className="text-xs font-medium text-muted-foreground">
				Efeito visual
			</legend>
			<div className="grid grid-cols-[repeat(auto-fit,minmax(3.7rem,1fr))] gap-1 rounded-xl border border-border/70 bg-background/60 p-1">
				{effects.map((effect) => {
					const { label, color } = AREA_EFFECTS[effect];
					const selected = effect === value;
					return (
						<Button
							key={effect}
							type="button"
							aria-pressed={selected}
							variant={selected ? "secondary" : "ghost"}
							size="touch"
							className="min-w-0 flex-col gap-1 px-0 text-xs"
							onClick={() => onChange(effect)}
						>
							{label}
							<span
								aria-hidden="true"
								className="pointer-events-none h-0.5 w-6 rounded-full transition-opacity duration-150"
								style={{ backgroundColor: color, opacity: selected ? 1 : 0.35 }}
							/>
						</Button>
					);
				})}
			</div>
		</fieldset>
	);
}
