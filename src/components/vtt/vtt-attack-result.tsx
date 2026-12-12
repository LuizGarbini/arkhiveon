import { ArrowRight } from "lucide-react";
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
	targetName,
	ref,
}: {
	feedback: StudioAttackFeedback;
	targetName?: string;
	ref: Ref<HTMLDivElement>;
}) {
	return (
		<div
			ref={ref}
			aria-hidden="true"
			className="group invisible pointer-events-none absolute z-20 w-max max-w-36 -translate-x-1/2 -translate-y-full data-[offscreen]:-translate-y-1/2"
		>
			<span
				className={cn(
					"flex items-center gap-1.5 whitespace-nowrap rounded-md border bg-background/95 px-2.5 py-1 text-sm font-semibold shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-150",
					feedback.outcome === "critical"
						? "border-primary text-primary"
						: "border-border/70 text-foreground",
				)}
			>
				<span className="min-w-0">
					<span className="block">{labels[feedback.outcome]}</span>
					{targetName && (
						<span className="hidden truncate text-xs font-medium text-muted-foreground group-data-[offscreen]:block">
							{targetName}
						</span>
					)}
				</span>
				<ArrowRight className="hidden size-3.5 shrink-0 rotate-[var(--attack-direction)] group-data-[offscreen]:block" />
			</span>
		</div>
	);
}
