import { cn } from "@/lib/utils";
import type { DeathSaves } from "@/lib/vtt/death-save";

const clamp = (value: number) => Math.max(0, Math.min(3, value));

/** Três marcas de sucesso e três de falha, só leitura. */
export function DeathSaveMarks({ saves }: { saves: DeathSaves }) {
	return (
		<span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
			{(["successes", "failures"] as const).map((kind) => {
				const filled = clamp(saves[kind]);
				const label = kind === "successes" ? "Sucessos" : "Falhas";
				return (
					<span key={kind} className="flex items-center gap-1.5">
						<span>
							{label}
							<span className="sr-only">: {filled} de 3</span>
						</span>
						<span aria-hidden="true" className="flex gap-1">
							{[0, 1, 2].map((i) => (
								<span
									key={i}
									className={cn(
										"size-3 border-[1.5px]",
										kind === "successes"
											? "rounded-full border-primary"
											: "rotate-45 rounded-[2px] border-destructive",
										i < filled &&
											(kind === "successes" ? "bg-primary" : "bg-destructive"),
									)}
								/>
							))}
						</span>
					</span>
				);
			})}
		</span>
	);
}
