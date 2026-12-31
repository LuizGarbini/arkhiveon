import {
	ArrowLeft,
	ArrowUpRight,
	Check,
	ChevronDown,
	DoorOpen,
	Eye,
	EyeOff,
	Grid3x3,
	Hexagon,
	Minus,
	Moon,
	Plus,
	Square,
	Sun,
	SunDim,
	Wand2,
} from "lucide-react";
import { type ClipboardEvent, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
	useMapUpload,
	VTTMapDropzone,
	type VTTMapImage,
} from "@/components/vtt/vtt-map-dropzone";
import {
	VTTMapMakerGround,
	VTTMapMakerPanel,
} from "@/components/vtt/vtt-map-maker-panel";
import { imageStorage } from "@/lib/image-storage";
import { cn } from "@/lib/utils";
import {
	generateMap,
	groundGrid,
	MAP_MAKER_KINDS,
	MAP_MAKER_SIZES,
	type MapGround,
	type MapMakerKind,
	type MapMakerSizeId,
	randomMapSeed,
} from "@/lib/vtt/map-maker-generate";
import { MAP_MAKER_CELL } from "@/lib/vtt/map-maker-grid";
import { mapBlob, mapPreviewUrl } from "@/lib/vtt/map-maker-paint";
import { toSceneWalls } from "@/lib/vtt/map-maker-walls";
import {
	MAP_MAX_DIMENSION,
	MAP_QUALITY,
	MAP_STORAGE_FOLDER,
} from "@/lib/vtt/map-upload";
import { newSceneId } from "@/lib/vtt/scene-create";
import type { VTTGridScaleUnit, VTTGridType, VTTScene } from "@/lib/vtt/types";
import type { VTTWall } from "@/lib/vtt/walls";
import {
	freshWalls,
	READY_MAPS,
	type ReadyMap,
	readBetaMapsPreference,
	saveBetaMapsPreference,
} from "./vtt-ready-maps";

type Source =
	| { kind: "ready"; map: ReadyMap }
	| { kind: "upload"; image: VTTMapImage }
	| { kind: "generated" }
	| { kind: "blank" };
type Tab = "ready" | "generate" | "upload" | "blank";
type Light = NonNullable<VTTScene["lightLevel"]>;
type Reveal = "open" | "manual" | "exploration";

const BLANK_CELL = 70;
const TABS: readonly (readonly [Tab, string, string])[] = [
	["ready", "Prontos", "Prontos"],
	["generate", "Gerar", "Gerar"],
	["upload", "Enviar imagem", "Enviar"],
	["blank", "Em branco", "Em branco"],
];
const MIN_COLUMNS = 4;
const MAX_COLUMNS = 120;

const LIGHTS: {
	value: Light;
	label: string;
	hint: string;
	icon: typeof Sun;
}[] = [
	{
		value: "bright",
		label: "Dia claro",
		hint: "Todos enxergam o mapa inteiro.",
		icon: Sun,
	},
	{
		value: "dim",
		label: "Penumbra",
		hint: "Meia-luz: vale a visão no escuro.",
		icon: SunDim,
	},
	{
		value: "dark",
		label: "Escuridão",
		hint: "Só as luzes da cena e a visão de cada um.",
		icon: Moon,
	},
];

const REVEALS: {
	value: Reveal;
	label: string;
	hint: string;
	icon: typeof Eye;
}[] = [
	{
		value: "open",
		label: "O mapa inteiro",
		hint: "Ninguém fica no escuro ao entrar.",
		icon: Eye,
	},
	{
		value: "manual",
		label: "O que eu revelar",
		hint: "Começa coberto. Você descobre as áreas na sessão.",
		icon: EyeOff,
	},
	{
		value: "exploration",
		label: "O que a visão alcança",
		hint: "Começa coberto. As peças revelam ao andar.",
		icon: Wand2,
	},
];

const GRIDS: { value: VTTGridType; label: string; icon: typeof Square }[] = [
	{ value: "square", label: "Quadrados", icon: Grid3x3 },
	{ value: "hex_pointy", label: "Hexágonos", icon: Hexagon },
	{ value: "none", label: "Sem grade", icon: Square },
];

const chip =
	"inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-medium ring-1 ring-inset transition-[background-color,color,box-shadow] duration-150 active:scale-[0.98]";
const chipOn = "bg-primary/15 text-primary ring-primary/50";
const chipOff =
	"text-muted-foreground ring-border [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-foreground";

function clampColumns(value: number) {
	if (!Number.isFinite(value)) return MIN_COLUMNS;
	return Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, Math.round(value)));
}

function formatMeters(value: number) {
	return value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

/** A grade desenhada por cima da prévia, na mesma conta que a mesa usa. */
function GridPreview({
	width,
	height,
	cell,
	type,
	offsetX,
	offsetY,
}: {
	width: number;
	height: number;
	cell: number;
	type: VTTGridType;
	offsetX: number;
	offsetY: number;
}) {
	const id = useId().replace(/:/g, "");
	if (type === "none" || cell <= 0) return null;
	const stroke = Math.max(1, width / 700);
	if (type === "square")
		return (
			<svg
				aria-hidden="true"
				viewBox={`0 0 ${width} ${height}`}
				preserveAspectRatio="none"
				className="pointer-events-none absolute inset-0 size-full"
			>
				<defs>
					<pattern
						id={id}
						width={cell}
						height={cell}
						patternUnits="userSpaceOnUse"
						x={offsetX}
						y={offsetY}
					>
						<path
							d={`M ${cell} 0 L 0 0 0 ${cell}`}
							fill="none"
							stroke="white"
							strokeOpacity={0.55}
							strokeWidth={stroke}
						/>
					</pattern>
				</defs>
				<rect width={width} height={height} fill={`url(#${id})`} />
			</svg>
		);
	const r = cell / Math.sqrt(3);
	const w = cell;
	const h = r * 3;
	const hex = (cx: number, cy: number) =>
		Array.from({ length: 6 }, (_, i) => {
			const a = (Math.PI / 3) * i - Math.PI / 2;
			return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
		}).join(" ");
	return (
		<svg
			aria-hidden="true"
			viewBox={`0 0 ${width} ${height}`}
			preserveAspectRatio="none"
			className="pointer-events-none absolute inset-0 size-full"
		>
			<defs>
				<pattern
					id={id}
					width={w}
					height={h}
					patternUnits="userSpaceOnUse"
					x={offsetX}
					y={offsetY}
				>
					<polygon
						points={hex(w / 2, r)}
						fill="none"
						stroke="white"
						strokeOpacity={0.5}
						strokeWidth={stroke}
					/>
					<polygon
						points={hex(0, r * 2.5)}
						fill="none"
						stroke="white"
						strokeOpacity={0.5}
						strokeWidth={stroke}
					/>
					<polygon
						points={hex(w, r * 2.5)}
						fill="none"
						stroke="white"
						strokeOpacity={0.5}
						strokeWidth={stroke}
					/>
				</pattern>
			</defs>
			<rect width={width} height={height} fill={`url(#${id})`} />
		</svg>
	);
}

function MapCard({
	map,
	selected,
	onSelect,
	onOpen,
}: {
	map: ReadyMap;
	selected: boolean;
	onSelect: () => void;
	onOpen: () => void;
}) {
	const walls = map.group === "playable";
	return (
		<button
			type="button"
			aria-pressed={selected}
			aria-label={`${map.name}. ${map.description}`}
			onClick={onSelect}
			onDoubleClick={onOpen}
			className={cn(
				"group relative flex flex-col overflow-hidden rounded-2xl bg-background/50 text-left ring-1 ring-inset transition-[box-shadow,transform] duration-200 active:scale-[0.985]",
				selected
					? "ring-2 ring-primary shadow-[0_10px_30px_-12px_var(--primary-glow)]"
					: "ring-border [@media(hover:hover)]:hover:ring-primary/45",
			)}
		>
			<span className="relative block aspect-[3/2] overflow-hidden bg-muted">
				<img
					src={map.cover}
					alt=""
					loading="lazy"
					draggable={false}
					className="size-full object-cover transition-transform duration-500 [@media(hover:hover)]:group-hover:scale-[1.04]"
				/>
				<span
					aria-hidden
					className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent"
				/>
				{map.group === "beta" && (
					<span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-primary backdrop-blur-sm">
						Beta
					</span>
				)}
				{selected && (
					<span className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
						<Check aria-hidden className="size-4" />
					</span>
				)}
				<span className="absolute right-2.5 bottom-2 left-2.5 flex items-center gap-1.5 text-[11px] font-medium text-white/90">
					<Grid3x3 aria-hidden className="size-3.5" />
					{map.columns} × {map.rows} casas
					{walls && (
						<>
							<span aria-hidden>·</span>
							<DoorOpen aria-hidden className="size-3.5" />
							paredes
						</>
					)}
				</span>
			</span>
			<span className="flex flex-col gap-0.5 px-3 pt-2.5 pb-3">
				<span className="font-display text-[15px] leading-tight font-semibold text-foreground">
					{map.name}
				</span>
				<span className="line-clamp-2 text-xs text-muted-foreground">
					{map.description}
				</span>
			</span>
		</button>
	);
}

function Stepper({
	label,
	value,
	onChange,
	id,
}: {
	label: string;
	value: number;
	onChange: (value: number) => void;
	id: string;
}) {
	return (
		<div className="flex items-center gap-1.5">
			<button
				type="button"
				aria-label={`Menos ${label.toLowerCase()}`}
				onClick={() => onChange(clampColumns(value - 1))}
				className={cn(chip, chipOff, "w-11 px-0")}
			>
				<Minus aria-hidden className="size-4" />
			</button>
			<Input
				id={id}
				type="number"
				inputMode="numeric"
				min={MIN_COLUMNS}
				max={MAX_COLUMNS}
				value={value}
				onChange={(event) => onChange(clampColumns(Number(event.target.value)))}
				className="h-11 w-20 rounded-xl text-center text-base font-semibold tabular-nums"
			/>
			<button
				type="button"
				aria-label={`Mais ${label.toLowerCase()}`}
				onClick={() => onChange(clampColumns(value + 1))}
				className={cn(chip, chipOff, "w-11 px-0")}
			>
				<Plus aria-hidden className="size-4" />
			</button>
		</div>
	);
}

export function VTTNewSceneDialog({
	open,
	campaignId,
	isFirstScene,
	onClose,
	onCreate,
}: {
	open: boolean;
	campaignId: string;
	isFirstScene: boolean;
	onClose: () => void;
	onCreate: (scene: Partial<VTTScene>, walls: VTTWall[]) => Promise<void>;
}) {
	const [step, setStep] = useState<"choose" | "adjust">("choose");
	const [tab, setTab] = useState<Tab>("ready");
	const [source, setSource] = useState<Source | null>(null);
	const [showBeta, setShowBeta] = useState(readBetaMapsPreference);
	const [name, setName] = useState("");
	const [gridType, setGridType] = useState<VTTGridType>("square");
	const [columns, setColumns] = useState(30);
	const [blankRows, setBlankRows] = useState(20);
	const [ground, setGround] = useState<MapGround | null>(null);
	const [makerKind, setMakerKind] = useState<MapMakerKind>("dungeon");
	const [makerSize, setMakerSize] = useState<MapMakerSizeId>("medium");
	const [makerSeed, setMakerSeed] = useState(randomMapSeed);
	const [scale, setScale] = useState(1.5);
	const [unit, setUnit] = useState<VTTGridScaleUnit>("m");
	const [light, setLight] = useState<Light>("bright");
	const [reveal, setReveal] = useState<Reveal>("open");
	const [offsetX, setOffsetX] = useState(0);
	const [offsetY, setOffsetY] = useState(0);
	const [busy, setBusy] = useState<null | "map" | "scene">(null);
	const [error, setError] = useState<string | null>(null);
	const draftId = useRef<string | null>(null);
	const nameId = useId();
	const columnsId = useId();
	const rowsId = useId();
	const cellId = useId();
	const scaleId = useId();
	const offsetXId = useId();
	const offsetYId = useId();

	const upload = useMapUpload(campaignId, (image) => {
		choose({ kind: "upload", image });
	});

	const playable = READY_MAPS.filter((map) => map.group === "playable");
	const beta = READY_MAPS.filter((map) => map.group === "beta");

	const isGenerated = source?.kind === "generated";
	const generated = useMemo(() => {
		if (!isGenerated) return null;
		const preset =
			MAP_MAKER_SIZES.find((option) => option.id === makerSize) ??
			MAP_MAKER_SIZES[1];
		return generateMap({
			kind: makerKind,
			columns: preset.columns,
			rows: preset.rows,
			seed: makerSeed,
		});
	}, [isGenerated, makerKind, makerSize, makerSeed]);
	const generatedPreview = useMemo(
		() => (generated ? mapPreviewUrl(generated) : null),
		[generated],
	);
	// O piso pintado sai do tamanho da mesa, sem passar do limite do envio.
	const blankCell = ground
		? Math.min(
				BLANK_CELL,
				Math.floor(MAP_MAX_DIMENSION / Math.max(columns, blankRows)),
			)
		: BLANK_CELL;
	const isBlank = source?.kind === "blank";
	const groundPreview = useMemo(() => {
		if (!isBlank || !ground || step !== "adjust") return null;
		const side = Math.max(columns, blankRows);
		return mapPreviewUrl(
			groundGrid(ground, columns, blankRows),
			Math.max(4, Math.min(20, Math.floor(960 / side))),
		);
	}, [isBlank, ground, step, columns, blankRows]);

	const size = useMemo(() => {
		if (!source) return { width: 0, height: 0 };
		if (source.kind === "generated")
			return {
				width: (generated?.columns ?? 0) * MAP_MAKER_CELL,
				height: (generated?.rows ?? 0) * MAP_MAKER_CELL,
			};
		if (source.kind === "ready")
			return { width: source.map.width, height: source.map.height };
		if (source.kind === "upload")
			return { width: source.image.width, height: source.image.height };
		return {
			width: columns * blankCell,
			height: blankRows * blankCell,
		};
	}, [source, generated, columns, blankRows, blankCell]);
	const cell = source?.kind === "blank" ? blankCell : size.width / columns;
	const rows = cell > 0 ? size.height / cell : 0;
	const preview =
		source?.kind === "ready"
			? source.map.image
			: source?.kind === "upload"
				? source.image.url
				: source?.kind === "generated"
					? generatedPreview
					: groundPreview;
	const comesWith: readonly { kind?: string }[] =
		source?.kind === "ready" ? source.map.walls() : (generated?.segments ?? []);
	const doorCount = comesWith.filter((wall) => wall.kind === "door").length;
	const wallCount = comesWith.length - doorCount;

	function reset() {
		upload.cancel();
		setStep("choose");
		setSource(null);
		setName("");
		setError(null);
		setBusy(null);
		setOffsetX(0);
		setOffsetY(0);
		setGround(null);
		draftId.current = null;
	}

	function close() {
		if (busy === "scene") return;
		reset();
		onClose();
	}

	function choose(next: Source) {
		setSource(next);
		setError(null);
		setOffsetX(0);
		setOffsetY(0);
		if (next.kind === "ready") {
			setColumns(next.map.columns);
			setName(next.map.name);
			setGridType("square");
		} else if (next.kind === "upload") {
			setColumns(clampColumns(next.image.width / BLANK_CELL));
			setName((current) => current || next.image.name);
		} else if (next.kind === "blank") {
			setColumns(24);
			setBlankRows(16);
		}
	}

	/** Escolhe (ou troca) o mapa gerado: a grade segue o tamanho pedido. */
	function chooseGenerated(
		kind: MapMakerKind = makerKind,
		sizeId: MapMakerSizeId = makerSize,
	) {
		setMakerKind(kind);
		setMakerSize(sizeId);
		choose({ kind: "generated" });
		setColumns(
			MAP_MAKER_SIZES.find((option) => option.id === sizeId)?.columns ?? 30,
		);
		setName(
			MAP_MAKER_KINDS.find((option) => option.id === kind)?.sceneName ?? "",
		);
		setGridType("square");
	}

	/** Ctrl/Cmd+V com uma imagem copiada: vai direto para o envio. */
	function pasteImage(event: ClipboardEvent<HTMLElement>) {
		if (step !== "choose" || upload.isUploading) return;
		const file = Array.from(event.clipboardData.files).find((item) =>
			item.type.startsWith("image/"),
		);
		if (!file) return;
		event.preventDefault();
		setTab("upload");
		if (source && source.kind !== "upload") setSource(null);
		const extension = file.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
		void upload.upload(
			new File([file], `mapa-colado.${extension}`, { type: file.type }),
		);
	}

	function uploadPainted(blob: Blob, fileName: string) {
		const extension = blob.type === "image/webp" ? "webp" : "png";
		return imageStorage.upload(
			new File([blob], `${fileName}.${extension}`, {
				type: blob.type || "image/png",
			}),
			{
				folder: MAP_STORAGE_FOLDER,
				campaignId,
				maxDimension: MAP_MAX_DIMENSION,
				quality: MAP_QUALITY,
			},
		);
	}

	function advance(next?: Source) {
		const target = next ?? source;
		if (!target) return;
		if (next) choose(next);
		setStep("adjust");
	}

	async function mapUrl(): Promise<string | null> {
		if (!source) return null;
		if (source.kind === "blank") {
			if (!ground) return null;
			return uploadPainted(
				await mapBlob(groundGrid(ground, columns, blankRows), blankCell),
				`piso-${ground}`,
			);
		}
		if (source.kind === "generated") {
			if (!generated) return null;
			return uploadPainted(
				await mapBlob(generated, MAP_MAKER_CELL),
				`mapa-${generated.kind}-${generated.seed}`,
			);
		}
		if (source.kind === "upload") return source.image.url;
		const response = await fetch(source.map.image);
		if (!response.ok) throw new Error("Não foi possível abrir o mapa pronto.");
		const blob = await response.blob();
		const file = new File([blob], `${source.map.id}.webp`, {
			type: blob.type || "image/webp",
		});
		return imageStorage.upload(file, {
			folder: MAP_STORAGE_FOLDER,
			campaignId,
			maxDimension: MAP_MAX_DIMENSION,
			quality: MAP_QUALITY,
		});
	}

	async function create() {
		if (!source || busy || !name.trim()) return;
		draftId.current ??= newSceneId();
		setError(null);
		try {
			setBusy("map");
			const url = await mapUrl();
			setBusy("scene");
			await onCreate(
				{
					id: draftId.current,
					campaignId,
					name: name.trim(),
					mapImageUrl: url,
					gridType,
					gridSize: Math.round(cell * 1000) / 1000,
					gridOffsetX: offsetX,
					gridOffsetY: offsetY,
					gridScaleDistance: scale,
					gridScaleUnit: unit,
					width: Math.round(size.width),
					height: Math.round(size.height),
					isActive: isFirstScene,
					lightLevel: light,
					fogEnabled: reveal !== "open",
					fogExploration: reveal === "exploration",
					...(source.kind === "ready" && source.map.ambience
						? { ambiencePreset: source.map.ambience }
						: {}),
				},
				source.kind === "ready"
					? freshWalls(source.map)
					: source.kind === "generated" && generated
						? toSceneWalls(generated.segments, MAP_MAKER_CELL)
						: [],
			);
			reset();
			onClose();
		} catch (createError) {
			setBusy(null);
			setError(
				createError instanceof Error
					? createError.message
					: "Não foi possível criar a cena. Tente de novo.",
			);
		}
	}

	const scalePreset =
		unit === "m" && scale === 1.5
			? "m"
			: unit === "ft" && scale === 5
				? "ft"
				: "custom";

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) close();
			}}
		>
			<DialogContent
				closeButtonSize="icon-touch"
				onPaste={pasteImage}
				className="vtt-dialog flex h-[min(90dvh,48rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl max-sm:h-[100dvh] max-sm:max-w-full max-sm:rounded-none"
			>
				<header className="flex shrink-0 flex-col gap-1 border-b border-border px-5 pt-5 pb-4 pr-16 sm:px-7">
					<ol
						aria-label="Etapas"
						className="flex items-center gap-2 text-xs font-medium text-muted-foreground"
					>
						{(["Mapa", "Ajustes"] as const).map((label, index) => {
							const active = (index === 0) === (step === "choose");
							return (
								<li key={label} className="flex items-center gap-2">
									{index > 0 && (
										<span aria-hidden className="h-px w-6 bg-border" />
									)}
									<span
										aria-current={active ? "step" : undefined}
										className={cn(
											"flex size-5 items-center justify-center rounded-full text-[11px] font-bold",
											active
												? "bg-primary text-primary-foreground"
												: "bg-muted text-muted-foreground",
										)}
									>
										{index + 1}
									</span>
									<span className={active ? "text-foreground" : undefined}>
										{label}
									</span>
								</li>
							);
						})}
					</ol>
					<DialogTitle className="font-display text-2xl leading-tight font-semibold text-foreground">
						{step === "choose" ? "Nova cena" : "Ajuste a cena"}
					</DialogTitle>
					<DialogDescription className="text-sm text-muted-foreground">
						{step === "choose"
							? "Comece com um mapa pronto, gere um na hora, envie o seu ou abra uma cena em branco."
							: "O básico já vem certo. Os ajustes finos ficam logo abaixo, se quiser."}
					</DialogDescription>
				</header>

				{step === "choose" ? (
					<div className="flex min-h-0 flex-1 flex-col">
						<div
							role="tablist"
							aria-label="De onde vem o mapa"
							className="flex shrink-0 gap-1.5 overflow-x-auto px-5 pt-4 sm:px-7"
						>
							{TABS.map(([value, label, short]) => (
								<button
									key={value}
									type="button"
									role="tab"
									aria-label={label}
									aria-selected={tab === value}
									onClick={() => {
										setTab(value);
										if (value === "blank") choose({ kind: "blank" });
										else if (value === "generate") chooseGenerated();
										else if (source && source.kind !== value) setSource(null);
									}}
									className={cn(
										chip,
										"shrink-0",
										tab === value ? chipOn : chipOff,
									)}
								>
									<span className="max-sm:hidden">{label}</span>
									<span className="sm:hidden">{short}</span>
								</button>
							))}
						</div>

						<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6 sm:px-7">
							{tab === "ready" && (
								<div className="flex flex-col gap-7">
									<section aria-labelledby={`${nameId}-play`}>
										<div className="mb-3 flex items-baseline justify-between gap-3">
											<h3
												id={`${nameId}-play`}
												className="font-display text-base font-semibold text-foreground"
											>
												Prontos para jogar
											</h3>
											<p className="text-xs text-muted-foreground">
												Já vêm com paredes e portas
											</p>
										</div>
										<div className="grid grid-cols-2 gap-3 md:grid-cols-3">
											{playable.map((map) => (
												<MapCard
													key={map.id}
													map={map}
													selected={
														source?.kind === "ready" && source.map.id === map.id
													}
													onSelect={() => choose({ kind: "ready", map })}
													onOpen={() => advance({ kind: "ready", map })}
												/>
											))}
										</div>
									</section>
									<section aria-labelledby={`${nameId}-beta`}>
										<div className="mb-3 flex flex-wrap items-center justify-between gap-3">
											<div>
												<h3
													id={`${nameId}-beta`}
													className="flex items-center gap-2 font-display text-base font-semibold text-foreground"
												>
													Do editor de mapas
													<span className="rounded-full bg-primary/15 px-2 py-0.5 font-sans text-[10px] font-bold text-primary">
														Beta
													</span>
												</h3>
												<p className="text-xs text-muted-foreground">
													Arte pintada. As paredes você traça depois, se quiser.
												</p>
											</div>
											<button
												type="button"
												role="switch"
												aria-checked={showBeta}
												onClick={() => {
													const next = !showBeta;
													setShowBeta(next);
													saveBetaMapsPreference(next);
													if (
														!next &&
														source?.kind === "ready" &&
														source.map.group === "beta"
													)
														setSource(null);
												}}
												className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm text-foreground [@media(hover:hover)]:hover:bg-accent"
											>
												Mostrar mapas do Beta
												<span
													aria-hidden
													className={cn(
														"relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200",
														showBeta
															? "bg-primary"
															: "bg-muted ring-1 ring-border",
													)}
												>
													<span
														className={cn(
															"absolute top-1 left-1 size-5 rounded-full shadow transition-transform duration-200",
															showBeta
																? "translate-x-5 bg-background"
																: "bg-muted-foreground",
														)}
													/>
												</span>
											</button>
										</div>
										{showBeta ? (
											<div className="grid grid-cols-2 gap-3 md:grid-cols-3">
												{beta.map((map) => (
													<MapCard
														key={map.id}
														map={map}
														selected={
															source?.kind === "ready" &&
															source.map.id === map.id
														}
														onSelect={() => choose({ kind: "ready", map })}
														onOpen={() => advance({ kind: "ready", map })}
													/>
												))}
												<a
													href={`/vtt-v2.html?campanha=${encodeURIComponent(campaignId)}`}
													target="_blank"
													rel="noopener noreferrer"
													className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground transition-colors duration-150 [@media(hover:hover)]:hover:border-primary/50 [@media(hover:hover)]:hover:text-foreground"
												>
													<ArrowUpRight aria-hidden className="size-5" />
													<span className="font-medium text-foreground">
														Criar no editor de mapas
													</span>
													<span className="text-xs">
														Abre em outra aba. O mapa volta para esta mesa.
													</span>
												</a>
											</div>
										) : (
											<p className="rounded-2xl bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
												Os {beta.length} mapas do editor Beta estão escondidos.
												Ligue acima para vê-los aqui.
											</p>
										)}
									</section>
								</div>
							)}
							{tab === "upload" && (
								<div className="mx-auto flex max-w-xl flex-col gap-3 pt-2">
									<VTTMapDropzone
										campaignId={campaignId}
										upload={upload}
										value={source?.kind === "upload" ? source.image : null}
										onRemove={() => setSource(null)}
										label="Enviar mapa da nova cena"
									/>
									<p className="text-center text-xs text-muted-foreground">
										Qualquer imagem serve: Dungeondraft, Inkarnate ou um mapa
										comprado. Você diz quantas casas ele tem no próximo passo.
									</p>
									<p className="text-center text-xs text-muted-foreground">
										Copiou uma imagem? Cole aqui com Ctrl+V (⌘V no Mac).
									</p>
								</div>
							)}
							{tab === "generate" && generated && (
								<VTTMapMakerPanel
									kind={makerKind}
									size={makerSize}
									map={generated}
									previewUrl={generatedPreview}
									onKind={(kind) => chooseGenerated(kind, makerSize)}
									onSize={(sizeId) => chooseGenerated(makerKind, sizeId)}
									onAgain={() => setMakerSeed(randomMapSeed())}
								/>
							)}
							{tab === "blank" && (
								<VTTMapMakerGround
									ground={ground}
									columns={columns}
									rows={blankRows}
									onGround={setGround}
									onSize={(nextColumns, nextRows) => {
										setColumns(nextColumns);
										setBlankRows(nextRows);
									}}
								/>
							)}
						</div>
					</div>
				) : (
					<div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain md:grid md:grid-cols-[minmax(0,1.35fr)_minmax(19rem,1fr)] md:overflow-hidden">
						<div className="flex shrink-0 flex-col gap-4 p-5 sm:p-7 md:min-h-0 md:shrink md:overflow-y-auto">
							<div
								className="relative w-full overflow-hidden rounded-2xl bg-muted ring-1 ring-border"
								style={{
									aspectRatio: `${size.width || 3} / ${size.height || 2}`,
								}}
							>
								{preview ? (
									<img
										src={preview}
										alt={`Prévia de ${name || "mapa"}`}
										className="absolute inset-0 size-full object-fill"
									/>
								) : (
									<span aria-hidden className="absolute inset-0 bg-muted" />
								)}
								<GridPreview
									width={size.width}
									height={size.height}
									cell={cell}
									type={gridType}
									offsetX={offsetX}
									offsetY={offsetY}
								/>
							</div>
							<p className="text-xs text-muted-foreground tabular-nums">
								{gridType === "none"
									? "Sem grade: as peças andam livres."
									: `${columns} × ${Math.round(rows)} casas · cada casa vale ${formatMeters(scale)} ${unit === "m" ? "m" : unit === "ft" ? "pés" : "quadrado"}`}
							</p>

							<div className="flex flex-col gap-1.5">
								<label
									htmlFor={nameId}
									className="text-sm font-medium text-foreground"
								>
									Nome da cena
								</label>
								<Input
									id={nameId}
									value={name}
									onChange={(event) => setName(event.target.value)}
									placeholder="Ex: Taverna do Javali Bêbado"
									maxLength={120}
									className="h-11 rounded-xl text-base"
								/>
							</div>

							<fieldset className="flex flex-col gap-2">
								<legend className="mb-2 text-sm font-medium text-foreground">
									Grade
								</legend>
								<div className="grid grid-cols-3 gap-1.5">
									{GRIDS.map(({ value, label, icon: Icon }) => (
										<button
											key={value}
											type="button"
											aria-pressed={gridType === value}
											onClick={() => setGridType(value)}
											className={cn(
												chip,
												"px-2",
												gridType === value ? chipOn : chipOff,
											)}
										>
											<Icon aria-hidden className="size-4 shrink-0" />
											{label}
										</button>
									))}
								</div>
							</fieldset>

							{gridType !== "none" && (
								<div className="flex flex-col gap-1.5">
									<label
										htmlFor={columnsId}
										className="text-sm font-medium text-foreground"
									>
										Casas de largura
									</label>
									<div className="flex flex-wrap items-center gap-3">
										<Stepper
											id={columnsId}
											label="Casas"
											value={columns}
											onChange={setColumns}
										/>
										{source?.kind === "blank" && (
											<>
												<span className="text-sm text-muted-foreground">
													por
												</span>
												<Input
													id={rowsId}
													aria-label="Casas de altura"
													type="number"
													min={MIN_COLUMNS}
													max={MAX_COLUMNS}
													value={blankRows}
													onChange={(event) =>
														setBlankRows(
															clampColumns(Number(event.target.value)),
														)
													}
													className="h-11 w-20 rounded-xl text-center text-base font-semibold tabular-nums"
												/>
											</>
										)}
									</div>
									<p className="text-xs text-muted-foreground">
										{source?.kind === "upload"
											? "Conte os quadrados de uma ponta à outra do mapa e ajuste até a grade cair em cima."
											: "A grade da prévia acompanha o número."}
									</p>
								</div>
							)}

							{((source?.kind === "ready" && source.map.group === "playable") ||
								source?.kind === "generated") && (
								<p className="flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-sm text-foreground">
									<DoorOpen aria-hidden className="size-4 text-primary" />
									Vem com {wallCount} paredes e {doorCount}{" "}
									{doorCount === 1 ? "porta" : "portas"}. Você muda tudo depois
									nas ferramentas da mesa.
								</p>
							)}
						</div>

						<div className="flex shrink-0 flex-col gap-5 border-border px-5 pb-6 sm:px-7 md:min-h-0 md:shrink md:overflow-y-auto md:border-l md:pt-7">
							{gridType !== "none" && (
								<fieldset className="flex flex-col gap-2">
									<legend className="mb-2 text-sm font-medium text-foreground">
										Cada casa vale
									</legend>
									<div className="grid grid-cols-3 gap-1.5">
										{(
											[
												["m", "1,5 m", 1.5, "m"],
												["ft", "5 pés", 5, "ft"],
											] as const
										).map(([key, label, value, nextUnit]) => (
											<button
												key={key}
												type="button"
												aria-pressed={scalePreset === key}
												onClick={() => {
													setScale(value);
													setUnit(nextUnit);
												}}
												className={cn(
													chip,
													scalePreset === key ? chipOn : chipOff,
												)}
											>
												{label}
											</button>
										))}
										<span
											className={cn(
												chip,
												"cursor-default",
												scalePreset === "custom"
													? chipOn
													: "text-muted-foreground/70 ring-border",
											)}
										>
											Outro
										</span>
									</div>
								</fieldset>
							)}

							<fieldset className="flex flex-col gap-2">
								<legend className="mb-2 text-sm font-medium text-foreground">
									Luz da cena
								</legend>
								<div className="grid grid-cols-3 gap-1.5">
									{LIGHTS.map(({ value, label, icon: Icon }) => (
										<button
											key={value}
											type="button"
											aria-pressed={light === value}
											onClick={() => setLight(value)}
											className={cn(
												chip,
												"flex-col gap-1 px-1 py-2",
												light === value ? chipOn : chipOff,
											)}
										>
											<Icon aria-hidden className="size-4" />
											{label}
										</button>
									))}
								</div>
								<p className="text-xs text-muted-foreground">
									{LIGHTS.find((option) => option.value === light)?.hint}
								</p>
							</fieldset>

							<fieldset className="flex flex-col gap-2">
								<legend className="mb-2 text-sm font-medium text-foreground">
									Os jogadores veem
								</legend>
								<div className="flex flex-col gap-1.5">
									{REVEALS.map(({ value, label, hint, icon: Icon }) => (
										<button
											key={value}
											type="button"
											aria-pressed={reveal === value}
											onClick={() => setReveal(value)}
											className={cn(
												chip,
												"justify-start py-2 text-left",
												reveal === value ? chipOn : chipOff,
											)}
										>
											<Icon aria-hidden className="size-4 shrink-0" />
											<span className="flex flex-col">
												<span>{label}</span>
												<span
													className={cn(
														"text-xs font-normal",
														reveal === value
															? "text-foreground/80"
															: "text-muted-foreground",
													)}
												>
													{hint}
												</span>
											</span>
										</button>
									))}
								</div>
							</fieldset>

							<details className="group rounded-2xl bg-background/40 ring-1 ring-inset ring-border">
								<summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
									Ajustes finos
									<ChevronDown
										aria-hidden
										className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
									/>
								</summary>
								<div className="grid grid-cols-2 gap-3 px-4 pb-4">
									<div className="col-span-2 flex flex-col gap-1">
										<label
											htmlFor={cellId}
											className="text-xs font-medium text-muted-foreground"
										>
											Tamanho exato da casa (px)
										</label>
										<Input
											id={cellId}
											type="number"
											step="0.1"
											min={8}
											disabled={source?.kind === "blank" || gridType === "none"}
											value={Math.round(cell * 10) / 10}
											onChange={(event) => {
												const next = Number(event.target.value);
												if (next > 0 && size.width)
													setColumns(clampColumns(size.width / next));
											}}
											className="h-11 rounded-xl tabular-nums"
										/>
									</div>
									<div className="flex flex-col gap-1">
										<label
											htmlFor={offsetXId}
											className="text-xs font-medium text-muted-foreground"
										>
											Deslocar grade → (px)
										</label>
										<Input
											id={offsetXId}
											type="number"
											value={offsetX}
											onChange={(event) =>
												setOffsetX(Number(event.target.value) || 0)
											}
											className="h-11 rounded-xl tabular-nums"
										/>
									</div>
									<div className="flex flex-col gap-1">
										<label
											htmlFor={offsetYId}
											className="text-xs font-medium text-muted-foreground"
										>
											Deslocar grade ↓ (px)
										</label>
										<Input
											id={offsetYId}
											type="number"
											value={offsetY}
											onChange={(event) =>
												setOffsetY(Number(event.target.value) || 0)
											}
											className="h-11 rounded-xl tabular-nums"
										/>
									</div>
									<div className="flex flex-col gap-1">
										<label
											htmlFor={scaleId}
											className="text-xs font-medium text-muted-foreground"
										>
											Distância por casa
										</label>
										<Input
											id={scaleId}
											type="number"
											step="0.5"
											min="0.5"
											value={scale}
											onChange={(event) =>
												setScale(Number(event.target.value) || 1.5)
											}
											className="h-11 rounded-xl tabular-nums"
										/>
									</div>
									<div className="flex flex-col gap-1">
										<span className="text-xs font-medium text-muted-foreground">
											Unidade
										</span>
										<Select
											aria-label="Unidade de medida"
											value={unit}
											onChange={(event) =>
												setUnit(event.target.value as VTTGridScaleUnit)
											}
											className="h-11 min-h-11 rounded-xl"
										>
											<option value="m">Metros</option>
											<option value="ft">Pés</option>
											<option value="sq">Quadrados</option>
										</Select>
									</div>
									{gridType !== "none" && gridType !== "square" && (
										<div className="col-span-2 flex flex-col gap-1">
											<span className="text-xs font-medium text-muted-foreground">
												Hexágonos
											</span>
											<div className="grid grid-cols-2 gap-1.5">
												{(
													[
														["hex_pointy", "Ponta para cima"],
														["hex_flat", "Lado para cima"],
													] as const
												).map(([value, label]) => (
													<button
														key={value}
														type="button"
														aria-pressed={gridType === value}
														onClick={() => setGridType(value)}
														className={cn(
															chip,
															gridType === value ? chipOn : chipOff,
														)}
													>
														{label}
													</button>
												))}
											</div>
										</div>
									)}
								</div>
							</details>
						</div>
					</div>
				)}

				<footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3.5 sm:px-7">
					<div className="min-w-0 flex-1">
						{error ? (
							<p role="alert" className="text-sm text-destructive">
								{error}
							</p>
						) : step === "choose" && source?.kind === "ready" ? (
							<p className="truncate text-sm text-muted-foreground">
								Escolhido:{" "}
								<span className="font-medium text-foreground">
									{source.map.name}
								</span>
							</p>
						) : busy ? (
							<p className="text-sm text-muted-foreground" aria-live="polite">
								{busy === "map"
									? "Levando o mapa para a campanha…"
									: "Criando a cena…"}
							</p>
						) : null}
					</div>
					<div className="flex items-center gap-2">
						{step === "adjust" ? (
							<Button
								type="button"
								variant="ghost"
								className="h-11 gap-1.5 rounded-xl px-4"
								disabled={Boolean(busy)}
								onClick={() => setStep("choose")}
							>
								<ArrowLeft aria-hidden className="size-4" />
								Voltar
							</Button>
						) : (
							<Button
								type="button"
								variant="ghost"
								className="h-11 rounded-xl px-4"
								onClick={close}
							>
								Cancelar
							</Button>
						)}
						{step === "choose" ? (
							<Button
								type="button"
								className="h-11 rounded-xl px-5 font-semibold"
								disabled={!source || upload.isUploading}
								onClick={() => advance()}
							>
								Continuar
							</Button>
						) : (
							<Button
								type="button"
								className="h-11 rounded-xl px-5 font-semibold"
								disabled={Boolean(busy) || !name.trim()}
								onClick={() => void create()}
							>
								{busy ? "Criando…" : "Criar cena"}
							</Button>
						)}
					</div>
				</footer>
			</DialogContent>
		</Dialog>
	);
}
