import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	STUDIO_GRAPHICS_LABELS,
	useStudioGraphics,
} from "@/lib/vtt/studio-graphics";

export function VTTGraphicsMenu() {
	const mode = useStudioGraphics((state) => state.mode);
	const setMode = useStudioGraphics((state) => state.setMode);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={<Button size="icon-touch" variant="ghost" />}
				aria-label="Qualidade gráfica 3D"
				title={`Qualidade gráfica 3D · ${STUDIO_GRAPHICS_LABELS[mode]}`}
			>
				<SlidersHorizontal />
			</DropdownMenuTrigger>
			<DropdownMenuContent side="top" align="end" className="w-44">
				<DropdownMenuGroup>
					<DropdownMenuLabel>Qualidade gráfica 3D</DropdownMenuLabel>
					<DropdownMenuRadioGroup value={mode} onValueChange={setMode}>
						{Object.entries(STUDIO_GRAPHICS_LABELS).map(([value, label]) => (
							<DropdownMenuRadioItem key={value} value={value}>
								{label}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
