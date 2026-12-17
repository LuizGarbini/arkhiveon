import { HeartCrack, HeartPulse, Sparkles, Swords } from "lucide-react";
import { cn } from "@/lib/utils";
import {
	type BattleLine,
	type BattleTone,
	battleLineText,
} from "@/lib/vtt/battle-log";
import { formatFeedTime } from "@/lib/vtt/feed-line";

const looks: Record<BattleTone, { icon: typeof Swords; ink: string }> = {
	combat: { icon: Swords, ink: "text-primary" },
	magic: { icon: Sparkles, ink: "text-primary" },
	hurt: { icon: HeartCrack, ink: "text-muted-foreground" },
	fall: { icon: HeartCrack, ink: "text-destructive" },
	heal: { icon: HeartPulse, ink: "text-emerald-400" },
};

/** Acontecimentos da luta no meio do histórico: uma linha baixa, sem autor. */
export function BattleLines({ lines }: { lines: readonly BattleLine[] }) {
	return lines.map((line) => {
		const { icon: Icon, ink } = looks[line.tone];
		return (
			<li
				key={line.id}
				data-vtt-battle-line={line.tone}
				className="-my-1 flex items-start gap-2 pl-2 text-[13px] leading-5"
			>
				<Icon
					aria-hidden="true"
					className={cn("mt-[3px] size-3.5 shrink-0", ink)}
				/>
				<span
					className={cn(
						"min-w-0 flex-1 tabular-nums [overflow-wrap:anywhere]",
						line.tone === "fall"
							? "font-semibold text-foreground"
							: "text-foreground/85",
					)}
				>
					{battleLineText(line)}
				</span>
				<span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
					{formatFeedTime(line.at)}
				</span>
			</li>
		);
	});
}
