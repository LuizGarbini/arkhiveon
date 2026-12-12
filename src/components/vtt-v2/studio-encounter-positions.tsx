import { Button } from "@/components/ui/button";
import type { studioEncounterPositions } from "./studio-generated-play";

type Slots = ReturnType<typeof studioEncounterPositions>;

export function StudioEncounterPositions({
	slots,
	moving,
	onMove,
}: {
	slots: Slots;
	moving?: number;
	onMove: (index: number) => void;
}) {
	return (
		<section
			aria-label="Posições do encontro"
			className="space-y-2 border-b border-border/70 bg-card px-3 py-2"
		>
			{slots.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					Mostre a camada de piso para ajustar as miniaturas.
				</p>
			) : (
				<ul className="grid gap-1 sm:grid-cols-2">
					{slots.map(({ id, index, name, point, relocated }) => (
						<li
							key={id}
							className="flex min-w-0 items-center justify-between gap-2"
						>
							<div className="min-w-0">
								<p className="break-words text-sm font-medium">
									{index + 1}. {name}
								</p>
								{(relocated || !point) && (
									<p className="text-xs text-muted-foreground">
										{point
											? "Piso livre escolhido automaticamente"
											: "Escolha uma posição para incluir na mesa"}
									</p>
								)}
							</div>
							<Button
								type="button"
								size="touch"
								variant={moving === index ? "secondary" : "ghost"}
								aria-label={`Posicionar ${name}`}
								aria-pressed={moving === index}
								className="shrink-0"
								onClick={() => onMove(index)}
							>
								Posicionar
							</Button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
