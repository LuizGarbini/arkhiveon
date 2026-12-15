import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { LightLevel } from "@/lib/vtt/vision";
import { doorIconCenter, isOpenable } from "@/lib/vtt/walls";
import { prepareStudioMapTable } from "./studio-map-table";
import {
	type StudioInitialOpenings,
	type StudioMap,
	tileAt,
} from "./studio-model";
import { findStudioRoom } from "./studio-room-furnishing";
import StudioTable3D, { type StudioCameraControls } from "./studio-table-3d";
import type { StudioTableScene } from "./studio-table-model";

export default function StudioGeneratedMapPreview({
	map,
	ambientLight,
	cameraScope,
	onReturnToPlan,
	onSaveInitialOpenings,
	fillDialog,
}: {
	map: StudioMap;
	ambientLight?: LightLevel;
	cameraScope: string;
	onReturnToPlan: () => void;
	onSaveInitialOpenings?: (openings: StudioInitialOpenings) => void;
	fillDialog?: boolean;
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
	const openings = scene.walls.filter(isOpenable);
	function openingPoint(wall: (typeof openings)[number]) {
		const center = doorIconCenter(wall);
		return { x: center.x / scene.width, y: center.y / scene.height };
	}
	const initialOpenings: StudioInitialOpenings = {};
	if (onSaveInitialOpenings) {
		for (const wall of openings) {
			if (!wall.isOpen || (wall.kind !== "door" && wall.kind !== "window"))
				continue;
			const { col, row } = tileAt(openingPoint(wall), preview);
			const key = `${col},${row}`;
			if (preview.tiles[key] === wall.kind) initialOpenings[key] = wall.kind;
		}
	}
	const saved = Object.entries(preview.initialOpenings ?? {});
	const initialStateChanged =
		saved.length !== Object.keys(initialOpenings).length ||
		saved.some(([key, kind]) => initialOpenings[key] !== kind);

	function changeOpenings(open: boolean | undefined, id?: string) {
		setResult((current) => {
			if (current?.map !== preview || !current.scene) return current;
			return {
				...current,
				scene: {
					...current.scene,
					walls: current.scene.walls.map((wall) =>
						isOpenable(wall) && (id === undefined || wall.id === id)
							? { ...wall, isOpen: open ?? !wall.isOpen }
							: wall,
					),
				},
			};
		});
	}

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
		<div
			className={cn(
				"@container relative grid w-full min-w-0 gap-2",
				fillDialog && "grid-rows-[minmax(10rem,1fr)_auto]",
			)}
		>
			<StudioTable3D
				cameraScope={cameraScope}
				cameraRef={camera}
				cameraMode={topView ? "tactical" : "orbit"}
				className={
					fillDialog ? "h-full w-full" : "h-[clamp(15rem,45dvh,26rem)] w-full"
				}
				scene={scene}
				cue={null}
				selected=""
				lights={scene.lights}
				ambientLight={ambientLight ?? scene.ambientLight}
				pickOpenings={openings.length > 0}
				onOpening={
					openings.length ? (id) => changeOpenings(undefined, id) : undefined
				}
				showCameraControls
				onReturnToPlan={onReturnToPlan}
			/>
			<div className="grid grid-cols-2 gap-2 @xl:flex @xl:flex-wrap @xl:justify-end @max-xl:[&>button]:whitespace-normal @max-xl:[&>button]:px-1 @max-xl:[&>button]:leading-tight">
				<Button
					type="button"
					size="touch"
					variant={topView ? "secondary" : "outline"}
					aria-pressed={topView}
					onClick={() => setTopView((current) => !current)}
				>
					Vista de cima
				</Button>
				{openings.length > 0 && (
					<DropdownMenu>
						<DropdownMenuTrigger
							render={<Button type="button" variant="outline" size="touch" />}
						>
							Portas e janelas
						</DropdownMenuTrigger>
						<DropdownMenuContent className="w-56" align="end">
							<DropdownMenuItem
								onClick={() => changeOpenings(true)}
								disabled={openings.every(({ isOpen }) => isOpen)}
							>
								Abrir todas
							</DropdownMenuItem>
							<DropdownMenuItem
								onClick={() => changeOpenings(false)}
								disabled={openings.every(({ isOpen }) => !isOpen)}
							>
								Fechar todas
							</DropdownMenuItem>
							<DropdownMenuSeparator />
							{openings.map((wall) => {
								const point = openingPoint(wall);
								const { col, row } = tileAt(point, preview);
								return (
									<DropdownMenuItem
										key={wall.id}
										onClick={() => {
											changeOpenings(undefined, wall.id);
											inspect(point);
										}}
									>
										<span>
											{wall.isOpen ? "Fechar" : "Abrir"}{" "}
											{wall.kind === "window" ? "janela" : "porta"}
										</span>
										<span className="ml-auto text-xs text-muted-foreground tabular-nums">
											L{row + 1} · C{col + 1}
										</span>
									</DropdownMenuItem>
								);
							})}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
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
				{onSaveInitialOpenings && openings.length > 0 && (
					<Button
						type="button"
						size="touch"
						disabled={!initialStateChanged || preview !== map}
						onClick={() => onSaveInitialOpenings(initialOpenings)}
					>
						Salvar estado inicial
					</Button>
				)}
			</div>
			{result.map !== map && (
				<output className="pointer-events-none absolute top-2 left-2 rounded-md border border-border/70 bg-card/95 px-2 py-1 text-xs text-muted-foreground">
					Atualizando a prévia…
				</output>
			)}
		</div>
	);
}
