import { useId } from "react";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { LIGHT_LEVEL_LABEL } from "@/lib/vtt/light-zones";
import { LIGHT_LEVELS, type LightLevel } from "@/lib/vtt/vision";

const studioAmbientOptions = [
	{ value: "auto" as const, label: "Automática" },
	...LIGHT_LEVELS.map((value) => ({ value, label: LIGHT_LEVEL_LABEL[value] })),
];

export function StudioAmbientLightSelect({
	value,
	onChange,
}: {
	value?: LightLevel;
	onChange: (level: LightLevel | undefined) => void;
}) {
	const labelId = useId();
	return (
		<div className="grid w-full min-w-0 max-w-40 gap-1 px-1 py-2">
			<span id={labelId} className="text-xs text-muted-foreground">
				Luz da cena
			</span>
			<SelectRoot<LightLevel | "auto">
				items={studioAmbientOptions}
				value={value ?? "auto"}
				onValueChange={(next) => {
					if (next !== null) onChange(next === "auto" ? undefined : next);
				}}
			>
				<SelectTrigger aria-labelledby={labelId} className="min-h-[44px]">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{studioAmbientOptions.map(({ value, label }) => (
						<SelectItem key={value} value={value}>
							{label}
						</SelectItem>
					))}
				</SelectContent>
			</SelectRoot>
		</div>
	);
}
