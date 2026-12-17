import { LocateFixed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { useCompactTable } from "./use-compact-table";

export function VTTFollowTurnsButton({
	compact = false,
}: {
	compact?: boolean;
} = {}) {
	const followTurns = useCombatStore((state) => state.followTurns);
	const phone = useCompactTable();
	const toggle = useCombatStore((state) => state.toggleFollowTurns);
	return (
		<Button
			type="button"
			size="touch"
			aria-label="Seguir turnos"
			title={followTurns ? "Parar de seguir turnos" : "Seguir turnos"}
			variant="outline"
			aria-pressed={followTurns}
			className={cn(
				phone && "px-2",
				"aria-pressed:border-primary/65 aria-pressed:bg-primary/15 aria-pressed:text-primary dark:aria-pressed:border-primary/65 dark:aria-pressed:bg-primary/15",
			)}
			onClick={toggle}
		>
			{compact ? (
				<>
					<LocateFixed aria-hidden="true" className="size-5" />
					<span className={phone ? "sr-only" : undefined}>Seguir</span>
				</>
			) : (
				"Seguir turnos"
			)}
		</Button>
	);
}
