import { Flag, HeartCrack, HeartPulse, Skull, Swords } from "lucide-react";
import { cn } from "@/lib/utils";
import { type BattleMoment, useBattleLog } from "@/lib/vtt/battle-log";
import { stage } from "@/lib/vtt/stage";

const looks: Record<
	BattleMoment["tone"],
	{ icon: typeof Swords; frame: string; ink: string }
> = {
	start: { icon: Swords, frame: "border-primary/55", ink: "text-primary" },
	round: { icon: Swords, frame: "border-border/70", ink: "text-primary" },
	end: { icon: Flag, frame: "border-border/70", ink: "text-muted-foreground" },
	fall: {
		icon: HeartCrack,
		frame: "border-destructive/60",
		ink: "text-destructive",
	},
	defeat: {
		icon: Skull,
		frame: "border-border/70",
		ink: "text-muted-foreground",
	},
	stable: {
		icon: HeartPulse,
		frame: "border-emerald-400/50",
		ink: "text-emerald-400",
	},
	dead: {
		icon: HeartCrack,
		frame: "border-destructive/60",
		ink: "text-destructive",
	},
	back: {
		icon: HeartPulse,
		frame: "border-emerald-400/50",
		ink: "text-emerald-400",
	},
};

/**
 * Início, rodada, queda e fim da luta, por três segundos, nas duas vistas. Não
 * recebe toque: nunca atrapalha quem está arrastando a peça por baixo.
 */
export function VTTBattleMoment() {
	const moments = useBattleLog((state) => state.moments);
	return (
		<output
			aria-live="polite"
			data-vtt-battle-moment=""
			{...stage("moment")}
			className="pointer-events-none absolute z-[32] flex flex-col items-center gap-2"
		>
			{moments.map(({ id, tone, title, detail }) => {
				const { icon: Icon, frame, ink } = looks[tone];
				return (
					<span
						key={id}
						className={cn(
							"flex max-w-full items-center gap-3 rounded-2xl border bg-card/95 py-2.5 pr-5 pl-3.5 shadow-2xl backdrop-blur-md motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-200",
							frame,
						)}
					>
						<Icon aria-hidden="true" className={cn("size-6 shrink-0", ink)} />
						<span className="min-w-0">
							<span className="block truncate font-display text-lg leading-6 font-semibold text-foreground">
								{title}
							</span>
							{detail && (
								<span className="block truncate text-sm leading-5 text-muted-foreground">
									{detail}
								</span>
							)}
						</span>
					</span>
				);
			})}
		</output>
	);
}
