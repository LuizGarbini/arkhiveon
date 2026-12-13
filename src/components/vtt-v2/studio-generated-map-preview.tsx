import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { LightLevel } from "@/lib/vtt/vision";
import { prepareStudioMapTable } from "./studio-map-table";
import { type StudioMap, tileAt } from "./studio-model";
import { findStudioRoom } from "./studio-room-furnishing";
import StudioTable3D, { type StudioCameraControls } from "./studio-table-3d";
import type { StudioTableScene } from "./studio-table-model";

export default function StudioGeneratedMapPreview({
	map,
	ambientLight,
	cameraScope,
	onReturnToPlan,
	canvasClassName,
}: {
	map: StudioMap;
	ambientLight?: LightLevel;
	cameraScope: string;
	onReturnToPlan: () => void;
	canvasClassName?: string;
}) {
	const camera = useRef<StudioCameraControls>(null);
	const [topView, setTopView] = useState(false);
	const [result, setResult] = useState<{
		map: StudioMap;
		cameraScope: string;
		scene: StudioTableScene | null;
	}>();

	useEffect(() => {
		const controller = new AbortController();
		const { signal } = controller;
		void prepareStudioMapTable(map, { includePlan: false, signal }).then(
			(scene) => {
				if (!signal.aborted) setResult({ map, cameraScope, scene });
			},
			() => {
				if (!signal.aborted) setResult({ map, cameraScope, scene: null });
			},
		);
		return () => controller.abort();
	}, [map, cameraScope]);

	if (
		result?.cameraScope !== cameraScope ||
		(result.map !== map && !result.scene)
	) {
		return (
			<output className="grid min-h-60 place-items-center text-sm text-muted-foreground">
				Montando a prévia 3D…
			</output>
		);
	}

	if (!result.scene) {
		return (
			<div className="grid min-h-60 place-content-center justify-items-center gap-3 p-4 text-center">
				<p role="alert" className="text-sm text-muted-foreground">
					Não foi possível montar a prévia 3D deste mapa.
				</p>
				<Button
					type="button"
					size="touch"
					variant="outline"
					onClick={onReturnToPlan}
				>
					Voltar à planta
				</Button>
			</div>
		);
	}

	const scene = result.scene;
	const preview = result.map;
	const entry = preview.entryPoint ?? preview.token;
	const rooms = preview.roomLabels ?? [];

	function inspect(point: StudioMap["token"]) {
		const cell = tileAt(point, preview);
		const room = findStudioRoom(preview, cell);
		const left = Math.max(0, room ? room.left - 0.5 : cell.col - 2);
		const right = Math.min(
			preview.width,
			room ? room.right + 1.5 : cell.col + 3,
		);
		const top = Math.max(0, room ? room.top - 0.5 : cell.row - 2);
		const bottom = Math.min(
			preview.height,
			room ? room.bottom + 1.5 : cell.row + 3,
		);
		camera.current?.focusRegion(
			{
				x: (left * scene.width) / preview.width,
				y: (top * scene.height) / preview.height,
			},
			{
				x: (right * scene.width) / preview.width,
				y: (bottom * scene.height) / preview.height,
			},
		);
	}

	return (
		<div className="relative w-full min-w-0 space-y-2">
			<StudioTable3D
				cameraScope={cameraScope}
				cameraRef={camera}
				cameraMode={topView ? "tactical" : "orbit"}
				className={cn("h-[clamp(15rem,45dvh,26rem)] w-full", canvasClassName)}
				scene={scene}
				cue={null}
				selected=""
				lights={scene.lights}
				ambientLight={ambientLight ?? scene.ambientLight}
				showCameraControls
				onReturnToPlan={onReturnToPlan}
			/>
			<div className="flex flex-wrap justify-end gap-2">
				<Button
					type="button"
					size="touch"
					variant={topView ? "secondary" : "outline"}
					aria-pressed={topView}
					onClick={() => setTopView((current) => !current)}
				>
					Vista de cima
				</Button>
				<DropdownMenu>
					<DropdownMenuTrigger
						render={<Button type="button" variant="outline" size="touch" />}
					>
						Enquadrar local
					</DropdownMenuTrigger>
					<DropdownMenuContent className="w-52" align="end">
						<DropdownMenuItem onClick={() => inspect(entry)}>
							Entrada
						</DropdownMenuItem>
						{rooms.map(({ name, point }) => (
							<DropdownMenuItem
								key={`${point.x},${point.y}`}
								onClick={() => inspect(point)}
							>
								{name}
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
			{result.map !== map && (
				<output className="pointer-events-none absolute top-2 left-2 rounded-md border border-border/70 bg-card/95 px-2 py-1 text-xs text-muted-foreground">
					Atualizando a prévia…
				</output>
			)}
		</div>
	);
}
