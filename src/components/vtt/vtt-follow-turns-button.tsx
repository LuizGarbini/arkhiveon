import { Button } from "@/components/ui/button";
import { useCombatStore } from "@/lib/vtt/combat-store";

export function VTTFollowTurnsButton() {
	const followTurns = useCombatStore((state) => state.followTurns);
	const toggle = useCombatStore((state) => state.toggleFollowTurns);
	return (
		<Button
			type="button"
			size="touch"
			variant="outline"
			aria-pressed={followTurns}
			className="aria-pressed:border-primary/65 aria-pressed:bg-primary/15 aria-pressed:text-primary dark:aria-pressed:border-primary/65 dark:aria-pressed:bg-primary/15"
			onClick={toggle}
		>
			Seguir turnos
		</Button>
	);
}
