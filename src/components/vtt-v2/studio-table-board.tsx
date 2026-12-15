import { DoorClosed, DoorOpen, Grid2X2, Shield } from "lucide-react";
import { type PointerEvent, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { AREA_EFFECTS } from "@/lib/vtt/area-impact";
import { LIGHT_LEVEL_SHADE, lightFootprint } from "@/lib/vtt/light-zones";
import { doorIconCenter, isOpenable, type WallPoint } from "@/lib/vtt/walls";
import type { StudioAttackAim } from "./studio-attack-aim";
import type { StudioDiscoveryMarker } from "./studio-discovery";
import type { StudioBoardCue } from "./studio-encounter-panel";
import type { StudioFog } from "./studio-fog-mask";
import type { StudioTableScene, StudioToken } from "./studio-table-model";

type Tool = "wall" | "door" | "erase";

function labelPoint(point: WallPoint, scene: StudioTableScene) {
	return {
		left: `${(point.x / scene.width) * 100}%`,
		top: `${((point.y - scene.top) / (scene.bottom - scene.top)) * 100}%`,
	};
}

const arrows: Record<string, WallPoint> = {
	ArrowLeft: { x: -1, y: 0 },
	ArrowRight: { x: 1, y: 0 },
	ArrowUp: { x: 0, y: -1 },
	ArrowDown: { x: 0, y: 1 },
};

function StudioPlanLight({ scene }: { scene: StudioTableScene }) {
	const maskId = useId();
	const { ambientLight = "bright", bottom, lights, top, walls, width } = scene;
	const shade = LIGHT_LEVEL_SHADE[ambientLight];
	const height = bottom - top;
	const lamps = useMemo(
		() =>
			shade
				? (lights ?? [])
						.filter(({ level }) => level !== "dark")
						.map((light) => ({
							light,
							points: lightFootprint(light, walls, { width, top, bottom })
								.map(({ x, y }) => `${x},${y}`)
								.join(" "),
						}))
				: [],
		[bottom, lights, shade, top, walls, width],
	);

	if (!shade) return null;
	return (
		<g pointerEvents="none">
			{lamps.length > 0 && (
				<defs>
					{lamps.map(({ light: { id, level, x, y, radius } }, index) => (
						<radialGradient
							key={id}
							id={`${maskId}-${index}`}
							gradientUnits="userSpaceOnUse"
							cx={x}
							cy={y}
							r={radius}
						>
							<stop
								stopColor="black"
								stopOpacity={level === "bright" ? 1 : 0.55}
							/>
							<stop offset="100%" stopColor="black" stopOpacity={0} />
						</radialGradient>
					))}
					<mask
						id={maskId}
						maskUnits="userSpaceOnUse"
						x={0}
						y={top}
						width={width}
						height={height}
					>
						<rect x={0} y={top} width={width} height={height} fill="white" />
						{lamps.map(({ light, points }, index) => (
							<polygon
								key={light.id}
								points={points}
								fill={`url(#${maskId}-${index})`}
							/>
						))}
					</mask>
				</defs>
			)}
			<rect
				x={0}
				y={top}
				width={width}
				height={height}
				fill="black"
				opacity={shade}
				mask={lamps.length ? `url(#${maskId})` : undefined}
			/>
		</g>
	);
}

/** O desconhecido some, e o que já foi visto fica na penumbra, como no 3D. */
function StudioPlanFog({
	scene: { width, top, bottom },
	fog,
}: {
	scene: StudioTableScene;
	fog: StudioFog;
}) {
	const maskId = useId();
	const area = { x: 0, y: 0, width, height: bottom - top };
	return (
		<g pointerEvents="none" transform={`translate(0 ${top})`}>
			<mask id={maskId} maskUnits="userSpaceOnUse" {...area}>
				<rect {...area} fill="white" />
				{fog.remembered.map(({ x, y, w, h }) => (
					<rect
						key={`${x}:${y}`}
						x={x}
						y={y}
						width={w}
						height={h}
						fill="#8c8c8c"
					/>
				))}
				{fog.visible.map((outline) => (
					<polygon
						key={`${outline[0]?.x}:${outline[0]?.y}`}
						points={outline.map(({ x, y }) => `${x},${y}`).join(" ")}
						fill="black"
					/>
				))}
			</mask>
			<rect {...area} className="fill-background" mask={`url(#${maskId})`} />
		</g>
	);
}

export function StudioTableBoard({
	scene,
	tool,
	selected,
	marker,
	grid,
	targeting,
	attackAim,
	areaTargetIds,
	cue,
	defeated,
	enemyIds,
	markers,
	zoom,
	onMapPoint,
	onToken,
	onMove,
	onDoor,
	fog,
	knownDoors,
}: {
	fog?: StudioFog | null;
	/** Portas que o grupo já conhece. Sem valor, todas aparecem. */
	knownDoors?: ReadonlySet<string>;
	scene: StudioTableScene;
	tool: Tool | null;
	selected: string;
	marker: WallPoint | null;
	grid: boolean;
	targeting: boolean;
	attackAim?: StudioAttackAim;
	areaTargetIds?: ReadonlySet<string>;
	cue: StudioBoardCue | null;
	defeated?: readonly string[];
	/** Peças adversárias no encontro. Fora de um encontro, todas ficam neutras. */
	enemyIds?: ReadonlySet<string>;
	markers?: readonly StudioDiscoveryMarker[];
	zoom: number;
	onMapPoint: (point: WallPoint) => void;
	onToken: (id: string) => void;
	onMove: (id: string, point: WallPoint) => void;
	onDoor: (id: string) => void;
}) {
	const board = useRef<HTMLDivElement>(null);
	const gridId = useId();
	const gesture = useRef<{ id: string; x: number; y: number; pointer: number }>(
		null,
	);
	const [drag, setDrag] = useState<{ id: string; point: WallPoint } | null>(
		null,
	);
	const height = scene.bottom - scene.top;
	const aimFrom = scene.tokens.find(({ id }) => id === attackAim?.attackerId);
	const aimTo = scene.tokens.find(({ id }) => id === attackAim?.targetId);

	function readPoint(event: PointerEvent) {
		const bounds = board.current?.getBoundingClientRect();
		if (!bounds) return null;
		return {
			x: ((event.clientX - bounds.left) / bounds.width) * scene.width,
			y: ((event.clientY - bounds.top) / bounds.height) * height + scene.top,
		};
	}

	function startToken(
		event: PointerEvent<HTMLButtonElement>,
		token: StudioToken,
	) {
		if (!event.isPrimary || event.button !== 0 || tool || targeting) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		gesture.current = {
			id: token.id,
			x: event.clientX,
			y: event.clientY,
			pointer: event.pointerId,
		};
		onToken(token.id);
	}

	function dragToken(event: PointerEvent<HTMLButtonElement>) {
		const current = gesture.current;
		if (
			current?.pointer !== event.pointerId ||
			Math.hypot(event.clientX - current.x, event.clientY - current.y) < 4
		)
			return;
		const point = readPoint(event);
		if (point) setDrag({ id: current.id, point });
	}

	function endToken(event: PointerEvent<HTMLButtonElement>) {
		const current = gesture.current;
		if (current?.pointer !== event.pointerId) return;
		const point = readPoint(event);
		if (
			point &&
			Math.hypot(event.clientX - current.x, event.clientY - current.y) >= 4
		)
			onMove(current.id, point);
		gesture.current = null;
		setDrag(null);
	}

	return (
		<div className="max-h-[var(--studio-combat-height,52dvh)] overflow-auto rounded-xl border border-border/70 bg-background">
			<div
				ref={board}
				className="relative isolate mx-auto overflow-hidden"
				style={{
					aspectRatio: scene.width / height,
					width: `calc(min(100%, (var(--studio-combat-height, 52dvh) - 2px) * ${scene.width / height}) * ${zoom})`,
				}}
			>
				<svg
					className="block size-full"
					viewBox={`0 ${scene.top} ${scene.width} ${height}`}
					role="img"
					aria-label={`Planta de ${scene.title}`}
				>
					<image
						href={scene.planImage ?? scene.image}
						x={0}
						y={0}
						width={scene.width}
						height={scene.height}
					/>
					<StudioPlanLight scene={scene} />
					{grid && (
						<defs>
							<pattern
								id={gridId}
								width={scene.cell}
								height={scene.cell}
								patternUnits="userSpaceOnUse"
							>
								<path
									d={`M ${scene.cell} 0 H 0 V ${scene.cell}`}
									fill="none"
									className="stroke-foreground/55"
									strokeWidth="0.75"
								/>
							</pattern>
						</defs>
					)}
					{grid && (
						<rect
							x={0}
							y={scene.top}
							width={scene.width}
							height={height}
							fill={`url(#${gridId})`}
						/>
					)}
					{scene.walls.map((wall) => {
						if (!tool && !isOpenable(wall)) return null;
						return (
							<line
								key={wall.id}
								x1={wall.x1}
								y1={wall.y1}
								x2={wall.x2}
								y2={wall.y2}
								strokeWidth={tool ? 4 : 3}
								strokeLinecap="round"
								className={
									isOpenable(wall)
										? wall.isOpen
											? "stroke-foreground/65"
											: wall.kind === "window"
												? "stroke-primary"
												: "stroke-amber-300"
										: "stroke-primary"
								}
								strokeDasharray={isOpenable(wall) ? "5 4" : undefined}
							/>
						);
					})}
					{fog && <StudioPlanFog scene={scene} fog={fog} />}
					{marker && (
						<circle
							cx={marker.x}
							cy={marker.y}
							r={7}
							className="fill-primary stroke-foreground"
							strokeWidth={2}
						/>
					)}
					{aimFrom && aimTo && (
						<line
							x1={aimFrom.point.x}
							y1={aimFrom.point.y}
							x2={aimTo.point.x}
							y2={aimTo.point.y}
							strokeWidth={2}
							strokeLinecap="round"
							strokeDasharray={attackAim?.obstructed ? "5 4" : undefined}
							className={
								attackAim?.obstructed ? "stroke-destructive" : "stroke-primary"
							}
						/>
					)}
					{cue?.footprint ? (
						<polygon
							key={cue.key}
							style={
								cue.effect && cue.kind !== "invalid"
									? {
											fill: AREA_EFFECTS[cue.effect].color,
											fillOpacity: cue.kind === "preview" ? 0.2 : 0.4,
											stroke: AREA_EFFECTS[cue.effect].color,
										}
									: undefined
							}
							points={cue.footprint.points
								.map(({ x, y }) => [x, y].join(","))
								.join(" ")}
							strokeWidth={2}
							strokeLinejoin="round"
							className={
								cue.kind === "preview"
									? "pointer-events-none fill-primary/20 stroke-primary"
									: "pointer-events-none studio-combat-impact fill-primary/40 stroke-primary"
							}
						/>
					) : (
						cue && (
							<circle
								key={cue.key}
								cx={cue.point.x}
								cy={cue.point.y}
								r={cue.radius || scene.cell * 0.42}
								strokeWidth={2}
								className={`pointer-events-none ${cue.kind === "invalid" ? "fill-destructive/15 stroke-destructive" : cue.kind === "preview" ? "fill-primary/20 stroke-primary" : "studio-combat-impact fill-amber-300/30 stroke-amber-200"}`}
							/>
						)
					)}
				</svg>
				<button
					type="button"
					aria-label={
						tool
							? "Marcar posição na planta"
							: targeting
								? "Marcar alvo na planta"
								: "Mover token para um ponto no mapa"
					}
					tabIndex={-1}
					className={`absolute inset-0 block touch-auto ${tool || targeting ? "cursor-crosshair" : "cursor-default"}`}
					onPointerUp={(event) => {
						if (!event.isPrimary || event.button !== 0) return;
						const point = readPoint(event);
						if (point) onMapPoint(point);
					}}
				/>
				{!tool &&
					scene.walls.filter(isOpenable).map((door, index) => {
						if (knownDoors && !knownDoors.has(door.id)) return null;
						const Icon =
							door.kind === "window"
								? Grid2X2
								: door.isOpen
									? DoorOpen
									: DoorClosed;
						return (
							<Button
								key={door.id}
								type="button"
								size="icon-touch"
								variant="ghost"
								className="absolute -translate-x-1/2 -translate-y-1/2"
								style={labelPoint(doorIconCenter(door), scene)}
								aria-label={`${door.isOpen ? "Fechar" : "Abrir"} ${door.kind === "window" ? "janela" : "porta"} ${index + 1}`}
								onClick={() => onDoor(door.id)}
							>
								<span
									className={`grid size-7 place-items-center rounded-lg border border-border bg-card shadow-md ${door.kind === "window" ? "text-primary" : "text-amber-300"}`}
								>
									<Icon />
								</span>
							</Button>
						);
					})}
				{!tool &&
					scene.tokens.map((token) => (
						<Button
							key={token.id}
							type="button"
							size="icon-touch"
							variant="ghost"
							className="absolute -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab rounded-full active:cursor-grabbing disabled:opacity-40"
							style={labelPoint(
								drag?.id === token.id ? drag.point : token.point,
								scene,
							)}
							aria-label={`Token de ${token.name}`}
							aria-description={enemyIds?.has(token.id) ? "Inimigo" : undefined}
							aria-pressed={
								targeting
									? attackAim?.targetId === token.id
									: selected === token.id
							}
							disabled={defeated?.includes(token.id)}
							onClick={() => onToken(token.id)}
							onPointerDown={(event) => startToken(event, token)}
							onPointerMove={dragToken}
							onPointerUp={endToken}
							onLostPointerCapture={() => {
								gesture.current = null;
								setDrag(null);
							}}
							onKeyDown={(event) => {
								const direction = arrows[event.key];
								if (!direction || targeting) return;
								event.preventDefault();
								onMove(token.id, {
									x: token.point.x + direction.x * scene.cell,
									y: token.point.y + direction.y * scene.cell,
								});
							}}
						>
							<span
								className={`grid size-8 place-items-center rounded-full border-2 bg-card text-foreground shadow-lg ${areaTargetIds?.has(token.id) ? "border-destructive ring-2 ring-background" : selected === token.id || attackAim?.targetId === token.id ? "border-primary ring-2 ring-background" : "border-border"}`}
							>
								{/* A inicial distingue as peças na planta, onde todas têm o mesmo tamanho. */}
								{token.name.trim() ? (
									<span
										aria-hidden
										className={`text-sm font-semibold leading-none ${enemyIds?.has(token.id) ? "text-destructive" : ""}`}
									>
										{token.name.trim().charAt(0).toLocaleUpperCase("pt-BR")}
									</span>
								) : (
									<Shield />
								)}
							</span>
						</Button>
					))}
				{markers?.map((marker) => (
					<Button
						key={marker.id}
						type="button"
						size="touch"
						variant="secondary"
						className="absolute z-20 -translate-x-1/2 -translate-y-full border-primary/50 bg-card/95 shadow-lg"
						style={labelPoint(marker.point, scene)}
						onClick={marker.onInspect}
					>
						{marker.label}
					</Button>
				))}
			</div>
		</div>
	);
}
