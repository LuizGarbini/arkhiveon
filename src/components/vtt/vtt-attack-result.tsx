import { ArrowRight } from "lucide-react";
import type { Ref } from "react";
import type { StudioAttackFeedback } from "@/components/vtt-v2/studio-attack-aim";
import { cn } from "@/lib/utils";
import {
	outcomeBadgeClass,
	outcomeChipClass,
	outcomeIconClass,
	outcomeMarks,
} from "./outcome-marks";

export const VTT_ATTACK_RESULT_MS = 1900;

export function VTTAttackResult({
	feedback,
	targetName,
	ref,
}: {
	feedback: StudioAttackFeedback;
	targetName?: string;
	ref: Ref<HTMLDivElement>;
}) {
	const mark = outcomeMarks[feedback.outcome];
	return (
		<div
			ref={ref}
			aria-hidden="true"
			className="group invisible pointer-events-none absolute z-20 w-max max-w-44 -translate-x-1/2 -translate-y-full data-[offscreen]:-translate-y-1/2"
		>
			<span
				className={cn(
					outcomeChipClass,
					mark.edge,
					"motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90 motion-safe:slide-in-from-bottom-1 motion-safe:duration-150",
				)}
			>
				<span className={cn(outcomeBadgeClass, mark.badge)}>
					<svg
						viewBox="0 0 24 24"
						aria-hidden="true"
						className={cn("size-4", outcomeIconClass)}
					>
						<path d={mark.icon} />
					</svg>
				</span>
				<span className="min-w-0">
					<span className="block">{mark.label}</span>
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
