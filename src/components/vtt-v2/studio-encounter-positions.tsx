import { Button } from "@/components/ui/button";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { FigurePreview } from "@/components/vtt/vtt-token-figure-select";
import type { CreatureFigure } from "@/lib/vtt/token-figure";
import {
	encounterCreatures,
	type studioEncounterPositions,
} from "./studio-generated-play";

type Slots = ReturnType<typeof studioEncounterPositions>;

export function StudioEncounterPositions({
	slots,
	moving,
	onChoose,
	onMove,
}: {
	slots: Slots;
	moving?: number;
	onChoose: (index: number, figure: CreatureFigure | null) => void;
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
				<ul className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr))]">
					{slots.map(
						({
							id,
							index,
							name,
							point,
							relocated,
							original,
							creature,
							figure,
							hp,
							combat,
						}) => (
							<li
								key={id}
								className="flex min-w-0 items-center justify-between gap-2"
							>
								<div className="min-w-0 flex-1">
									<SelectRoot<string>
										value={creature ?? "original"}
										onValueChange={(value) => {
											if (value === "original") onChoose(index, null);
											else {
												const entry = encounterCreatures.find(
													({ figure }) => figure === value,
												);
												if (entry) onChoose(index, entry.figure);
											}
										}}
									>
										<SelectTrigger
											aria-label={`Adversário ${index + 1}`}
											className="h-auto min-h-14 gap-1.5 px-2 focus-visible:ring-2"
										>
											<span className="text-xs text-muted-foreground tabular-nums">
												{index + 1}
											</span>
											<FigurePreview compact figure={figure} />
											<SelectValue>
												{() => (
													<span className="block min-w-0">
														<span className="block whitespace-normal text-pretty font-medium leading-tight">
															{name}
														</span>
														<span className="block whitespace-normal text-xs text-muted-foreground tabular-nums">
															{hp} PV · CA {combat.armorClass}
														</span>
													</span>
												)}
											</SelectValue>
										</SelectTrigger>
										<SelectContent className="w-[max(var(--anchor-width),min(18rem,calc(100vw-2rem)))] overscroll-contain">
											{[original, ...encounterCreatures].map((item) => (
												<SelectItem
													key={item.figure}
													value={item === original ? "original" : item.figure}
													label={item.name}
													className="py-1.5 pl-2"
												>
													<span className="flex items-center gap-2">
														<FigurePreview figure={item.figure} />
														<span className="flex min-w-0 flex-col">
															<span className="whitespace-normal font-medium leading-snug">
																{item.name}
															</span>
															<span className="whitespace-normal text-xs text-muted-foreground tabular-nums">
																{item.hp} PV · CA {item.combat.armorClass} ·{" "}
																{item.combat.weaponName}
															</span>
														</span>
													</span>
												</SelectItem>
											))}
										</SelectContent>
									</SelectRoot>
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
									className="min-h-[44px] shrink-0 px-2"
									onClick={() => onMove(index)}
								>
									Posicionar
								</Button>
							</li>
						),
					)}
				</ul>
			)}
		</section>
	);
}
