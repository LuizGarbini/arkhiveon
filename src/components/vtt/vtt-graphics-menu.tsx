import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	STUDIO_GRAPHICS_LABELS,
	useStudioGraphics,
} from "@/lib/vtt/studio-graphics";

export function VTTGraphicsMenu({
	cameraPings,
}: {
	cameraPings?: { follow: boolean; onChange: (follow: boolean) => void };
}) {
	const mode = useStudioGraphics((state) => state.mode);
	const setMode = useStudioGraphics((state) => state.setMode);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={<Button size="icon-touch" variant="ghost" />}
				aria-label="Opções da vista 3D"
				title={`Opções da vista 3D · ${STUDIO_GRAPHICS_LABELS[mode]}`}
			>
				<SlidersHorizontal />
			</DropdownMenuTrigger>
			<DropdownMenuContent side="top" align="end" className="w-56">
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
				{cameraPings && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuCheckboxItem
							checked={cameraPings.follow}
							onCheckedChange={cameraPings.onChange}
						>
							Seguir pings do mestre
						</DropdownMenuCheckboxItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
