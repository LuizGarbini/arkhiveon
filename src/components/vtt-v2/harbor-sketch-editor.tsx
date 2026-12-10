import {
	ArrowDown,
	ArrowLeft,
	ArrowRight,
	ArrowUp,
	Pencil,
	Pointer,
	Route,
} from "lucide-react";
import { type PointerEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	HARBOR_DEPTH,
	HARBOR_WIDTH,
	type HarborLayout,
	type HarborPoint,
	type HarborSketch,
	initialHarbor,
	MAX_CANAL_OFFSET,
} from "./harbor-layout";
import { HarborPlan } from "./harbor-plan";

const tools = [
	{ id: "channel", label: "Desenhar canal", icon: Pencil },
	{ id: "bridge", label: "Marcar ponte", icon: Route },
	{ id: "house", label: "Mover prédio", icon: Pointer },
] as const;

const moves = [
	{ icon: ArrowLeft, label: "Mover para oeste", dx: -0.7, dz: 0 },
	{ icon: ArrowUp, label: "Mover para norte", dx: 0, dz: -0.7 },
	{ icon: ArrowDown, label: "Mover para sul", dx: 0, dz: 0.7 },
	{ icon: ArrowRight, label: "Mover para leste", dx: 0.7, dz: 0 },
];

function buildingLabel(id: string, side: number) {
	return `Prédio ${Number(id.split(":")[1]) + 1} da margem ${side < 0 ? "oeste" : "leste"}`;
}

function mapPoint(event: PointerEvent<HTMLButtonElement>): HarborPoint {
	const bounds = event.currentTarget.getBoundingClientRect();
	return {
		x: ((event.clientX - bounds.left) / bounds.width - 0.5) * HARBOR_WIDTH,
		z: ((event.clientY - bounds.top) / bounds.height - 0.5) * HARBOR_DEPTH,
	};
}

export function HarborSketchEditor({
	layout,
	adjust,
	move,
}: {
	layout: HarborLayout;
	adjust: (change: Partial<HarborSketch>) => void;
	move: (id: string, point: HarborPoint) => boolean;
}) {
	const [tool, setTool] = useState<(typeof tools)[number]["id"]>("channel");
	const [active, setActive] = useState<string>();
	const [stroke, setStroke] = useState<HarborPoint[]>();
	const [message, setMessage] = useState("");
	const drawing = useRef<{ pointer: number; points: Map<number, HarborPoint> }>(
		null,
	);
	const house = layout.houses.find((item) => item.id === active);

	function moveHouse(id: string, point: HarborPoint) {
		setMessage(
			move(id, point)
				? "Prédio movido."
				: "Escolha um espaço livre na mesma margem.",
		);
	}

	function collect(event: PointerEvent<HTMLButtonElement>) {
		const draft = drawing.current;
		if (!draft || draft.pointer !== event.pointerId) return;
		const { x, z } = mapPoint(event);
		const row = Math.max(-15, Math.min(15, Math.round(z)));
		draft.points.set(row, {
			x: Math.max(-MAX_CANAL_OFFSET, Math.min(MAX_CANAL_OFFSET, x)),
			z: row,
		});
		setStroke([...draft.points.values()].sort((a, b) => a.z - b.z));
	}

	function start(event: PointerEvent<HTMLButtonElement>) {
		if (!event.isPrimary || event.button !== 0) return;
		setMessage("");
		const point = mapPoint(event);
		if (tool === "bridge") {
			adjust({ crossing: point.z });
			return;
		}
		if (tool === "house") {
			const target = layout.houses.find(
				(item) =>
					Math.abs(item.x - point.x) <= item.width / 2 &&
					Math.abs(item.z - point.z) <= item.depth / 2,
			);
			if (target) setActive(target.id);
			else if (house) moveHouse(house.id, point);
			return;
		}
		drawing.current = { pointer: event.pointerId, points: new Map() };
		event.currentTarget.setPointerCapture(event.pointerId);
		collect(event);
	}

	function finish(event: PointerEvent<HTMLButtonElement>) {
		const draft = drawing.current;
		if (draft?.pointer !== event.pointerId) return;
		collect(event);
		if (draft.points.size > 1) adjust({ trace: [...draft.points.values()] });
		else setMessage("Arraste para traçar o canal de cima a baixo.");
		drawing.current = null;
		setStroke(undefined);
	}

	return (
		<div className="grid gap-4 rounded-xl border border-border/70 bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,16rem)] sm:p-4">
			<button
				type="button"
				tabIndex={-1}
				aria-label="Planta de desenho"
				className="aspect-[7/5] w-full touch-none cursor-crosshair self-center overflow-hidden rounded-lg border border-border/70 bg-muted"
				onPointerDown={start}
				onPointerMove={collect}
				onPointerUp={finish}
				onLostPointerCapture={() => {
					drawing.current = null;
					setStroke(undefined);
				}}
			>
				<span className="pointer-events-none block size-full">
					<HarborPlan
						layout={layout}
						activeHouse={tool === "house" ? house?.id : undefined}
						stroke={stroke}
					/>
				</span>
			</button>
			<div className="flex min-w-0 flex-col gap-3">
				<fieldset
					aria-label="Ferramenta do rascunho"
					className="flex flex-wrap gap-1.5 sm:flex-col"
				>
					{tools.map(({ id, label, icon: Icon }) => (
						<Button
							key={id}
							size="touch"
							type="button"
							className="justify-start"
							variant={id === tool ? "secondary" : "ghost"}
							aria-pressed={id === tool}
							onClick={() => {
								setTool(id);
								setMessage("");
							}}
						>
							<Icon /> {label}
						</Button>
					))}
				</fieldset>
				<p className="text-sm text-muted-foreground">
					{
						{
							channel:
								"Arraste de cima a baixo para desenhar o caminho da água.",
							bridge: "Toque na altura onde a ponte deve cruzar o canal.",
							house:
								"Selecione um prédio e toque no novo lugar na mesma margem.",
						}[tool]
					}
				</p>
				{tool === "channel" && (
					<div className="flex flex-wrap gap-1.5">
						<Button
							type="button"
							size="touch"
							variant="outline"
							onClick={() => adjust({ trace: [] })}
						>
							Canal reto
						</Button>
						<Button
							type="button"
							size="touch"
							variant="outline"
							onClick={() => adjust({ trace: initialHarbor.trace })}
						>
							Canal em curva
						</Button>
					</div>
				)}
				{tool === "house" && layout.houses.length > 0 && (
					<>
						<SelectRoot
							value={house?.id ?? null}
							onValueChange={(id) => setActive(id ?? undefined)}
						>
							<SelectTrigger aria-label="Selecionar prédio">
								<SelectValue>
									{house
										? buildingLabel(house.id, house.side)
										: "Escolha um prédio"}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{layout.houses.map(({ id, side }) => (
									<SelectItem key={id} value={id}>
										{buildingLabel(id, side)}
									</SelectItem>
								))}
							</SelectContent>
						</SelectRoot>
						{house && (
							<div className="flex flex-wrap gap-1">
								{moves.map(({ icon: Icon, label, dx, dz }) => (
									<Button
										key={label}
										type="button"
										variant="outline"
										size="icon-touch"
										aria-label={label}
										onClick={() =>
											moveHouse(house.id, { x: house.x + dx, z: house.z + dz })
										}
									>
										<Icon />
									</Button>
								))}
							</div>
						)}
					</>
				)}
				{message && (
					<output className="text-sm text-muted-foreground">{message}</output>
				)}
			</div>
		</div>
	);
}
