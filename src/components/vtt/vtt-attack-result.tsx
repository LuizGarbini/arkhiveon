import type { Ref } from "react";
import type { StudioAttackFeedback } from "@/components/vtt-v2/studio-attack-aim";
import { cn } from "@/lib/utils";

export const VTT_ATTACK_RESULT_MS = 1900;

const labels = {
	hit: "Acertou",
	miss: "Errou",
	critical: "Crítico",
	targeted: "Alvo do ataque",
} as const;

export function VTTAttackResult({
	feedback,
	ref,
}: {
	feedback: StudioAttackFeedback;
	ref: Ref<HTMLDivElement>;
}) {
	return (
		<div
			ref={ref}
			aria-hidden="true"
			className="invisible pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full"
		>
			<span
				className={cn(
					"block whitespace-nowrap rounded-md border bg-background/95 px-2.5 py-1 text-sm font-semibold shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-150",
					feedback.outcome === "critical"
						? "border-primary text-primary"
						: "border-border/70 text-foreground",
				)}
			>
				{labels[feedback.outcome]}
			</span>
		</div>
	);
}
