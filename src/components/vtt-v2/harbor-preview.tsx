import { Box, Grid2X2, Shuffle } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	buildHarbor,
	CHANNEL_WIDTHS,
	type HarborSketch,
	initialHarbor,
} from "./harbor-layout";
import { type HarborView, HarborViewport } from "./harbor-viewport";

const crossings = [
	{ id: "north", label: "Norte" },
	{ id: "center", label: "Centro" },
	{ id: "south", label: "Sul" },
] as const;

export default function HarborPreview() {
	const [sketch, setSketch] = useState(initialHarbor);
	const [view, setView] = useState<HarborView>("angled");
	const layout = useMemo(() => buildHarbor(sketch), [sketch]);

	function adjust(change: Partial<HarborSketch>) {
		setSketch((current) => ({ ...current, ...change }));
	}

	return (
		<div className="flex min-h-0 flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<fieldset
					className="flex flex-wrap gap-1 rounded-xl border border-border/70 bg-card p-1"
					aria-label="Câmera do cais"
				>
					<Button
						type="button"
						variant={view === "angled" ? "secondary" : "ghost"}
						size="touch"
						aria-pressed={view === "angled"}
						onClick={() => setView("angled")}
					>
						<Box /> Vista 3D
					</Button>
					<Button
						type="button"
						variant={view === "top" ? "secondary" : "ghost"}
						size="touch"
						aria-pressed={view === "top"}
						onClick={() => setView("top")}
					>
						<Grid2X2 /> Vista de cima
					</Button>
				</fieldset>
				<p className="text-sm text-muted-foreground">
					Arraste para girar na vista 3D. Use o scroll ou a pinça para
					aproximar.
				</p>
			</div>
			<HarborViewport layout={layout} view={view} />
			<div className="flex flex-wrap items-end gap-x-5 gap-y-4">
				<fieldset className="flex max-w-full flex-wrap gap-1.5">
					<legend className="mb-1.5 text-sm font-medium text-muted-foreground">
						Largura do canal
					</legend>
					{CHANNEL_WIDTHS.map((width, index) => (
						<Button
							key={width}
							type="button"
							variant={sketch.width === width ? "secondary" : "outline"}
							size="touch"
							aria-pressed={sketch.width === width}
							onClick={() => adjust({ width })}
						>
							{["Estreito", "Médio", "Largo"][index]}
						</Button>
					))}
				</fieldset>
				<fieldset className="flex max-w-full flex-wrap gap-1.5">
					<legend className="mb-1.5 text-sm font-medium text-muted-foreground">
						Posição da ponte
					</legend>
					{crossings.map(({ id, label }) => (
						<Button
							key={id}
							type="button"
							variant={sketch.crossing === id ? "secondary" : "outline"}
							size="touch"
							aria-pressed={sketch.crossing === id}
							onClick={() => adjust({ crossing: id })}
						>
							{label}
						</Button>
					))}
				</fieldset>
				<Button
					type="button"
					variant="outline"
					size="touch"
					className="sm:ml-auto"
					onClick={() =>
						setSketch((current) => ({
							...current,
							variant: current.variant + 1,
						}))
					}
				>
					<Shuffle /> Variar construções
				</Button>
			</div>
		</div>
	);
}
