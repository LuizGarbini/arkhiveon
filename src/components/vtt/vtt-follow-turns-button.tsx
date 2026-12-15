import { LocateFixed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCombatStore } from "@/lib/vtt/combat-store";

export function VTTFollowTurnsButton({
	compact = false,
}: {
	compact?: boolean;
} = {}) {
	const followTurns = useCombatStore((state) => state.followTurns);
	const toggle = useCombatStore((state) => state.toggleFollowTurns);
	return (
		<Button
			type="button"
			size="touch"
			aria-label="Seguir turnos"
			title={followTurns ? "Parar de seguir turnos" : "Seguir turnos"}
			variant="outline"
			aria-pressed={followTurns}
			className="max-sm:px-2 aria-pressed:border-primary/65 aria-pressed:bg-primary/15 aria-pressed:text-primary dark:aria-pressed:border-primary/65 dark:aria-pressed:bg-primary/15"
			onClick={toggle}
		>
			{compact ? (
				<>
					<LocateFixed aria-hidden="true" className="size-5" />
					<span className="max-sm:sr-only">Seguir</span>
				</>
			) : (
				"Seguir turnos"
			)}
		</Button>
	);
}
