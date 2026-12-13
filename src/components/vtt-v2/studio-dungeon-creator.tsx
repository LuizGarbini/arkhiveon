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
import type { VTTAmbience } from "@/lib/vtt/ambience-audio";
import type { LightLevel } from "@/lib/vtt/vision";
import { MapThumbnail } from "./map-canvas";
import { StudioAmbienceSelect } from "./studio-ambience-select";
import { StudioAmbientLightSelect } from "./studio-ambient-light-select";
import {
	CANAL_WEATHER,
	type CanalWeather,
	createCanalDistrict,
	createCanalDraft,
} from "./studio-canal";
import {
	createCryptLevels,
	createDungeonDraft,
	DUNGEON_ROOM_COUNTS,
	DUNGEON_THEMES,
	type DungeonRoomCount,
	type DungeonTheme,
} from "./studio-dungeon";
import type { DungeonLayout } from "./studio-dungeon-layout";
import { type StudioMap, validStudioEntry } from "./studio-model";
import { decodeStudioPlant, encodeStudioPlant } from "./studio-plant-code";

const StudioGeneratedMapPreview = lazy(
	() => import("./studio-generated-map-preview"),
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
	const plantCodeId = useId();
	const [plantCode, setPlantCode] = useState("");
	const [codeFeedback, setCodeFeedback] = useState<{
		text: string;
		error?: boolean;
	}>();
	const [theme, setTheme] = useState<DungeonTheme>("crypt");
	const [size, setSize] = useState<DungeonRoomCount>(6);
	const [layout, setLayout] = useState<DungeonLayout>("exploration");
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
				? createCryptLevels(size, seed, undefined, layout, withEncounter, [
						groundDecor,
						lowerDecor,
					])
				: [
						theme === "canal"
							? createCanalDraft(size, seed, weather)
							: createDungeonDraft(
									theme,
									size,
									seed,
									layout,
									withEncounter,
									groundDecor,
								),
					],
		[
			connected,
			theme,
			size,
			seed,
			layout,
			weather,
			withEncounter,
			groundDecor,
			lowerDecor,
		],
	);
	const floor = connected && lowerPreview ? "lower" : "ground";
	const map = levels[floor === "lower" ? 1 : 0];
	const ambientLight = sceneLights[floor];
	const ambienceOverride = sceneAmbiences[floor];
	const ambience =
		ambienceOverride === undefined
			? map.ambiencePreset
			: (ambienceOverride ?? undefined);
	const cameraScope = [theme, seed, size, layout, connected, floor].join(":");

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
		setWeather(saved.weather);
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
			weather,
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
		if (canalInteriors) {
			const district = createCanalDistrict(
				size,
				seed,
				crypto.randomUUID(),
				weather,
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
		);
		onOpen(
			finishGeneratedMap(upper, sceneLights.ground, sceneAmbiences.ground),
			[finishGeneratedMap(lower, sceneLights.lower, sceneAmbiences.lower)],
		);
	}

	return (
		<div className="grid min-w-0 gap-3">
			<div className="grid grid-cols-2 gap-3">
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
							className="min-h-11 w-full"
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
				<div className="grid min-w-0 gap-1.5">
					<span
						id={sizeId}
						className="text-xs font-medium text-muted-foreground"
					>
						{connected ? "Salas por andar" : "Tamanho"}
					</span>
					<SelectRoot<DungeonRoomCount>
						value={size}
						items={sizes}
						onValueChange={(next) => {
							if (next) setSize(next);
						}}
					>
						<SelectTrigger aria-labelledby={sizeId} className="min-h-11 w-full">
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
			</div>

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
								variant={value === layout ? "secondary" : "outline"}
								aria-pressed={value === layout}
								onClick={() => setLayout(value)}
							>
								{label}
							</Button>
						))}
					</div>
					<p id={layoutDescriptionId} className="text-xs text-muted-foreground">
						{layouts.find(({ value }) => value === layout)?.description}
					</p>
				</fieldset>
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
							className="min-h-11 w-full"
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
					className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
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
			{theme === "crypt" && (
				<label
					id={`${levelsId}-label`}
					htmlFor={levelsId}
					className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
				>
					<Checkbox
						id={levelsId}
						aria-labelledby={`${levelsId}-label`}
						checked={twoLevels}
						onCheckedChange={(checked) => {
							setTwoLevels(checked);
							setLowerPreview(false);
						}}
					/>
					Gerar ossuário no andar inferior
				</label>
			)}
			{configurableLayout && (
				<label
					id={`${encounterId}-label`}
					htmlFor={encounterId}
					className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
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
			{connected && (
				<fieldset className="flex flex-wrap gap-2">
					<legend className="sr-only">Prévia do andar</legend>
					<Button
						type="button"
						size="touch"
						variant={lowerPreview ? "ghost" : "secondary"}
						aria-pressed={!lowerPreview}
						onClick={() => setLowerPreview(false)}
					>
						Cripta
					</Button>
					<Button
						type="button"
						size="touch"
						variant={lowerPreview ? "secondary" : "ghost"}
						aria-pressed={lowerPreview}
						onClick={() => setLowerPreview(true)}
					>
						Ossuário
					</Button>
				</fieldset>
			)}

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
						maxLength={512}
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
			<div className="flex flex-wrap justify-end gap-2">
				{configurableLayout && (
					<Button
						type="button"
						variant="outline"
						size="touch"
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
					onClick={() =>
						addVariation((entry) => ({
							...entry,
							seed: (entry.seed + 0x9e3779b9) >>> 0,
						}))
					}
				>
					{configurableLayout ? "Outra planta" : "Outra variação"}
				</Button>
				<Button type="button" size="touch" onClick={openGeneratedMap}>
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
