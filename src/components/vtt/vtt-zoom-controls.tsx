import { Focus, Maximize, Minus, Plus, Undo2, X } from "lucide-react";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { VTTGraphicsMenu } from "@/components/vtt/vtt-graphics-menu";
import type { StudioCameraMode } from "@/components/vtt-v2/studio-camera-angle";
import type { StudioCameraControls } from "@/components/vtt-v2/studio-table-3d";
import { cn } from "@/lib/utils";
import { ZOOM_ABOVE_GRID_BAR_CLASS } from "@/lib/vtt/grid-bar-layout";
import { readPlanInsets } from "@/lib/vtt/plan-camera";
import { stage } from "@/lib/vtt/stage";
import { sceneOverviewViewport, zoomFreeCenter } from "@/lib/vtt/viewport";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useCompactTable } from "./use-compact-table";

export function VTTZoomControls({
	view3D,
}: {
	view3D?: {
		active: boolean;
		previewing?: boolean;
		attackViewAvailable?: boolean;
		cameraPings?: { follow: boolean; onChange: (follow: boolean) => void };
		mode: StudioCameraMode;
		onToggleAngle: () => void;
		lowWalls: boolean;
		onToggleWalls: () => void;
		camera: RefObject<StudioCameraControls | null>;
		onToggle: () => void;
	};
}) {
	// Só o número: arrastar o mapa não muda nada aqui.
	const percent = useVTTStore((s) => Math.round(s.viewport.scale * 100));
	const setViewport = useVTTStore((s) => s.setViewport);
	const scenes = useVTTStore((s) => s.scenes);
	const activeSceneId = useVTTStore((s) => s.activeSceneId);
	const scene = scenes.find((s) => s.id === activeSceneId);
	// 390 px: com a barra do grid aberta, o zoom sobe para ficar acima dela.
	const gridBarOpen = useVTTStore((s) => s.isGM && s.showGridSettings);
	const gridMoreOpen = useVTTStore((s) => s.gridMoreOpen);
	const orbit = view3D?.active ? view3D.camera : null;
	const controlsRef = useRef<HTMLDivElement>(null);
	const restoreRef = useRef<HTMLButtonElement>(null);
	const hasAttackView = Boolean(
		orbit && !view3D?.previewing && view3D?.attackViewAvailable,
	);
	const hasScene = Boolean(scene);
	// No celular, pinçar já aproxima: os ajustes de câmera ficam a um toque.
	const compact = useCompactTable();
	const [cameraOpen, setCameraOpen] = useState(false);
	const zoomPosition =
		gridBarOpen && !view3D?.previewing
			? ZOOM_ABOVE_GRID_BAR_CLASS[gridMoreOpen ? "open" : "closed"]
			: undefined;
	// biome-ignore lint/correctness/useExhaustiveDependencies: a posição CSS muda sem redimensionar a barra.
	useLayoutEffect(() => {
		const element = controlsRef.current;
		const surface = element?.closest<HTMLElement>(".vtt-surface");
		if (!hasScene || !element || !surface) return;
		const update = () => {
			const top = Math.min(
				element.getBoundingClientRect().top,
				restoreRef.current?.getBoundingClientRect().top ??
					Number.POSITIVE_INFINITY,
			);
			const clearance = surface.getBoundingClientRect().bottom - top + 8;
			surface.style.setProperty("--vtt-zoom-clearance", `${clearance}px`);
		};
		update();
		const observer = new ResizeObserver(update);
		observer.observe(element);
		observer.observe(surface);
		return () => {
			observer.disconnect();
			surface.style.removeProperty("--vtt-zoom-clearance");
		};
	}, [hasScene, zoomPosition, hasAttackView, compact, cameraOpen]);

	const zoom = (factor: number) => {
		if (orbit) {
			orbit.current?.zoomBy(factor);
			return;
		}
		zoomTo(useVTTStore.getState().viewport.scale * factor);
	};
	const zoomTo = (scale: number) => {
		const { viewport } = useVTTStore.getState();
		setViewport(
			zoomFreeCenter(
				viewport,
				scale,
				{ width: window.innerWidth, height: window.innerHeight },
				readPlanInsets(),
			),
		);
	};
	const fit = () => {
		if (orbit) {
			orbit.current?.reframe();
			return;
		}
		if (!scene) return;
		const fit = sceneOverviewViewport(
			scene,
			{ width: window.innerWidth, height: window.innerHeight },
			readPlanInsets(),
		);
		if (fit) setViewport(fit);
	};
	const button =
		"flex size-[44px] items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]";
	const pill =
		"pointer-events-auto flex items-center justify-center gap-0.5 rounded-2xl border border-border/70 bg-card/95 p-0.5 shadow-lg backdrop-blur-md";
	const frameButton = (
		<button
			type="button"
			className={button}
			onClick={fit}
			title={orbit ? "Enquadrar cena 3D" : "Enquadrar mapa"}
			aria-label={orbit ? "Enquadrar cena 3D" : "Enquadrar mapa"}
		>
			<Maximize className="size-4" />
		</button>
	);
	const adjustments = (
		<>
			<button
				type="button"
				className={button}
				onClick={() => zoom(0.8)}
				title={orbit ? "Diminuir zoom 3D" : "Diminuir zoom"}
				aria-label={orbit ? "Diminuir zoom 3D" : "Diminuir zoom"}
			>
				<Minus className="size-4" />
			</button>
			{!orbit && (
				<button
					type="button"
					className="h-11 min-w-14 rounded-xl px-2 text-xs font-medium tabular-nums text-foreground transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary [@media(hover:hover)]:hover:bg-accent"
					onClick={() => zoomTo(1)}
					title="Redefinir Zoom para 100%"
				>
					{percent}%
				</button>
			)}
			<button
				type="button"
				className={button}
				onClick={() => zoom(1.25)}
				title={orbit ? "Aumentar zoom 3D" : "Aumentar zoom"}
				aria-label={orbit ? "Aumentar zoom 3D" : "Aumentar zoom"}
			>
				<Plus className="size-4" />
			</button>
			{view3D?.active && (
				<Button
					type="button"
					variant={view3D.mode === "tactical" ? "secondary" : "ghost"}
					size="touch"
					className="min-w-[44px] shrink-0 px-2.5 text-xs"
					aria-pressed={view3D.mode === "tactical"}
					aria-label="Vista de cima"
					onClick={view3D.onToggleAngle}
				>
					<span className="sm:hidden">Topo</span>
					<span className="hidden sm:inline">Vista de cima</span>
				</Button>
			)}
			{view3D?.active && (
				<Button
					type="button"
					variant={view3D.lowWalls ? "secondary" : "ghost"}
					size="touch"
					className="min-w-[44px] shrink-0 px-2.5 text-xs"
					aria-pressed={view3D.lowWalls}
					aria-label="Paredes baixas"
					onClick={view3D.onToggleWalls}
				>
					<span className="sm:hidden">Paredes</span>
					<span className="hidden sm:inline">Paredes baixas</span>
				</Button>
			)}
			{view3D?.active && <VTTGraphicsMenu cameraPings={view3D.cameraPings} />}
		</>
	);
	const viewButton = (
		<>
			{view3D && (
				<Button
					type="button"
					variant="secondary"
					size="touch"
					className="shrink-0"
					aria-pressed={view3D.active}
					aria-label={view3D.active ? "Voltar à planta" : "Vista 3D"}
					onClick={view3D.onToggle}
				>
					{view3D.active
						? compact
							? "Planta"
							: "Voltar à planta"
						: compact
							? "3D"
							: "Vista 3D"}
				</Button>
			)}
		</>
	);
	if (compact && scene)
		return (
			<div
				ref={controlsRef}
				data-slot="vtt-zoom-controls"
				data-vtt-camera-open={cameraOpen || undefined}
				className={cn(
					"pointer-events-none absolute right-[max(0.5rem,env(safe-area-inset-right))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 flex flex-col items-end gap-1.5 select-none",
					zoomPosition,
				)}
			>
				{cameraOpen && (
					<fieldset className={cn(pill, "max-w-full")}>
						<legend className="sr-only">Ajustes da câmera</legend>
						{frameButton}
						{adjustments}
					</fieldset>
				)}
				<div {...stage("camera")} className={pill}>
					{hasAttackView && (
						<button
							type="button"
							className={button}
							title="Voltar ao enquadramento anterior"
							aria-label="Voltar ao enquadramento anterior"
							onClick={() => orbit?.current?.restoreAttackView?.()}
						>
							<Undo2 className="size-4" />
						</button>
					)}
					<button
						type="button"
						className={cn(button, cameraOpen && "bg-accent text-foreground")}
						aria-expanded={cameraOpen}
						aria-label="Ajustes da câmera"
						title="Enquadrar, aproximar e afastar"
						onClick={() => setCameraOpen(!cameraOpen)}
					>
						{cameraOpen ? (
							<X className="size-[1.125rem]" />
						) : (
							<Focus className="size-[1.125rem]" />
						)}
					</button>
					{viewButton}
				</div>
			</div>
		);
	return (
		<>
			{scene && (
				<div
					ref={controlsRef}
					data-slot="vtt-zoom-controls"
					className={cn(
						"absolute bottom-3 left-1/2 z-30 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-0.5 rounded-2xl border border-border/70 bg-card/95 p-1 shadow-xl backdrop-blur-md select-none",
						zoomPosition,
					)}
				>
					{frameButton}
					{hasAttackView && (
						<button
							type="button"
							ref={restoreRef}
							className={cn(
								button,
								"absolute bottom-full left-0 mb-1 border border-border/70 bg-card/95 shadow-md sm:static sm:mb-0 sm:border-transparent sm:bg-transparent sm:shadow-none",
							)}
							title="Voltar ao enquadramento anterior"
							aria-label="Voltar ao enquadramento anterior"
							onClick={() => orbit?.current?.restoreAttackView?.()}
						>
							<Undo2 className="size-4" />
						</button>
					)}
					<span
						aria-hidden
						className={cn(
							"mx-0.5 h-6 w-px bg-border",
							orbit && "hidden sm:block",
						)}
					/>
					{adjustments}
					{viewButton}
				</div>
			)}
		</>
	);
}
