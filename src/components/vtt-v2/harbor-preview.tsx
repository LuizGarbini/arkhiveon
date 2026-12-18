import { Box, Grid2X2, PencilRuler, Save, Shuffle } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
	buildHarbor,
	CHANNEL_WIDTHS,
	type HarborPoint,
	type HarborSketch,
	initialHarbor,
} from "./harbor-layout";
import { HarborSketchEditor } from "./harbor-sketch-editor";
import { type HarborView, HarborViewport } from "./harbor-viewport";

const crossings = [
	{ id: "north", label: "Norte" },
	{ id: "center", label: "Centro" },
	{ id: "south", label: "Sul" },
] as const;

const storageKey = "arkhiveon.map-studio.harbor-sketch.v1";
const point = z.object({ x: z.number().finite(), z: z.number().finite() });
const sketchSchema = z.object({
	width: z.union([z.literal(6), z.literal(10), z.literal(14)]),
	crossing: z.union([
		z.enum(["north", "center", "south"]),
		z.number().finite(),
	]),
	variant: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
	trace: z.array(point).max(31).optional(),
	housePositions: z.record(point).optional(),
});

function readSketch() {
	try {
		const saved = localStorage.getItem(storageKey);
		return saved ? sketchSchema.parse(JSON.parse(saved)) : initialHarbor;
	} catch {
		return initialHarbor;
	}
}

export default function HarborPreview() {
	const [sketch, setSketch] = useState(readSketch);
	const [view, setView] = useState<HarborView | "sketch">("sketch");
	const [saveStatus, setSaveStatus] = useState("");
	const layout = useMemo(() => buildHarbor(sketch), [sketch]);

	function adjust(change: Partial<HarborSketch>) {
		setSketch((current) => ({ ...current, ...change }));
		setSaveStatus("");
	}

	function move(id: string, position: HarborPoint) {
		const housePositions = { ...sketch.housePositions, [id]: position };
		const candidate = buildHarbor({ ...sketch, housePositions }).houses.find(
			(item) => item.id === id,
		);
		if (candidate?.x !== position.x || candidate.z !== position.z) return false;
		adjust({ housePositions });
		return true;
	}

	function save() {
		try {
			localStorage.setItem(storageKey, JSON.stringify(sketch));
			setSaveStatus("Rascunho salvo neste navegador.");
		} catch {
			setSaveStatus("O navegador não permitiu salvar o rascunho.");
		}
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
						size="touch"
						variant={view === "sketch" ? "secondary" : "ghost"}
						aria-pressed={view === "sketch"}
						onClick={() => setView("sketch")}
					>
						<PencilRuler /> Rascunho
					</Button>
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
				<p className="text-sm text-muted-foreground" hidden={view !== "angled"}>
					Arraste para girar na vista 3D. Use o scroll ou a pinça para
					aproximar.
				</p>
			</div>
			{view === "sketch" ? (
				<HarborSketchEditor layout={layout} adjust={adjust} move={move} />
			) : (
				<HarborViewport layout={layout} view={view} />
			)}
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
					onClick={() => adjust({ variant: sketch.variant + 1 })}
				>
					<Shuffle /> Variar construções
				</Button>
			</div>
			<div className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-3">
				<Button type="button" size="touch" onClick={save}>
					<Save /> Salvar rascunho
				</Button>
				{saveStatus && (
					<output className="text-sm text-muted-foreground">
						{saveStatus}
					</output>
				)}
			</div>
		</div>
	);
}
