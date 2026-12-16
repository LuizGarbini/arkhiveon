import { lazy, Suspense, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { VTTAmbience } from "@/lib/vtt/ambience-audio";
import type { LightLevel } from "@/lib/vtt/vision";
import { MapThumbnail } from "./map-canvas";
import { StudioAmbienceSelect } from "./studio-ambience-select";
import { StudioAmbientLightSelect } from "./studio-ambient-light-select";
import {
	CANAL_COURSES,
	CANAL_WEATHER,
	type CanalCourse,
	type CanalWeather,
	createCanalDistrict,
	createCanalDraft,
} from "./studio-canal";
import {
	createCryptLevels,
	createDungeonDraft,
	DUNGEON_ROOM_COUNTS,
	DUNGEON_ROOM_DECORATIONS,
	DUNGEON_THEMES,
	type DungeonRoomCount,
	type DungeonRoomDecoration,
	type DungeonRoomDecorations,
	type DungeonTheme,
} from "./studio-dungeon";
import {
	DUNGEON_SKETCH_MAX_ROOMS,
	DUNGEON_SKETCH_SIDE,
	type DungeonLayout,
	dungeonSketchCell,
	dungeonSketchLayout,
	farthestRoom,
	sketchPassageKey,
} from "./studio-dungeon-layout";
import {
	hasElaborateArchitecture,
	hasRevisedFurnishing,
	STUDIO_DENSITIES,
	type StudioArchitecture,
	type StudioDensity,
} from "./studio-generator-options";
import { type StudioMap, validStudioEntry } from "./studio-model";
import {
	decodeStudioPlant,
	encodeStudioPlant,
	STUDIO_PLANT_CODE_LIMIT,
} from "./studio-plant-code";
import { ROOM_FURNISHINGS } from "./studio-room-furnishing";

const StudioGeneratedMapPreview = lazy(
	() => import("./studio-generated-map-preview"),
);

const densities = Object.keys(STUDIO_DENSITIES) as StudioDensity[];

const courseOptions = (Object.keys(CANAL_COURSES) as CanalCourse[]).map(
	(value) => ({ value, label: CANAL_COURSES[value] }),
);

const weatherOptions = (Object.keys(CANAL_WEATHER) as CanalWeather[]).map(
	(value) => ({
		value,
		label: CANAL_WEATHER[value],
	}),
);

const themes = (Object.keys(DUNGEON_THEMES) as DungeonTheme[]).map((value) => ({
	value,
	label: DUNGEON_THEMES[value],
}));
const roomSizes = DUNGEON_ROOM_COUNTS.map((value) => ({
	value,
	label: `${value} salas`,
}));
const houseSizes = DUNGEON_ROOM_COUNTS.map((value) => ({
	value,
	label: `${value} cômodos`,
}));
const blockSizes = DUNGEON_ROOM_COUNTS.map((value) => ({
	value,
	label: `${value} construções`,
}));

const layouts = [
	{
		value: "exploration",
		label: "Ramificada",
		description: "Sala a sala, com desvios e possíveis atalhos.",
	},
	{
		value: "linear",
		label: "Linear",
		description: "Um caminho da entrada até a última sala.",
	},
	{
		value: "loop",
		label: "Circuito",
		description: "Explore pelos dois lados e retorne sem refazer o caminho.",
	},
] as const satisfies readonly {
	value: DungeonLayout;
	label: string;
	description: string;
}[];

const densityHints: Record<StudioDensity, string> = {
	sparse: "Só as peças que mostram a função de cada sala.",
	normal: "Salas completas, com espaço para o combate.",
	rich: "Salas cheias de detalhes e com menos piso livre.",
};

const architectureHints: Partial<Record<DungeonTheme, string>> = {
	temple: "Nave com colunatas, abside redonda e capelas de formas diferentes.",
	cavern: "Câmaras grandes e apertadas, gargantas e colunas de rocha.",
	fort: "Baluartes nas quinas e arcadas em volta do pátio.",
};

const decorationOptions = [
	{ value: "auto" as const, label: "Automática" },
	...DUNGEON_ROOM_DECORATIONS.map((value) => ({
		value,
		label: ROOM_FURNISHINGS[value].label,
	})),
];

const sketchCells = Array.from(
	{ length: DUNGEON_SKETCH_SIDE ** 2 },
	(_, index) => index,
);
const emptySketch: readonly number[] = [];
const MAX_VARIATIONS = 12;
type Variation = { seed: number; groundDecor: number; lowerDecor: number };

function finishGeneratedMap(
	map: StudioMap,
	ambientLight?: LightLevel,
	ambience?: VTTAmbience | null,
): StudioMap {
	return {
		...map,
		...(ambientLight && { ambientLight }),
		...(ambience !== undefined && { ambiencePreset: ambience ?? undefined }),
		...(validStudioEntry(map, map.token) && { entryPoint: map.token }),
	};
}

export function DungeonCreator({
	onOpen,
}: {
	onOpen: (map: StudioMap, related?: StudioMap[]) => void;
}) {
	const themeId = useId();
	const sizeId = useId();
	const levelsId = useId();
	const encounterId = useId();
	const layoutDescriptionId = useId();
	const interiorsId = useId();
	const weatherId = useId();
	const courseId = useId();
	const densityHintId = useId();
	const architectureHintId = useId();
	const plantCodeId = useId();
	const [plantCode, setPlantCode] = useState("");
	const [codeFeedback, setCodeFeedback] = useState<{
		text: string;
		error?: boolean;
	}>();
	const [theme, setTheme] = useState<DungeonTheme>("crypt");
	const [size, setSize] = useState<DungeonRoomCount>(6);
	const [layout, setLayout] = useState<DungeonLayout>("exploration");
	const [drawPlan, setDrawPlan] = useState<{
		ground?: boolean;
		lower?: boolean;
	}>({});
	const [sketchRooms, setSketchRooms] = useState<{
		ground?: readonly number[];
		lower?: readonly number[];
	}>({});
	const [sketchClosures, setSketchClosures] = useState<{
		ground?: readonly number[];
		lower?: readonly number[];
	}>({});
	const [sketchFeedback, setSketchFeedback] = useState("");
	const [choosingRoom, setChoosingRoom] = useState<
		"entry" | "destination" | null
	>(null);
	const [destinations, setDestinations] = useState<
		Partial<Record<"ground" | "lower", number>>
	>({});
	const [roomDecorations, setRoomDecorations] = useState<
		Partial<Record<"ground" | "lower", DungeonRoomDecorations>>
	>({});
	// Sem valor, vale a mobília original de um código antigo.
	const [density, setDensity] = useState<StudioDensity | undefined>("normal");
	const [architecture, setArchitecture] = useState<StudioArchitecture>();
	const [canalCourse, setCanalCourse] = useState<CanalCourse>("straight");
	const [weather, setWeather] = useState<CanalWeather>("drizzle");
	const [includeInteriors, setIncludeInteriors] = useState(true);
	const [twoLevels, setTwoLevels] = useState(false);
	const [withEncounter, setWithEncounter] = useState(false);
	const [lowerPreview, setLowerPreview] = useState(false);
	const [preview3D, setPreview3D] = useState(false);
	const [sceneLights, setSceneLights] = useState<
		Partial<Record<"ground" | "lower", LightLevel>>
	>({});
	const [sceneAmbiences, setSceneAmbiences] = useState<
		Partial<Record<"ground" | "lower", VTTAmbience | null>>
	>({});
	const configurableLayout = theme === "crypt" || theme === "keep";
	const connected = theme === "crypt" && twoLevels;
	const canalInteriors = theme === "canal" && includeInteriors;
	const floor = connected && lowerPreview ? "lower" : "ground";
	const groundSketch =
		drawPlan.ground && configurableLayout
			? (sketchRooms.ground ?? emptySketch)
			: undefined;
	const lowerSketch =
		connected && drawPlan.lower
			? (sketchRooms.lower ?? emptySketch)
			: undefined;
	const sketch = floor === "lower" ? lowerSketch : groundSketch;
	const groundDestination = groundSketch?.length
		? destinations.ground
		: undefined;
	const lowerDestination = lowerSketch?.length ? destinations.lower : undefined;
	const destination = floor === "lower" ? lowerDestination : groundDestination;
	const groundRooms = groundSketch?.length ? roomDecorations.ground : undefined;
	const lowerRooms = lowerSketch?.length ? roomDecorations.lower : undefined;
	const decorations = floor === "lower" ? lowerRooms : groundRooms;
	const groundClosed = groundSketch?.length ? sketchClosures.ground : undefined;
	const lowerClosed = lowerSketch?.length ? sketchClosures.lower : undefined;
	const closed =
		(floor === "lower" ? lowerClosed : groundClosed) ?? emptySketch;
	const openPlan = sketch && dungeonSketchLayout(sketch, closed);
	const finalCell =
		destination ??
		(sketch && openPlan
			? sketch[farthestRoom(sketch.length, openPlan.connections)]
			: undefined);
	const roomsToDecorate =
		sketch?.slice(1).filter((cell) => cell !== finalCell) ?? [];
	const possiblePassages = sketch
		? (dungeonSketchLayout(sketch)?.connections ?? [])
		: [];
	const groundReady = groundSketch === undefined || groundSketch.length >= 2;
	const lowerReady = lowerSketch === undefined || lowerSketch.length >= 2;
	const sketchReady = floor === "lower" ? lowerReady : groundReady;
	const planReady = groundReady && lowerReady;
	const autoSize = !groundSketch || (connected && !lowerSketch);

	const sizes =
		theme === "canal" ? blockSizes : theme === "house" ? houseSizes : roomSizes;
	const [history, setHistory] = useState<{
		entries: Variation[];
		index: number;
	}>(() => ({
		entries: [
			{
				seed: Math.floor(Math.random() * 0x100000000),
				groundDecor: 0,
				lowerDecor: 0,
			},
		],
		index: 0,
	}));
	const { seed, groundDecor, lowerDecor } = history.entries[history.index];
	const levels = useMemo(
		() =>
			connected
				? createCryptLevels(
						size,
						seed,
						undefined,
						layout,
						withEncounter,
						[groundDecor, lowerDecor],
						groundReady ? groundSketch : undefined,
						lowerReady ? lowerSketch : undefined,
						[groundClosed, lowerClosed],
						[groundDestination, lowerDestination],
						[groundRooms, lowerRooms],
						{ density },
					)
				: [
						theme === "canal"
							? createCanalDraft(size, seed, weather, canalCourse, density)
							: createDungeonDraft(
									theme,
									size,
									seed,
									layout,
									withEncounter,
									groundDecor,
									groundReady ? groundSketch : undefined,
									groundClosed,
									groundDestination,
									groundRooms,
									{ density, architecture },
								),
					],
		[
			connected,
			theme,
			size,
			seed,
			layout,
			weather,
			canalCourse,
			density,
			architecture,
			withEncounter,
			groundDecor,
			lowerDecor,
			groundSketch,
			groundReady,
			lowerSketch,
			lowerReady,
			groundClosed,
			lowerClosed,
			groundDestination,
			lowerDestination,
			groundRooms,
			lowerRooms,
		],
	);
	const map = levels[floor === "lower" ? 1 : 0];
	const ambientLight = sceneLights[floor];
	const ambienceOverride = sceneAmbiences[floor];
	const ambience =
		ambienceOverride === undefined
			? map.ambiencePreset
			: (ambienceOverride ?? undefined);
	const cameraScope = [
		theme,
		seed,
		size,
		layout,
		connected,
		floor,
		sketch?.join(","),
		architecture,
	].join(":");

	function setClosedPassages(keys: readonly number[]) {
		setSketchClosures((current) => ({
			...current,
			[floor]: keys.length ? keys : undefined,
		}));
		setSketchFeedback("");
	}

	function editSketch(rooms: readonly number[]) {
		const keys = dungeonSketchLayout(rooms)?.connections.map(([a, b]) =>
			sketchPassageKey(rooms[a], rooms[b]),
		);
		setClosedPassages(closed.filter((key) => keys?.includes(key)));
		setSketchRooms((current) => ({ ...current, [floor]: rooms }));
		if (destination !== undefined && rooms.indexOf(destination) < 1)
			setDestination(undefined);
		if (decorations) {
			const remaining = Object.fromEntries(
				Object.entries(decorations).filter(
					([cell]) => rooms.indexOf(Number(cell)) > 0,
				),
			);
			setRoomDecorations((current) => ({
				...current,
				[floor]: Object.keys(remaining).length ? remaining : undefined,
			}));
		}
	}

	function decorateRoom(cell: number, purpose: DungeonRoomDecoration | "auto") {
		setRoomDecorations((current) => {
			const updated = { ...current[floor] };
			if (purpose === "auto") delete updated[cell];
			else updated[cell] = purpose;
			return {
				...current,
				[floor]: Object.keys(updated).length ? updated : undefined,
			};
		});
	}

	function setDestination(cell: number | undefined) {
		setDestinations((current) => ({ ...current, [floor]: cell }));
		setSketchFeedback("");
	}
	function viewFloor(lower: boolean) {
		setLowerPreview(lower);
		setSketchFeedback("");
		setChoosingRoom(null);
	}

	function toggleSketchRoom(cell: number) {
		if (!sketch) return;
		const removing = sketch.includes(cell);
		if (choosingRoom) {
			if (!removing || (choosingRoom === "destination" && cell === sketch[0]))
				return;
			if (choosingRoom === "entry")
				editSketch([cell, ...sketch.filter((room) => room !== cell)]);
			else setDestination(cell);
			setChoosingRoom(null);
			return;
		}
		const next = removing
			? sketch.filter((room) => room !== cell)
			: [...sketch, cell];
		if (next.length > DUNGEON_SKETCH_MAX_ROOMS) {
			setSketchFeedback(
				`Use até ${DUNGEON_SKETCH_MAX_ROOMS} salas no rascunho.`,
			);
			return;
		}
		if (next.length && !dungeonSketchLayout(next, closed)) {
			setSketchFeedback(
				removing
					? "Essa sala liga outras partes do mapa."
					: "Marque uma casa ao lado de uma sala existente.",
			);
			return;
		}
		editSketch(next);
	}

	function toggleSketchPassage(key: number) {
		if (!sketch) return;
		const next = closed.includes(key)
			? closed.filter((item) => item !== key)
			: [...closed, key];
		if (!dungeonSketchLayout(sketch, next)) {
			setSketchFeedback("Essa passagem é a única ligação para parte do mapa.");
			return;
		}
		setClosedPassages(next);
	}

	function keepEssentialPassages() {
		if (!sketch || !openPlan) return;
		const essential = new Set(
			openPlan.essential.map(([a, b]) =>
				sketchPassageKey(sketch[a], sketch[b]),
			),
		);
		setClosedPassages(
			possiblePassages
				.map(([a, b]) => sketchPassageKey(sketch[a], sketch[b]))
				.filter((key) => !essential.has(key)),
		);
	}

	function addVariation(change: (entry: Variation) => Variation) {
		setHistory(({ entries, index }) => {
			const next = [
				...entries.slice(0, index + 1),
				change(entries[index]),
			].slice(-MAX_VARIATIONS);
			return { entries: next, index: next.length - 1 };
		});
	}

	function moveVariation(direction: -1 | 1) {
		setHistory((current) => ({
			...current,
			index: Math.max(
				0,
				Math.min(current.index + direction, current.entries.length - 1),
			),
		}));
	}

	function loadPlant() {
		const saved = decodeStudioPlant(plantCode);
		if (!saved) {
			setCodeFeedback({
				text: "Código de planta inválido ou de outra versão.",
				error: true,
			});
			return;
		}
		setTheme(saved.theme);
		setSize(saved.size);
		setLayout(saved.layout);
		setDrawPlan({
			ground: saved.sketch !== undefined,
			lower: saved.lowerSketch !== undefined,
		});
		setSketchRooms({ ground: saved.sketch, lower: saved.lowerSketch });
		setSketchClosures({
			ground: saved.closedPassages,
			lower: saved.lowerClosedPassages,
		});
		setDestinations({
			ground: saved.destinationCell,
			lower: saved.lowerDestinationCell,
		});
		setRoomDecorations({
			ground: saved.roomDecorations,
			lower: saved.lowerRoomDecorations,
		});
		setChoosingRoom(null);
		setSketchFeedback("");
		setWeather(saved.weather);
		setCanalCourse(saved.canalCourse ?? "straight");
		setDensity(
			saved.density ??
				(hasRevisedFurnishing(saved.theme) ? undefined : "normal"),
		);
		setArchitecture(saved.architecture);
		setHistory({
			entries: [
				{
					seed: saved.seed,
					groundDecor: saved.groundDecor,
					lowerDecor: saved.lowerDecor,
				},
			],
			index: 0,
		});
		setIncludeInteriors(saved.includeInteriors);
		setTwoLevels(saved.twoLevels);
		setWithEncounter(saved.withEncounter);
		setSceneLights(saved.sceneLights);
		setSceneAmbiences(saved.sceneAmbiences);
		setLowerPreview(false);
		setPlantCode("");
		setCodeFeedback({ text: "Planta restaurada." });
	}

	async function copyPlant() {
		const code = encodeStudioPlant({
			theme,
			size,
			layout,
			sketch: groundSketch,
			lowerSketch,
			closedPassages: groundClosed,
			lowerClosedPassages: lowerClosed,
			destinationCell: groundDestination,
			lowerDestinationCell: lowerDestination,
			roomDecorations: groundRooms,
			lowerRoomDecorations: lowerRooms,
			weather,
			...(theme === "canal" && canalCourse !== "straight" && { canalCourse }),
			density,
			architecture,
			seed,
			includeInteriors,
			twoLevels,
			withEncounter,
			groundDecor,
			lowerDecor,
			sceneLights,
			sceneAmbiences,
		});
		try {
			await navigator.clipboard.writeText(code);
			setCodeFeedback({ text: "Código copiado." });
		} catch {
			setPlantCode(code);
			setCodeFeedback({ text: "Selecione o código no campo para copiar." });
		}
	}

	function openGeneratedMap() {
		if (!planReady) return;
		if (canalInteriors) {
			const district = createCanalDistrict(
				size,
				seed,
				crypto.randomUUID(),
				weather,
				canalCourse,
				density,
			);
			onOpen(
				finishGeneratedMap(
					district.map,
					sceneLights.ground,
					sceneAmbiences.ground,
				),
				district.interiors.map((interior) => finishGeneratedMap(interior)),
			);
			return;
		}
		if (!connected) {
			onOpen(
				finishGeneratedMap(
					{ ...map, id: crypto.randomUUID() },
					sceneLights.ground,
					sceneAmbiences.ground,
				),
			);
			return;
		}
		const [upper, lower] = createCryptLevels(
			size,
			seed,
			[crypto.randomUUID(), crypto.randomUUID()],
			layout,
			withEncounter,
			[groundDecor, lowerDecor],
			groundSketch,
			lowerSketch,
			[groundClosed, lowerClosed],
			[groundDestination, lowerDestination],
			[groundRooms, lowerRooms],
			{ density },
		);
		onOpen(
			finishGeneratedMap(upper, sceneLights.ground, sceneAmbiences.ground),
			[finishGeneratedMap(lower, sceneLights.lower, sceneAmbiences.lower)],
		);
	}

	return (
		<div className="grid min-w-0 gap-3">
			<div className={cn("grid gap-3", autoSize && "grid-cols-2")}>
				<div className="grid min-w-0 gap-1.5">
					<span
						id={themeId}
						className="text-xs font-medium text-muted-foreground"
					>
						Tema
					</span>
					<SelectRoot<DungeonTheme>
						value={theme}
						items={themes}
						onValueChange={(next) => {
							if (!next || next === theme) return;
							setTheme(next);
							setDensity((current) => current ?? "normal");
							if (next !== "crypt" && next !== "keep") setDrawPlan({});
							setSketchFeedback("");
							setLowerPreview(false);
							setSceneLights({});
							setHistory({
								entries: [{ seed, groundDecor: 0, lowerDecor: 0 }],
								index: 0,
							});
						}}
					>
						<SelectTrigger
							aria-labelledby={themeId}
							className="min-h-[44px] w-full"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{themes.map(({ value, label }) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</SelectRoot>
				</div>
				{autoSize && (
					<div className="grid min-w-0 gap-1.5">
						<span
							id={sizeId}
							className="text-xs font-medium text-muted-foreground"
						>
							{connected
								? groundSketch
									? "Salas do ossuário"
									: lowerSketch
										? "Salas da cripta"
										: "Salas por andar"
								: "Tamanho"}
						</span>
						<SelectRoot<DungeonRoomCount>
							value={size}
							items={sizes}
							onValueChange={(next) => {
								if (next) setSize(next);
							}}
						>
							<SelectTrigger
								aria-labelledby={sizeId}
								className="min-h-[44px] w-full"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{sizes.map(({ value, label }) => (
									<SelectItem key={value} value={value}>
										{label}
									</SelectItem>
								))}
							</SelectContent>
						</SelectRoot>
					</div>
				)}
			</div>

			{theme === "crypt" && (
				<label
					id={`${levelsId}-label`}
					htmlFor={levelsId}
					className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm"
				>
					<Checkbox
						id={levelsId}
						aria-labelledby={`${levelsId}-label`}
						checked={twoLevels}
						onCheckedChange={(checked) => {
							setTwoLevels(checked);
							viewFloor(false);
						}}
					/>
					Gerar ossuário no andar inferior
				</label>
			)}
			{connected && (
				<fieldset className="flex flex-wrap gap-2">
					<legend className="sr-only">Andar em edição</legend>
					<Button
						type="button"
						size="touch"
						variant={lowerPreview ? "ghost" : "secondary"}
						aria-pressed={!lowerPreview}
						onClick={() => viewFloor(false)}
					>
						Cripta
					</Button>
					<Button
						type="button"
						size="touch"
						variant={lowerPreview ? "secondary" : "ghost"}
						aria-pressed={lowerPreview}
						onClick={() => viewFloor(true)}
					>
						Ossuário
					</Button>
				</fieldset>
			)}

			{configurableLayout && (
				<fieldset
					aria-describedby={layoutDescriptionId}
					className="grid gap-1.5"
				>
					<legend className="text-xs font-medium text-muted-foreground">
						Percurso
					</legend>
					<div className="flex flex-wrap gap-2">
						{layouts.map(({ value, label }) => (
							<Button
								key={value}
								type="button"
								size="touch"
								variant={!sketch && value === layout ? "secondary" : "outline"}
								aria-pressed={!sketch && value === layout}
								onClick={() => {
									setLayout(value);
									setDrawPlan((current) => ({ ...current, [floor]: false }));
									setChoosingRoom(null);
									setSketchFeedback("");
								}}
							>
								{label}
							</Button>
						))}
						<Button
							type="button"
							size="touch"
							variant={sketch ? "secondary" : "outline"}
							aria-pressed={Boolean(sketch)}
							onClick={() => {
								setDrawPlan((current) => ({ ...current, [floor]: true }));
							}}
						>
							Desenhar planta
						</Button>
					</div>
					<p id={layoutDescriptionId} className="text-xs text-muted-foreground">
						{sketch
							? "Marque a entrada e depois salas lado a lado. A planta se atualiza a partir de duas salas."
							: layouts.find(({ value }) => value === layout)?.description}
					</p>
				</fieldset>
			)}
			{sketch && (
				<fieldset className="grid min-w-0 gap-2 rounded-xl border border-border/70 bg-card p-3">
					<legend className="px-1 text-sm font-medium">
						{connected
							? floor === "lower"
								? "Rascunho do ossuário"
								: "Rascunho da cripta"
							: "Rascunho"}
					</legend>
					<div className="grid w-full max-w-56 grid-cols-4 gap-1">
						{sketchCells.map((cell) => {
							const { col, row } = dungeonSketchCell(cell);
							const roomIndex = sketch.indexOf(cell);
							const marked = roomIndex !== -1;
							const entry = cell === sketch[0];
							const final = cell === destination;
							const canAdd =
								!marked &&
								sketch.length < DUNGEON_SKETCH_MAX_ROOMS &&
								Boolean(dungeonSketchLayout([...sketch, cell]));
							const joinsRight =
								marked &&
								col < DUNGEON_SKETCH_SIDE - 1 &&
								sketch.includes(cell + 1) &&
								!closed.includes(sketchPassageKey(cell, cell + 1));
							const joinsBelow =
								marked &&
								row < DUNGEON_SKETCH_SIDE - 1 &&
								sketch.includes(cell + DUNGEON_SKETCH_SIDE) &&
								!closed.includes(
									sketchPassageKey(cell, cell + DUNGEON_SKETCH_SIDE),
								);
							return (
								<Button
									key={cell}
									type="button"
									size="touch"
									variant={marked ? "secondary" : "outline"}
									className={cn(
										"relative min-w-0 px-0 text-xs",
										(entry || final) && "border-primary text-primary",
										canAdd &&
											sketch.length > 0 &&
											!choosingRoom &&
											"border-dashed border-primary/60",
										!marked && !canAdd && "opacity-55",
										joinsRight &&
											"after:pointer-events-none after:absolute after:top-1/2 after:-right-1.5 after:z-10 after:h-0.5 after:w-1.5 after:bg-primary/50",
										joinsBelow &&
											"before:pointer-events-none before:absolute before:left-1/2 before:-bottom-1.5 before:z-10 before:h-1.5 before:w-0.5 before:bg-primary/50",
									)}
									aria-label={`Linha ${row + 1}, coluna ${col + 1}${entry ? ", entrada" : final ? ", sala final" : ""}`}
									aria-pressed={marked}
									disabled={Boolean(
										choosingRoom &&
											(!marked || (choosingRoom === "destination" && entry)),
									)}
									onClick={() => toggleSketchRoom(cell)}
								>
									{entry
										? "Entrada"
										: final
											? "Final"
											: marked
												? `Sala ${roomIndex + 1}`
												: null}
								</Button>
							);
						})}
					</div>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<output className="text-sm text-muted-foreground tabular-nums">
							{sketchFeedback ||
								(choosingRoom === "entry"
									? "Escolha uma das salas marcadas."
									: choosingRoom === "destination"
										? connected && floor === "ground"
											? "Escolha a sala com a escada para o ossuário."
											: "Escolha a sala do encontro final."
										: `${sketch.length} de ${DUNGEON_SKETCH_MAX_ROOMS} salas`)}
						</output>
						<Button
							type="button"
							size="touch"
							variant={choosingRoom === "entry" ? "secondary" : "ghost"}
							aria-pressed={choosingRoom === "entry"}
							disabled={sketch.length < 2}
							onClick={() => {
								setChoosingRoom((current) =>
									current === "entry" ? null : "entry",
								);
								setSketchFeedback("");
							}}
						>
							Mudar entrada
						</Button>
						<Button
							type="button"
							size="touch"
							variant={choosingRoom === "destination" ? "secondary" : "ghost"}
							aria-pressed={choosingRoom === "destination"}
							disabled={sketch.length < 2}
							onClick={() => {
								setChoosingRoom((current) =>
									current === "destination" ? null : "destination",
								);
								setSketchFeedback("");
							}}
						>
							Escolher sala final
						</Button>
						{destination !== undefined && (
							<Button
								type="button"
								size="touch"
								variant="ghost"
								onClick={() => {
									setDestination(undefined);
									setChoosingRoom(null);
								}}
							>
								Sala final automática
							</Button>
						)}
						<Button
							type="button"
							size="touch"
							variant="ghost"
							disabled={sketch.length === 0}
							onClick={() => {
								editSketch([]);
								setChoosingRoom(null);
							}}
						>
							Limpar rascunho
						</Button>
					</div>
					{possiblePassages.length > 0 && (
						<details className="border-t border-border/70 pt-2">
							<summary className="min-h-[44px] cursor-pointer content-center text-sm font-medium">
								Passagens entre salas
							</summary>
							<div className="grid gap-2">
								<p className="text-xs text-muted-foreground">
									Feche passagens para criar desvios e liberar paredes para
									mobília.
								</p>
								<div className="flex flex-wrap gap-2">
									<Button
										type="button"
										size="touch"
										variant="outline"
										disabled={
											openPlan?.connections.length ===
											openPlan?.essential.length
										}
										onClick={keepEssentialPassages}
									>
										Manter só as essenciais
									</Button>
									{closed.length > 0 && (
										<Button
											type="button"
											size="touch"
											variant="ghost"
											onClick={() => setClosedPassages([])}
										>
											Abrir todas
										</Button>
									)}
								</div>
								{possiblePassages.map(([a, b]) => {
									const key = sketchPassageKey(sketch[a], sketch[b]);
									const open = !closed.includes(key);
									const first = a === 0 ? "Entrada" : `Sala ${a + 1}`;
									return (
										<Button
											key={key}
											type="button"
											size="touch"
											variant="outline"
											className="min-w-0 justify-between gap-2"
											aria-pressed={open}
											aria-label={`${first} · Sala ${b + 1}`}
											onClick={() => toggleSketchPassage(key)}
										>
											<span>
												{first} · Sala {b + 1}
											</span>
											<span className="text-muted-foreground">
												{open ? "Aberta" : "Fechada"}
											</span>
										</Button>
									);
								})}
							</div>
						</details>
					)}
					{roomsToDecorate.length > 0 && (
						<details className="border-t border-border/70 pt-2">
							<summary className="min-h-[44px] cursor-pointer content-center text-sm font-medium">
								Decoração das salas
							</summary>
							<div className="grid gap-2 sm:grid-cols-2">
								{roomsToDecorate.map((cell) => {
									const label = `Sala ${(sketch?.indexOf(cell) ?? 0) + 1}`;
									return (
										<div key={cell} className="grid min-w-0 gap-1">
											<span className="text-sm text-muted-foreground">
												{label}
											</span>
											<SelectRoot<DungeonRoomDecoration | "auto">
												value={decorations?.[cell] ?? "auto"}
												items={decorationOptions}
												onValueChange={(purpose) =>
													purpose && decorateRoom(cell, purpose)
												}
											>
												<SelectTrigger
													aria-label={`Decoração da ${label.toLowerCase()}`}
													className="min-h-[44px] w-full"
												>
													<SelectValue />
												</SelectTrigger>
												<SelectContent>
													{decorationOptions.map(({ value, label }) => (
														<SelectItem key={value} value={value}>
															{label}
														</SelectItem>
													))}
												</SelectContent>
											</SelectRoot>
										</div>
									);
								})}
							</div>
						</details>
					)}
				</fieldset>
			)}
			{theme === "canal" && (
				<div className="grid min-w-0 gap-1.5">
					<span
						id={courseId}
						className="text-xs font-medium text-muted-foreground"
					>
						Traçado do canal
					</span>
					<SelectRoot<CanalCourse>
						value={canalCourse}
						items={courseOptions}
						onValueChange={(next) => {
							if (next) setCanalCourse(next);
						}}
					>
						<SelectTrigger
							aria-labelledby={courseId}
							className="min-h-[44px] w-full"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{courseOptions.map(({ value, label }) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</SelectRoot>
				</div>
			)}
			{theme === "canal" && (
				<div className="grid min-w-0 gap-1.5">
					<span
						id={weatherId}
						className="text-xs font-medium text-muted-foreground"
					>
						Tempo no cais
					</span>
					<SelectRoot<CanalWeather>
						value={weather}
						items={weatherOptions}
						onValueChange={(next) => {
							if (next) setWeather(next);
						}}
					>
						<SelectTrigger
							aria-labelledby={weatherId}
							className="min-h-[44px] w-full"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{weatherOptions.map(({ value, label }) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</SelectRoot>
				</div>
			)}
			{theme === "canal" && (
				<label
					id={`${interiorsId}-label`}
					htmlFor={interiorsId}
					className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm"
				>
					<Checkbox
						id={interiorsId}
						aria-labelledby={`${interiorsId}-label`}
						checked={includeInteriors}
						onCheckedChange={setIncludeInteriors}
					/>
					Incluir interiores conectados
				</label>
			)}

			<fieldset aria-describedby={densityHintId} className="grid gap-1.5">
				<legend className="mb-1.5 text-xs font-medium text-muted-foreground">
					Mobília
				</legend>
				<div className="grid grid-cols-3 gap-2">
					{densities.map((value) => (
						<Button
							key={value}
							type="button"
							size="touch"
							variant={value === density ? "secondary" : "outline"}
							aria-pressed={value === density}
							onClick={() => setDensity(value)}
						>
							{STUDIO_DENSITIES[value]}
						</Button>
					))}
				</div>
				<p id={densityHintId} className="text-xs text-muted-foreground">
					{density
						? densityHints[density]
						: "Este código usa a mobília original. Escolha uma opção para trocar."}
				</p>
			</fieldset>
			{hasElaborateArchitecture(theme) && (
				<fieldset
					aria-describedby={architectureHintId}
					className="grid gap-1.5"
				>
					<legend className="mb-1.5 text-xs font-medium text-muted-foreground">
						Arquitetura
					</legend>
					<div className="grid grid-cols-2 gap-2">
						{([undefined, "elaborate"] as const).map((value) => (
							<Button
								key={value ?? "simple"}
								type="button"
								size="touch"
								variant={value === architecture ? "secondary" : "outline"}
								aria-pressed={value === architecture}
								onClick={() => {
									setArchitecture(value);
									if (value) setDensity((current) => current ?? "normal");
								}}
							>
								{value ? "Elaborada" : "Simples"}
							</Button>
						))}
					</div>
					<p id={architectureHintId} className="text-xs text-muted-foreground">
						{architecture
							? architectureHints[theme]
							: "Salas de formato regular, com a planta de sempre."}
					</p>
				</fieldset>
			)}

			{configurableLayout && (
				<label
					id={`${encounterId}-label`}
					htmlFor={encounterId}
					className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm"
				>
					<Checkbox
						id={encounterId}
						aria-labelledby={`${encounterId}-label`}
						checked={withEncounter}
						onCheckedChange={setWithEncounter}
					/>
					<span>
						{connected
							? "Preparar pistas nos dois andares e encontro no ossuário"
							: "Preparar pista e encontro"}
					</span>
				</label>
			)}

			{sketchReady && (
				<figure className="grid min-w-0 place-items-center gap-2 rounded-xl border border-border/70 bg-background p-2">
					<div className="flex w-full min-w-0 flex-wrap items-end justify-between gap-x-3">
						<StudioAmbientLightSelect
							value={ambientLight}
							onChange={(level) =>
								setSceneLights((current) => ({ ...current, [floor]: level }))
							}
						/>
						<fieldset className="flex flex-wrap gap-1 pb-2">
							<legend className="sr-only">Visualização do mapa gerado</legend>
							<Button
								type="button"
								size="touch"
								variant={preview3D ? "ghost" : "secondary"}
								aria-pressed={!preview3D}
								onClick={() => setPreview3D(false)}
							>
								Planta
							</Button>
							<Button
								type="button"
								size="touch"
								variant={preview3D ? "secondary" : "ghost"}
								aria-pressed={preview3D}
								onClick={() => setPreview3D(true)}
							>
								Prévia 3D
							</Button>
						</fieldset>
					</div>
					{preview3D ? (
						<Suspense
							fallback={
								<output className="grid min-h-60 place-items-center text-sm text-muted-foreground">
									Carregando a vista 3D…
								</output>
							}
						>
							<StudioGeneratedMapPreview
								map={map}
								ambientLight={ambientLight}
								cameraScope={cameraScope}
								onReturnToPlan={() => setPreview3D(false)}
							/>
						</Suspense>
					) : (
						<MapThumbnail map={map} detailed />
					)}
					<div className="w-full">
						<StudioAmbienceSelect
							key={`${theme}:${floor}`}
							value={ambience}
							withPreview
							onChange={(preset) =>
								setSceneAmbiences((current) => ({
									...current,
									[floor]: preset ?? null,
								}))
							}
						/>
					</div>
					<figcaption className="text-xs text-muted-foreground">
						{map.name} · {map.width} × {map.height} casas
					</figcaption>
				</figure>
			)}

			<details className="rounded-xl border border-border/70 bg-card px-3">
				<summary className="min-h-[44px] cursor-pointer py-3 font-medium focus-visible:ring-2">
					Código da planta
				</summary>
				<form
					className="grid gap-2 pb-3"
					onSubmit={(event) => {
						event.preventDefault();
						loadPlant();
					}}
				>
					<label
						htmlFor={plantCodeId}
						className="text-sm text-muted-foreground"
					>
						Cole um código para recriar a planta
					</label>
					<Input
						id={plantCodeId}
						className="min-h-[44px] text-base"
						value={plantCode}
						maxLength={STUDIO_PLANT_CODE_LIMIT}
						autoComplete="off"
						spellCheck={false}
						onChange={(event) => {
							setPlantCode(event.currentTarget.value);
							setCodeFeedback(undefined);
						}}
					/>
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							variant="outline"
							size="touch"
							disabled={!planReady}
							onClick={() => void copyPlant()}
						>
							Copiar código
						</Button>
						<Button
							type="submit"
							variant="secondary"
							size="touch"
							disabled={!plantCode.trim()}
						>
							Carregar planta
						</Button>
					</div>
					{codeFeedback && (
						<output
							className={
								codeFeedback.error
									? "text-sm text-destructive"
									: "text-sm text-muted-foreground"
							}
						>
							{codeFeedback.text}
						</output>
					)}
				</form>
			</details>
			{history.entries.length > 1 && (
				<fieldset className="flex min-w-0 flex-wrap items-center gap-2">
					<legend className="mb-1 text-xs font-medium text-muted-foreground">
						Variações desta prévia
					</legend>
					<Button
						type="button"
						variant="ghost"
						size="touch"
						aria-label="Variação anterior"
						disabled={history.index === 0}
						onClick={() => moveVariation(-1)}
					>
						Anterior
					</Button>
					<output className="px-1 text-muted-foreground text-sm tabular-nums">
						{history.index + 1} de {history.entries.length}
					</output>
					<Button
						type="button"
						variant="ghost"
						size="touch"
						aria-label="Próxima variação"
						disabled={history.index === history.entries.length - 1}
						onClick={() => moveVariation(1)}
					>
						Próxima
					</Button>
				</fieldset>
			)}
			{!planReady && sketchReady && (
				<p className="text-sm text-muted-foreground">
					Marque pelo menos duas salas no rascunho{" "}
					{groundReady ? "do ossuário" : "da cripta"} para abrir os andares.
				</p>
			)}
			<div className="flex flex-wrap justify-end gap-2">
				{configurableLayout && (
					<Button
						type="button"
						variant="outline"
						size="touch"
						disabled={!sketchReady}
						onClick={() => {
							const decor = floor === "lower" ? "lowerDecor" : "groundDecor";
							addVariation((entry) => ({
								...entry,
								[decor]: (entry[decor] + 1) >>> 0,
							}));
						}}
					>
						Variar mobília
					</Button>
				)}
				<Button
					type="button"
					variant="outline"
					size="touch"
					disabled={!sketchReady}
					onClick={() =>
						addVariation((entry) => ({
							...entry,
							seed: (entry.seed + 0x9e3779b9) >>> 0,
						}))
					}
				>
					{configurableLayout && !sketch ? "Outra planta" : "Outra variação"}
				</Button>
				<Button
					type="button"
					size="touch"
					disabled={!planReady}
					onClick={openGeneratedMap}
				>
					{connected
						? "Abrir os dois andares"
						: canalInteriors
							? "Abrir bairro e interiores"
							: "Abrir no editor"}
				</Button>
			</div>
		</div>
	);
}
