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

// Ao ar livre a mesma escolha muda o céu da vista 3D.
const skyLabels: Record<LightLevel, string> = {
	bright: "Dia",
	dim: "Entardecer",
	dark: "Noite",
};
const studioSkyOptions = studioAmbientOptions.map(({ value, label }) => ({
	value,
	label: value === "auto" ? label : skyLabels[value],
}));

export function StudioAmbientLightSelect({
	value,
	onChange,
	outdoors = false,
}: {
	outdoors?: boolean;
	value?: LightLevel;
	onChange: (level: LightLevel | undefined) => void;
}) {
	const labelId = useId();
	const options = outdoors ? studioSkyOptions : studioAmbientOptions;
	return (
		<div className="grid w-full min-w-0 max-w-40 gap-1 px-1 py-2">
			<span id={labelId} className="text-xs text-muted-foreground">
				{outdoors ? "Horário" : "Luz da cena"}
			</span>
			<SelectRoot<LightLevel | "auto">
				items={options}
				value={value ?? "auto"}
				onValueChange={(next) => {
					if (next !== null) onChange(next === "auto" ? undefined : next);
				}}
			>
				<SelectTrigger aria-labelledby={labelId} className="min-h-[44px]">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{options.map(({ value, label }) => (
						<SelectItem key={value} value={value}>
							{label}
						</SelectItem>
					))}
				</SelectContent>
			</SelectRoot>
		</div>
	);
}
