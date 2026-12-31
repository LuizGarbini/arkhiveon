import {
	ArrowLeft,
	ArrowUpRight,
	BookOpen,
	Box,
	BrickWall,
	Check,
	DoorOpen,
	Eraser,
	Eye,
	Grid2X2,
	Layers3,
	Link2,
	MapPin,
	Maximize2,
	Minus,
	MousePointer2,
	Pause,
	Pencil,
	Play,
	Plus,
	Redo2,
	Sparkles,
	Sprout,
	Square,
	Tag,
	Undo2,
	Waves,
	X,
} from "lucide-react";
import {
	type ChangeEvent,
	type KeyboardEvent,
	lazy,
	type PointerEvent,
	type Ref,
	Suspense,
	use,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
	isDialogDismissSaveReason,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DiscoveryEditor } from "@/components/vtt/vtt-discovery-editor";
import type { StudioTableSnapshot } from "./studio-table";
import "@/styles.css";
import { GuideSpotlight } from "./guide-spotlight";
import { exportStaticMap, MapCanvas } from "./map-canvas";
import { createCatalogMap, MAP_CATALOG } from "./map-catalog";
import {
	EFFECTS,
	type EffectKind,
	type Layer,
	makeEffect,
	type Point,
	studioLanternRadiusInCells,
} from "./scene-preview";
import { StudioAccessGate } from "./studio-access-gate";
import type { PausedAdventure } from "./studio-adventure-dialog";
import {
	AdventureLoading,
	AdventureTableLoading,
} from "./studio-adventure-loading";
import { StudioAmbienceSelect } from "./studio-ambience-select";
import { StudioAmbientLightSelect } from "./studio-ambient-light-select";
import { ASSETS, type AssetId, objectArt } from "./studio-assets";
import { sendStudioMap, sendStudioTable } from "./studio-campaign-export";
import {
	DoorDialog,
	EffectsDialog,
	FinishDialog,
	type ItemUpdate,
	MapSizeDialog,
	NewMapDialog,
	StudioInspector,
} from "./studio-controls";
import { StudioEncounterPositions } from "./studio-encounter-positions";
import { varyTerrainArea } from "./studio-finish";
import { createFinishDraft } from "./studio-finish-drafts";
import { removeStudioItem } from "./studio-furnishing-slots";
import {
	canPublishStudioDiscovery,
	changeStudioOpponent,
	positionStudioEncounterEnemy,
	studioEncounterPositions,
	studioGeneratedClueObject,
} from "./studio-generated-play";
import {
	GUIDE_SEEN,
	GUIDE_STEPS,
	GuideInvitation,
	GuidePanel,
	type GuideStep,
	hasPracticed,
} from "./studio-guide";
import {
	type Brush,
	type Cell,
	hasStudioRockWalls,
	isStudioRoomFloor,
	type MapDoor,
	makeMap,
	makeProp,
	paintTiles,
	readMaps,
	resizeStudioMap,
	type StudioInitialOpenings,
	type StudioMap,
	saveMaps,
	TERRAIN,
	type Tiles,
	tileAt,
	validStudioEntry,
	withStudioTiles,
} from "./studio-model";
import {
	createStudioInterior,
	resolveStudioPassage,
} from "./studio-passage-destination";
import {
	positionStudioPassage,
	studioPassagesWithProp,
} from "./studio-passages";
import {
	findStudioSpace,
	keepStudioFurnishing,
} from "./studio-room-furnishing";
import { StudioRoomFurnishingDialog } from "./studio-room-furnishing-dialog";
import {
	crossTablePassage,
	prepareTableSession,
	type StudioTableSession,
} from "./studio-table-session";
import "./studio.css";

type Tool =
	| { type: "select" }
	| { type: "finish-area" }
	| { type: "furnish" }
	| { type: "entry" }
	| { type: "encounter"; index: number }
	| { type: "door"; accessId?: string }
	| { type: "paint"; brush: Brush }
	| { type: "effect"; id: EffectKind }
	| { type: "asset"; id: AssetId; angle: number };
type Gesture =
	| {
			type: "paint";
			pointer: number;
			brush: Brush;
			start: Cell;
			last: Cell;
			tiles: Tiles;
	  }
	| {
			type: "move";
			pointer: number;
			id: string;
			start: Point;
			origin: Point;
			point: Point;
	  };

function mergeStudioMaps(
	previous: StudioMap[],
	updates: StudioMap[],
	removed: readonly string[],
) {
	const replaced = new Set([...updates.map(({ id }) => id), ...removed]);
	return [...updates, ...previous.filter(({ id }) => !replaced.has(id))];
}

type MapHistoryEntry = {
	map: StudioMap;
	createdMaps: StudioMap[];
};

type GuideSession = {
	index: number;
	rootId: string;
	drafts: StudioMap[];
	visited: boolean;
	previewed: boolean;
	restore: () => void;
};

const loadAdventures = () => import("./studio-adventure-dialog");
const StudioAdventureDialog = lazy(loadAdventures);
const HarborPreview = lazy(() => import("./harbor-preview"));
const StudioTable = lazy(() => import("./studio-table"));
const StudioGeneratedMapPreview = lazy(
	() => import("./studio-generated-map-preview"),
);

function EditorMapPreview({
	map,
	onSaveInitialOpenings,
}: {
	map: StudioMap;
	onSaveInitialOpenings: (openings: StudioInitialOpenings) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={<Button type="button" size="touch" variant="outline" />}
			>
				Prévia 3D
			</DialogTrigger>
			<DialogContent
				closeButtonSize="icon-touch"
				className="h-[min(58rem,calc(100dvh-1.5rem))] w-[min(72rem,calc(100%-1.5rem))] max-w-none grid-rows-[auto_minmax(0,1fr)] gap-4 overflow-y-auto p-4 sm:max-w-none sm:p-6 [@media(max-height:30rem)]:gap-2 [@media(max-height:30rem)]:p-3"
			>
				<div className="min-w-0 pr-12">
					<DialogTitle className="font-display text-2xl">Prévia 3D</DialogTitle>
					<DialogDescription className="mt-1 break-words">
						{map.name}
					</DialogDescription>
				</div>
				<Suspense
					fallback={
						<output className="grid min-h-60 place-items-center text-sm text-muted-foreground">
							Montando a prévia 3D…
						</output>
					}
				>
					<StudioGeneratedMapPreview
						map={map}
						cameraScope={map.id}
						fillDialog
						onReturnToPlan={() => setOpen(false)}
						onSaveInitialOpenings={(openings) => {
							onSaveInitialOpenings(openings);
							setOpen(false);
						}}
					/>
				</Suspense>
			</DialogContent>
		</Dialog>
	);
}

function StudioTablePreview({
	session,
	retry,
	campaign,
	resume,
	table,
}: {
	resume: StudioTableSnapshot | null;
	table: Ref<{ snapshot: () => StudioTableSnapshot }>;
	session: StudioTableSession;
	retry: () => void;
	campaign?: string;
}) {
	const scene = use(session.initial);
	if (scene) {
		return (
			<StudioTable
				ref={table}
				resume={resume}
				initialScene={scene}
				loadPassage={(from, id) => crossTablePassage(session, from, id)}
				onSendScene={
					campaign
						? (scene) =>
								sendStudioTable(
									campaign,
									scene,
									scene.studioMapId
										? session.maps.get(scene.studioMapId)
										: undefined,
									[...session.maps.values()],
								)
						: undefined
				}
			/>
		);
	}

	return (
		<div className="grid min-h-48 place-content-center gap-3 text-center">
			<p role="alert">Não foi possível preparar o mapa para a mesa.</p>
			<Button type="button" size="touch" variant="outline" onClick={retry}>
				Tentar novamente
			</Button>
		</div>
	);
}

const brushIcons = {
	room: Layers3,
	floor: Square,
	pavers: Grid2X2,
	wood: Square,
	dirt: Sprout,
	wall: BrickWall,
	door: DoorOpen,
	window: Grid2X2,
	grass: Sprout,
	water: Waves,
	erase: Eraser,
};
const brushChoices: Brush[] = [
	"room",
	"floor",
	"pavers",
	"wall",
	"door",
	"window",
	"grass",
	"wood",
	"dirt",
	"water",
	"erase",
];
const brushLabel = (brush: Brush) =>
	brush === "room" ? "Sala" : brush === "erase" ? "Borracha" : TERRAIN[brush];
const emptyPoints: Point[] = [];
const selectTool: Tool = { type: "select" };
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const getPoint = (event: PointerEvent<HTMLButtonElement>) => {
	const bounds = event.currentTarget.getBoundingClientRect();
	return {
		x: clamp((event.clientX - bounds.left) / bounds.width),
		y: clamp((event.clientY - bounds.top) / bounds.height),
	};
};

function hitRegion(points: Point[], p: Point) {
	if (points.length === 1)
		return Math.hypot(p.x - points[0].x, p.y - points[0].y) < 0.035;
	let hit = false;
	for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
		const a = points[i],
			b = points[j];
		if (
			a.y > p.y !== b.y > p.y &&
			p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
		)
			hit = !hit;
	}
	return hit;
}

export function MapStudio() {
	const [map, setMap] = useState<StudioMap>(() =>
		createCatalogMap(
			MAP_CATALOG.find(({ id }) => id === "gotica") ?? MAP_CATALOG[0],
		),
	);
	const [maps, setMaps] = useState<StudioMap[]>([]);
	const [tool, setTool] = useState<Tool>(selectTool);
	const [panel, setPanel] = useState<"layers" | "assets">("layers");
	const [showFinish, setShowFinish] = useState(false);
	const [roomToFurnish, setRoomToFurnish] =
		useState<ReturnType<typeof findStudioSpace>>(null);
	const [editingClueId, setEditingClueId] = useState<string | null>(null);
	const generatedClue = useMemo(() => studioGeneratedClueObject(map), [map]);
	const [showSize, setShowSize] = useState(false);
	const [selected, setSelected] = useState<string | null>(null);
	const clueTarget = map.props.find(
		({ id, layer }) =>
			id === selected &&
			(layer === "objects" ||
				generatedClue?.prop.id === id ||
				Boolean(map.objectDiscoveries?.[id])),
	);
	const editingObject = map.props.find(({ id }) => id === editingClueId);
	const editingGenerated = Boolean(
		editingObject && generatedClue?.prop.id === editingObject.id,
	);
	const editingContent = editingGenerated
		? generatedClue?.fields
		: editingObject && map.objectDiscoveries?.[editingObject.id];

	const [history, setHistory] = useState<MapHistoryEntry[]>([]);
	const [nextHistory, setNextHistory] = useState<MapHistoryEntry[]>([]);
	const [draft, setDraft] = useState<Point[]>(emptyPoints);
	const [draftTiles, setDraftTiles] = useState<Tiles | null>(null);
	const [moving, setMoving] = useState<{ id: string; point: Point } | null>(
		null,
	);
	const [cursor, setCursor] = useState<Point | null>(null);
	const assetPreview = useRef<HTMLImageElement>(null);
	const [showNew, setShowNew] = useState(false);
	const [demo, setDemo] = useState(() =>
		new URLSearchParams(window.location.search).has("demonstracao"),
	);
	// A mesa vazia manda o mestre direto para a lista de aventuras.
	const [showAdventures, setShowAdventures] = useState(
		() =>
			demo ||
			new URLSearchParams(window.location.search).get("abrir") === "aventuras",
	);
	const [adventureVisits, setAdventureVisits] = useState(0);
	const playingAdventure = useRef(Boolean(demo));
	const [pausedAdventures] = useState(() => new Map<string, PausedAdventure>());
	const table = useRef<{ snapshot: () => StudioTableSnapshot }>(null);
	const [pausedTable, setPausedTable] = useState<{
		map: StudioMap;
		session: StudioTableSession;
		snapshot: StudioTableSnapshot;
	} | null>(null);
	const [tablePreparation, setTablePreparation] =
		useState<StudioTableSession | null>(null);
	const [showEffects, setShowEffects] = useState(false);
	const [doorPoint, setDoorPoint] = useState<Point | null>(null);
	const [editDoorId, setEditDoorId] = useState<string | null>(null);
	const [showRoomLabels, setShowRoomLabels] = useState(false);
	const [showEncounterPositions, setShowEncounterPositions] = useState(false);
	const [manageDoors, setManageDoors] = useState(false);
	const [guide, setGuide] = useState<GuideSession | null>(null);
	const [guideSeen, setGuideSeen] = useState(
		() => localStorage.getItem(GUIDE_SEEN) === "true",
	);
	const [ready, setReady] = useState(false);
	const editorRoot = useRef<HTMLElement>(null);
	const [player, setPlayer] = useState(false);
	const editingEncounter =
		showEncounterPositions &&
		!player &&
		!guide &&
		Boolean(map.generatedEncounter);
	const enemyPositions = useMemo(
		() => (editingEncounter ? studioEncounterPositions(map) : []),
		[editingEncounter, map],
	);
	const [animate, setAnimate] = useState(true);
	const [zoom, setZoom] = useState(100);
	const [notice, setNotice] = useState("");
	const [saveState, setSaveState] = useState<
		"idle" | "saving" | "saved" | "error"
	>("idle");
	const picker = useRef<HTMLInputElement>(null);
	const viewport = useRef<HTMLDivElement>(null);
	const board = useRef<HTMLDivElement>(null);
	const gesture = useRef<Gesture | null>(null);
	const edited = useRef(false);
	const saveNumber = useRef(0);

	useEffect(() => {
		let live = true;
		void readMaps()
			.then((saved) => {
				if (!live) return;
				setMaps((existing) => [
					...existing,
					...saved.filter((item) => !existing.some(({ id }) => id === item.id)),
				]);
				const active = saved.find(
					(item) =>
						item.id === localStorage.getItem("arkhiveon-map-studio-active"),
				);
				setReady(true);
				if (active && !edited.current) {
					setMap(active);
					setSaveState("saved");
				}
			})
			.catch(() => {
				if (!live) return;
				setReady(true);
				if (!edited.current) setSaveState("error");
			});
		return () => {
			live = false;
		};
	}, []);

	const activeMaps = guide?.drafts ?? maps;
	const practice =
		guide &&
		(map.id === guide.rootId
			? map
			: guide.drafts.find(({ id }) => id === guide.rootId));
	const campaign = new URLSearchParams(window.location.search).get("campanha");
	const [sendingMap, setSendingMap] = useState(false);
	const backHref = campaign
		? `/campaigns/${encodeURIComponent(campaign)}/vtt`
		: "/dashboard";
	const guidedStep = guide ? GUIDE_STEPS[guide.index].id : null;
	const isRegion = tool.type === "effect" && EFFECTS[tool.id].area;
	const activeAsset =
		tool.type === "asset" ? ASSETS.find(({ id }) => id === tool.id) : undefined;
	const assetAngle = tool.type === "asset" ? tool.angle : 0;
	const guideComplete = Boolean(
		guidedStep &&
			practice &&
			guide &&
			hasPracticed(guidedStep, practice, {
				visited: guide.visited && map.id === guide.rootId,
				previewed: guide.previewed,
			}),
	);
	const guideStep = guideComplete ? null : guidedStep;
	const guideBrush =
		guideStep === "room" ? "room" : guideStep === "terrain" ? "grass" : null;
	const guideDrawing = Boolean(
		guideBrush &&
			tool.type === "paint" &&
			(guideStep === "room"
				? tool.brush === "room"
				: tool.brush !== "room" && tool.brush !== "erase"),
	);
	const guideApplying =
		guideStep === "effects" && isRegion && draft.length >= 3;
	const guideEntrance =
		guideStep === "doors" && !doorPoint
			? map.id === guide?.rootId
				? map.doors?.[0]
				: map.doors?.find(
						({ target }) => "mapId" in target && target.mapId === guide?.rootId,
					)
			: undefined;
	const guideBoard =
		guideDrawing ||
		(guideStep === "objects" && Boolean(activeAsset)) ||
		(guideStep === "effects" &&
			!showEffects &&
			tool.type === "effect" &&
			!guideApplying) ||
		(guideStep === "doors" && tool.type === "door" && !doorPoint) ||
		(guideStep === "player" && player);
	const moveOrigin = moving && map.props.find(({ id }) => id === moving.id);
	const movingProp =
		moveOrigin && moving ? { ...moveOrigin, point: moving.point } : null;
	const editingDoor = map.doors?.find(({ id }) => id === editDoorId);
	const renderedMap = {
		...map,
		tiles: draftTiles ?? map.tiles,
		props: movingProp
			? map.props.map((item) => (item.id === movingProp.id ? movingProp : item))
			: map.props,
		doors:
			moveOrigin && movingProp
				? studioPassagesWithProp(map, moveOrigin, movingProp)
				: map.doors,
	};
	const showEntrances = player || tool.type === "select";
	const boardRatio = map.aspectRatio ?? map.width / map.height;
	const toolTitle = player
		? "Visão de jogador"
		: tool.type === "entry"
			? "Chegada da mesa"
			: tool.type === "furnish"
				? "Mobiliar sala"
				: tool.type === "paint"
					? brushLabel(tool.brush)
					: tool.type === "effect"
						? EFFECTS[tool.id].label
						: tool.type === "door"
							? tool.accessId
								? "Reposicionar acesso"
								: "Vincular local"
							: activeAsset
								? activeAsset.name
								: "";
	const toolInstruction = player
		? "Toque no mapa para mover o token de teste."
		: tool.type === "entry"
			? "Marque um piso livre onde o grupo deve começar."
			: tool.type === "furnish"
				? hasStudioRockWalls(map)
					? "Toque no piso de uma câmara para mobiliar ou rearrumar só ela."
					: "Toque no piso de uma sala fechada para mobiliar ou rearrumar só ela."
				: tool.type === "finish-area"
					? draft.length === 0
						? "Marque o primeiro canto da área."
						: "Marque o canto oposto para variar o acabamento."
					: tool.type === "paint"
						? tool.brush === "room"
							? "Arraste para desenhar a sala. Um toque cria uma sala pequena."
							: "Toque ou arraste para pintar as casas."
						: isRegion
							? "Marque pelo menos três pontos para delimitar a área do efeito."
							: tool.type === "effect"
								? "Toque no ponto do mapa onde quer instalar a arandela."
								: tool.type === "door"
									? tool.accessId
										? "Marque a nova posição do acesso no mapa."
										: "Marque a entrada no mapa e escolha o destino."
									: activeAsset
										? "Posicione a peça no mapa."
										: "";
	const currentTitle =
		tool.type === "encounter"
			? (enemyPositions[tool.index]?.name ?? "Posicionar miniatura")
			: toolTitle;
	const instruction =
		tool.type === "encounter"
			? "Marque uma casa de piso livre para a miniatura."
			: toolInstruction;
	// Atalhos de teclado ficam fora da dica em telas de toque, onde Girar 90° e
	// Concluir aparecem como botões.
	const keyboardTip =
		tool.type === "encounter"
			? ""
			: player
				? "Ou use as setas."
				: activeAsset
					? "Use R para girar ou Esc para concluir."
					: "";
	const saveText = {
		idle: "Rascunho de exemplo",
		saving: "Salvando…",
		saved: "Salvo neste navegador",
		error: "Falha ao salvar neste navegador",
	}[saveState];

	function persist(
		value: StudioMap,
		related: StudioMap[] = [],
		removed: string[] = [],
	) {
		const updates = [value, ...related];
		if (guide) {
			setGuide(
				(current) =>
					current && {
						...current,
						drafts: mergeStudioMaps(current.drafts, updates, removed),
					},
			);
			return;
		}
		persistToBrowser(value, related, removed);
	}

	function persistToBrowser(
		value: StudioMap,
		related: StudioMap[] = [],
		removed: string[] = [],
	) {
		const updates = [value, ...related];
		edited.current = true;
		const number = ++saveNumber.current;
		setSaveState("saving");
		setMaps((previous) => mergeStudioMaps(previous, updates, removed));
		void saveMaps(updates, removed)
			.then(() => {
				if (saveNumber.current === number) {
					localStorage.setItem("arkhiveon-map-studio-active", value.id);
					setSaveState("saved");
				}
			})
			.catch(() => {
				if (saveNumber.current === number) setSaveState("error");
			});
	}

	function change(next: StudioMap, createdMaps: StudioMap[] = []) {
		setHistory((last) => [...last.slice(-49), { map, createdMaps }]);
		setNextHistory([]);
		setMap(next);
		persist(next, createdMaps);
	}

	function goHistory(redo = false) {
		const from = redo ? nextHistory : history;
		const next = from.at(-1);
		if (!next) return;
		const { map: snapshot, createdMaps } = next;
		const previous = { map, createdMaps };
		if (redo) {
			setNextHistory(from.slice(0, -1));
			setHistory([...history, previous]);
		} else {
			setHistory(from.slice(0, -1));
			setNextHistory([...nextHistory, previous]);
		}
		setMap(snapshot);
		setEditingClueId(null);
		setSelected(null);
		setNotice("");
		if (redo) persist(snapshot, createdMaps);
		else
			persist(
				snapshot,
				[],
				createdMaps.map(({ id }) => id),
			);
	}

	function chooseTool(next: Tool) {
		showAssetAt();
		gesture.current = null;
		setDraft(emptyPoints);
		setDraftTiles(null);
		setMoving(null);
		setCursor(null);
		setTool(next);
	}

	function openMap(
		next: StudioMap,
		store = true,
		keepView = false,
		training = Boolean(guide),
	) {
		setMap(next);
		setHistory([]);
		setNextHistory([]);
		setSelected(null);
		setManageDoors(false);
		setEditDoorId(null);
		setDoorPoint(null);
		setZoom(100);
		if (!keepView) setPlayer(false);
		setPanel("layers");
		setShowNew(false);
		setShowFinish(false);
		setRoomToFurnish(null);
		setEditingClueId(null);
		setShowEncounterPositions(false);
		setNotice("");
		chooseTool(selectTool);
		if (store) persist(next);
		else if (!training) {
			edited.current = true;
			saveNumber.current++;
			localStorage.setItem("arkhiveon-map-studio-active", next.id);
			setSaveState("saved");
		}
	}

	/** As cenas chegam com ids novos, então nenhum mapa salvo é substituído. */
	function openAdventure(scenes: StudioMap[]) {
		const [first, ...linked] = scenes;
		if (!first) return;
		openMap(first, false, false, true);
		persistToBrowser(first, linked);
		setShowAdventures(false);
		setNotice(
			`${scenes.length} cenas copiadas para Meus mapas. As alterações ficam só na sua cópia.`,
		);
	}

	function dismissGuide() {
		setGuideSeen(true);
		localStorage.setItem(GUIDE_SEEN, "true");
	}

	function focusGuideTarget(selector: string, focus = false) {
		requestAnimationFrame(() => {
			const target = editorRoot.current?.querySelector<HTMLElement>(selector);
			if (!target) return;
			if (!target.hasAttribute("data-guide-heading"))
				target.scrollIntoView({ block: "nearest" });
			if (focus) target.focus({ preventScroll: true });
		});
	}

	function beginGuide() {
		if (!ready) return;
		dismissGuide();
		const root = makeMap("Mapa de treino");
		setGuide({
			index: 0,
			rootId: root.id,
			drafts: [root],
			visited: false,
			previewed: false,
			restore: () => {
				setMap(map);
				setHistory(history);
				setNextHistory(nextHistory);
				setPanel(panel);
				setSelected(selected);
				setPlayer(player);
				setAnimate(animate);
				setZoom(zoom);
				chooseTool(tool);
			},
		});
		openMap(root, false, false, true);
		setAnimate(true);
	}

	function finishGuide(keep: boolean) {
		if (!guide || !practice) return;
		setGuide(null);
		setNotice("");
		if (keep) {
			openMap(practice, false);
			persistToBrowser(
				practice,
				guide.drafts.filter(({ id }) => id !== practice.id),
			);
		} else {
			guide.restore();
		}
		focusGuideTarget("[data-guide-trigger]", true);
	}

	function changeGuideStep(index: number) {
		setGuide((current) => current && { ...current, index });
	}

	function previewAsPlayer() {
		setPlayer(true);
		chooseTool(selectTool);
	}

	function movePlayerPreview(point: Point) {
		setMap({ ...map, token: point });
		if (
			guidedStep === "player" &&
			(map.token.x !== point.x || map.token.y !== point.y)
		) {
			setGuide((current) => current && { ...current, previewed: true });
		}
	}

	function guideAction(step: GuideStep) {
		if (!practice) return;
		if (step === "doors" && guideEntrance) {
			focusGuideTarget(
				'.studio-door-pin[data-guide-highlight="control"]',
				true,
			);
			return;
		}
		if (step !== "finish" && map.id !== practice.id) openMap(practice, false);
		if (step !== "player" && step !== "finish") setPlayer(false);
		switch (step) {
			case "room":
			case "terrain":
				chooseTool({
					type: "paint",
					brush: step === "room" ? "room" : "grass",
				});
				focusGuideTarget(".studio-board", true);
				break;
			case "objects":
				chooseTool(selectTool);
				setPanel("assets");
				focusGuideTarget('[aria-label="Buscar objetos"]', true);
				break;
			case "effects":
				setShowEffects(true);
				break;
			case "layers":
				chooseTool(selectTool);
				setPanel("layers");
				setSelected(
					practice.effects.at(-1)?.id ?? practice.props.at(-1)?.id ?? null,
				);
				focusGuideTarget(".studio-extra > summary", true);
				break;
			case "doors":
				chooseTool({ type: "door" });
				focusGuideTarget(".studio-board", true);
				break;
			case "player":
				previewAsPlayer();
				focusGuideTarget(".studio-board", true);
				break;
			case "finish":
				void download(practice);
				break;
		}
	}

	function zoomMap(next: number) {
		const area = viewport.current;
		const art = board.current;
		if (!area || !art || next === zoom) return;
		const bounds = area.getBoundingClientRect();
		const before = art.getBoundingClientRect();
		if (!before.width || !before.height) return;

		const centerX = bounds.left + area.clientWidth / 2;
		const centerY = bounds.top + area.clientHeight / 2;
		const x = clamp((centerX - before.left) / before.width);
		const y = clamp((centerY - before.top) / before.height);
		flushSync(() => setZoom(next));
		const after = art.getBoundingClientRect();
		const resized = area.getBoundingClientRect();
		area.scrollLeft +=
			after.left + after.width * x - (resized.left + area.clientWidth / 2);
		area.scrollTop +=
			after.top + after.height * y - (resized.top + area.clientHeight / 2);
	}

	function chooseTemplate(template: string) {
		const entry = MAP_CATALOG.find(({ id }) => id === template);
		if (entry) {
			openMap(createCatalogMap(entry));
		} else if (template === "blank") {
			openMap(makeMap("Mapa sem título"));
			chooseTool({ type: "paint", brush: "room" });
		} else if (
			template === "harbor" ||
			template === "cavern" ||
			template === "crypt"
		) {
			openMap(createFinishDraft(template));
			setShowFinish(true);
		}
	}

	function followDoor(door: MapDoor) {
		const connection = resolveStudioPassage(map, door, activeMaps);
		if (!connection) {
			setNotice("O mapa de destino não está disponível neste navegador.");
			return;
		}

		setGuide(
			(current) =>
				current && {
					...current,
					visited: current.visited || map.id === current.rootId,
				},
		);
		if (!activeMaps.some(({ id }) => id === map.id))
			persist({ ...map, locationGroup: map.locationGroup ?? map.id });
		openMap(connection.destination, connection.changed, true);
	}

	async function importMap(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;
		setShowNew(false);
		if (
			!["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
			file.size > 20 * 1024 * 1024
		) {
			setNotice("Escolha uma imagem PNG, JPG ou WebP de até 20 MB.");
			return;
		}
		try {
			const url = await new Promise<string>((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = () => resolve(String(reader.result));
				reader.onerror = reject;
				reader.readAsDataURL(file);
			});
			const img = new Image();
			img.src = url;
			await img.decode();
			const ratio = img.naturalWidth / img.naturalHeight;
			const width = Math.max(1, Math.round(30 * Math.min(1, ratio)));
			const height = Math.max(1, Math.round(width / ratio));
			if (Math.max(width, height) > 120)
				throw new Error("Proporção maior do que a grade suporta");
			openMap({
				...makeMap(file.name.replace(/\.[^.]+$/, ""), width, height),
				background: url,
				aspectRatio: ratio,
				grid: false,
			});
		} catch {
			setNotice(
				"Não foi possível abrir a imagem. Verifique o arquivo e tente novamente.",
			);
		}
	}

	function addEffect(id: EffectKind, points: Point[]) {
		const effect = makeEffect(id, points);
		change({
			...map,
			effects: [...map.effects, effect],
			layers: { ...map.layers, [effect.layer]: true },
		});
		setSelected(effect.id);
		setPanel("layers");
		chooseTool(selectTool);
	}

	function pick(point: Point) {
		if (player) {
			movePlayerPreview(point);
			return;
		}
		if (tool.type === "encounter") {
			const next = positionStudioEncounterEnemy(map, tool.index, point);
			if (!next) {
				setNotice("A miniatura precisa de uma casa de piso livre.");
				return;
			}
			change(next);
			chooseTool(selectTool);
			setNotice("Posição do encontro salva.");
			return;
		}
		if (tool.type === "entry") {
			const { col, row } = tileAt(point, map);
			const entryPoint = {
				x: (col + 0.5) / map.width,
				y: (row + 0.5) / map.height,
			};
			if (!validStudioEntry(map, entryPoint)) {
				setNotice("Escolha um piso livre para marcar a chegada.");
				return;
			}
			change({ ...map, entryPoint });
			chooseTool(selectTool);
			setNotice("Chegada da mesa marcada.");
			return;
		}
		if (tool.type === "furnish") {
			const room = findStudioSpace(map, tileAt(point, map));
			if (!room) {
				setNotice(
					hasStudioRockWalls(map)
						? "Toque no piso de uma câmara da gruta. Túneis e água não recebem mobília."
						: "Escolha uma sala com piso de pedra ou madeira, pelo menos 3 × 3 casas e contorno de paredes ou portas.",
				);
				return;
			}
			setNotice("");
			setRoomToFurnish(room);
			return;
		}
		if (tool.type === "finish-area" && map.finish) {
			const start = draft[0];
			if (!start) {
				setDraft([point]);
				return;
			}
			const finish = varyTerrainArea(
				map.finish,
				map.tiles,
				tileAt(start, map),
				tileAt(point, map),
			);
			if (finish !== map.finish) change({ ...map, finish });
			setNotice(
				finish === map.finish
					? "A área selecionada está vazia."
					: "Acabamento atualizado na área selecionada.",
			);
			chooseTool(selectTool);
			return;
		}
		if (tool.type === "paint") {
			const cell = tileAt(point, map);
			change(
				withStudioTiles(
					map,
					paintTiles(map.tiles, cell, cell, tool.brush, map),
				),
			);
		} else if (tool.type === "door") {
			if (tool.accessId) {
				change(positionStudioPassage(map, tool.accessId, point));
				chooseTool(selectTool);
				setNotice("Acesso reposicionado.");
			} else {
				setDoorPoint(point);
			}
		} else if (tool.type === "effect") {
			if (!EFFECTS[tool.id].area) addEffect(tool.id, [point]);
			else setDraft((last) => [...last, point]);
		} else if (activeAsset) {
			const prop = { ...makeProp(activeAsset, point), angle: assetAngle };
			change({
				...map,
				props: [...map.props, prop],
				layers: { ...map.layers, [prop.layer]: true },
			});
			setSelected(prop.id);
		} else {
			const effect = map.effects
				.slice()
				.reverse()
				.find(
					(item) =>
						item.visible &&
						map.layers[item.layer] &&
						hitRegion(item.points, point),
				);
			setSelected(effect?.id ?? null);
		}
	}

	function showAssetAt(point?: Point) {
		const image = assetPreview.current;
		if (!image) return;
		image.hidden = !point;
		if (!point) return;
		image.style.left = `${point.x * 100}%`;
		image.style.top = `${point.y * 100}%`;
	}

	function rotateAsset() {
		setTool((current) =>
			current.type === "asset"
				? { ...current, angle: (current.angle + 90) % 360 }
				: current,
		);
	}

	function pointerDown(event: PointerEvent<HTMLButtonElement>) {
		if (!event.isPrimary || event.button !== 0) return;
		const point = getPoint(event);
		setCursor(null);
		if (!player && activeAsset) showAssetAt(point);
		if (!player && tool.type === "paint") {
			event.currentTarget.setPointerCapture(event.pointerId);
			const cell = tileAt(point, map);
			const tiles = paintTiles(map.tiles, cell, cell, tool.brush, map);
			gesture.current = {
				type: "paint",
				pointer: event.pointerId,
				brush: tool.brush,
				start: cell,
				last: cell,
				tiles,
			};
			setDraftTiles(tiles);
			return;
		}
		if (!player && tool.type === "select") {
			const prop = map.props
				.slice()
				.reverse()
				.find(
					(item) =>
						item.visible &&
						map.layers[item.layer] &&
						Math.hypot(
							(point.x - item.point.x) * map.width,
							(point.y - item.point.y) * map.height,
						) <
							item.size * 0.64,
				);
			if (prop) {
				event.currentTarget.setPointerCapture(event.pointerId);
				gesture.current = {
					type: "move",
					pointer: event.pointerId,
					id: prop.id,
					start: point,
					origin: prop.point,
					point: prop.point,
				};
				setSelected(prop.id);
				setPanel("layers");
			}
		}
	}

	function pointerMove(event: PointerEvent<HTMLButtonElement>) {
		if (!player && activeAsset && event.isPrimary) showAssetAt(getPoint(event));
		const drag = gesture.current;
		if (!drag || drag.pointer !== event.pointerId) return;
		const point = getPoint(event);
		if (drag.type === "move") {
			drag.point = {
				x: clamp(drag.origin.x + point.x - drag.start.x),
				y: clamp(drag.origin.y + point.y - drag.start.y),
			};
			setMoving({ id: drag.id, point: drag.point });
		} else {
			const cell = tileAt(point, map);
			if (cell.col === drag.last.col && cell.row === drag.last.row) return;
			drag.tiles =
				drag.brush === "room"
					? paintTiles(map.tiles, drag.start, cell, "room", map)
					: paintTiles(drag.tiles, drag.last, cell, drag.brush, map);
			drag.last = cell;
			setDraftTiles(drag.tiles);
		}
	}

	function pointerUp(event: PointerEvent<HTMLButtonElement>) {
		if (!event.isPrimary || event.button !== 0) return;
		const drag = gesture.current;
		if (!drag) {
			showAssetAt();
			if (player || tool.type !== "paint") pick(getPoint(event));
			return;
		}
		pointerMove(event);
		gesture.current = null;
		if (drag.type === "paint") {
			change(withStudioTiles(map, drag.tiles));
			setDraftTiles(null);
		} else {
			// O toque que só seleciona refaz a conta da posição e muda o último
			// decimal. Isso não é mover.
			const shifted = Math.hypot(
				(drag.point.x - drag.origin.x) * map.width,
				(drag.point.y - drag.origin.y) * map.height,
			);
			if (shifted > 0.001) {
				const prop = map.props.find(({ id }) => id === drag.id);
				if (prop) {
					const moved = keepStudioFurnishing({ ...prop, point: drag.point });
					change({
						...map,
						props: map.props.map((item) =>
							item.id === prop.id ? moved : item,
						),
						doors: studioPassagesWithProp(map, prop, moved),
					});
				}
			}
			setMoving(null);
		}
	}

	function mapKeys(event: KeyboardEvent<HTMLButtonElement>) {
		if (event.key === "Escape") {
			chooseTool(selectTool);
			return;
		}
		if (
			!player &&
			activeAsset &&
			event.key.toLowerCase() === "r" &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.altKey
		) {
			event.preventDefault();
			rotateAsset();
			return;
		}
		if (event.key === " " || event.key === "Enter") {
			event.preventDefault();
			if (event.key === "Enter" && isRegion && draft.length >= 3)
				addEffect(tool.id, draft);
			else if (cursor) pick(cursor);
			return;
		}
		const value = {
			ArrowLeft: [-1, 0],
			ArrowRight: [1, 0],
			ArrowUp: [0, -1],
			ArrowDown: [0, 1],
		}[event.key];
		if (!value) return;
		event.preventDefault();
		const from = player ? map.token : (cursor ?? { x: 0.5, y: 0.5 });
		const point = {
			x: clamp(from.x + value[0] / map.width),
			y: clamp(from.y + value[1] / map.height),
		};
		if (player) movePlayerPreview(point);
		else {
			setCursor(point);
			if (activeAsset) showAssetAt(point);
		}
	}

	function updateItem(id: string, patch: ItemUpdate) {
		const {
			layer,
			size,
			angle,
			intensity,
			speed,
			audience,
			lightLevel,
			lightRadiusCells,
			playerToggle,
		} = patch;
		const prop = map.props.find((item) => item.id === id);
		const updated =
			prop &&
			keepStudioFurnishing({
				...prop,
				layer: layer === "ground" ? prop.layer : (layer ?? prop.layer),
				size: size ?? prop.size,
				angle: angle ?? prop.angle,
				audience: audience ?? prop.audience,
			});
		change({
			...map,
			layers: layer ? { ...map.layers, [layer]: true } : map.layers,
			effects: map.effects.map((item) =>
				item.id === id
					? keepStudioFurnishing({
							...item,
							layer: layer ?? item.layer,
							intensity: intensity ?? item.intensity,
							...(item.kind === "lantern" && lightLevel && { lightLevel }),
							...(item.kind === "lantern" &&
								playerToggle !== undefined && { playerToggle }),
							...(item.kind === "lantern" &&
								(lightRadiusCells !== undefined || intensity !== undefined) && {
									lightRadiusCells:
										lightRadiusCells ?? studioLanternRadiusInCells(item),
								}),
							speed: speed ?? item.speed,
							audience: audience ?? item.audience,
						})
					: item,
			),
			props: updated
				? map.props.map((item) => (item.id === id ? updated : item))
				: map.props,
			doors:
				prop &&
				updated &&
				(prop.size !== updated.size || prop.angle !== updated.angle)
					? studioPassagesWithProp(map, prop, updated)
					: map.doors,
		});
	}

	async function download(source = map) {
		try {
			await exportStaticMap(source);
			setNotice("Mapa exportado em PNG.");
		} catch {
			setNotice("Não foi possível exportar o mapa.");
		}
	}

	async function openInCampaign() {
		if (!campaign || sendingMap) return;
		setSendingMap(true);
		try {
			await sendStudioMap(campaign, map, activeMaps);
		} catch (error) {
			setNotice(
				error instanceof Error
					? error.message
					: "Não foi possível preparar a cena. O mapa continua salvo no Studio.",
			);
			setSendingMap(false);
		}
	}

	return (
		<main
			className="studio"
			data-guide-active={Boolean(guide) || undefined}
			ref={editorRoot}
			onKeyDown={(event) => {
				if (
					!(event.metaKey || event.ctrlKey) ||
					!["z", "y"].includes(event.key.toLowerCase()) ||
					player ||
					!(
						event.target instanceof Node &&
						event.currentTarget.contains(event.target)
					)
				)
					return;
				if (
					event.target instanceof HTMLElement &&
					event.target.closest("input, textarea, [contenteditable=true]")
				)
					return;
				event.preventDefault();
				goHistory(event.shiftKey || event.key.toLowerCase() === "y");
			}}
		>
			<header className="studio-header">
				<div className="studio-brand">
					<a
						href={backHref}
						className="studio-icon studio-back"
						aria-label={campaign ? "Voltar à mesa" : "Voltar ao Arkhiveon"}
						title={campaign ? "Voltar à mesa" : "Voltar ao Arkhiveon"}
					>
						<ArrowLeft size={18} />
					</a>
					<div>
						<div className="studio-product">
							VTT v2 <small>Beta</small>
						</div>
						<h1>Map Studio</h1>
					</div>
				</div>
				<fieldset className="studio-perspective" aria-label="Perspectiva">
					<button
						type="button"
						aria-pressed={!player}
						onClick={() => setPlayer(false)}
					>
						Editor
					</button>
					<button
						type="button"
						aria-pressed={player}
						data-guide-highlight={
							guideStep === "player" && !player ? "control" : undefined
						}
						onClick={previewAsPlayer}
					>
						Visão de jogador
					</button>
				</fieldset>
				<div className="studio-header-actions">
					<Button
						type="button"
						variant="ghost"
						size="touch"
						data-guide-trigger
						title="Tutorial do Map Studio"
						aria-label="Tutorial do Map Studio"
						disabled={!ready}
						onClick={
							guide
								? () => focusGuideTarget("[data-guide-heading]", true)
								: beginGuide
						}
					>
						Tutorial
					</Button>
					<Dialog>
						<DialogTrigger
							render={
								<Button
									type="button"
									variant="outline"
									size="touch"
									disabled={Boolean(guide)}
									aria-label="Experimentar o Cais 3D"
									title="Experimentar o Cais 3D"
								/>
							}
						>
							Cais 3D
						</DialogTrigger>
						<DialogContent
							closeButtonSize="icon-touch"
							className="flex max-h-[calc(100dvh-1.5rem)] w-[min(72rem,calc(100%-1.5rem))] max-w-none flex-col gap-4 overflow-y-auto p-4 sm:max-w-none sm:p-6"
						>
							<div className="pr-12">
								<DialogTitle className="font-display text-2xl">
									Cais na Neblina
								</DialogTitle>
								<DialogDescription className="mt-1">
									Desenhe o percurso do canal e confira seu cais em 3D.
								</DialogDescription>
							</div>
							<Suspense
								fallback={
									<output className="grid min-h-[19rem] place-items-center text-muted-foreground">
										Montando o cais…
									</output>
								}
							>
								<HarborPreview />
							</Suspense>
						</DialogContent>
					</Dialog>
					{!player && !guide && (
						<Dialog
							open={showAdventures}
							onOpenChange={(open, { reason }) => {
								// No meio da partida, só o X fecha a janela.
								if (
									!open &&
									playingAdventure.current &&
									isDialogDismissSaveReason(reason)
								)
									return;
								setShowAdventures(open);
								if (open) return;
								playingAdventure.current = false;
								setAdventureVisits((visits) => visits + 1);
							}}
						>
							<DialogTrigger
								render={<Button type="button" variant="outline" size="touch" />}
								// Adianta a janela; se falhar, quem abre tenta de novo.
								onPointerEnter={() => void loadAdventures().catch(() => {})}
							>
								Aventuras
							</DialogTrigger>
							<DialogContent
								closeButtonSize="icon-touch"
								className="flex max-h-[calc(100dvh-1.5rem)] w-[min(78rem,calc(100%-1.5rem))] max-w-none flex-col gap-4 overflow-y-auto p-4 sm:max-w-none sm:p-6"
							>
								<Suspense
									fallback={
										<AdventureLoading
											playing={
												demo && !adventureVisits
													? "O Farol da Maré Morta"
													: undefined
											}
										/>
									}
								>
									<StudioAdventureDialog
										campaign={campaign ?? undefined}
										current={map}
										maps={activeMaps}
										onOpenMaps={openAdventure}
										paused={pausedAdventures}
										onPlayingChange={(playing) => {
											playingAdventure.current = playing;
										}}
										playNow={
											demo && !adventureVisits
												? "farol-da-mare-morta"
												: undefined
										}
									/>
								</Suspense>
							</DialogContent>
						</Dialog>
					)}
					<Button
						type="button"
						variant="outline"
						size="touch"
						onClick={() => void download()}
					>
						Exportar PNG
					</Button>
					{campaign && !player && !guide && (
						<Button
							type="button"
							variant="outline"
							size="touch"
							disabled={!ready || sendingMap}
							onClick={() => void openInCampaign()}
						>
							{sendingMap ? "Preparando cena…" : "Usar na campanha"}
						</Button>
					)}
					<Button
						type="button"
						size="touch"
						disabled={Boolean(guide)}
						onClick={() => setShowNew(true)}
					>
						Novo mapa
					</Button>
				</div>
			</header>

			{guide && practice ? (
				<GuideSpotlight root={editorRoot} complete={guideComplete}>
					{(cue) => (
						<GuidePanel
							cue={cue}
							index={guide.index}
							complete={guideComplete}
							actionLabel={
								guideEntrance
									? map.id === practice.id
										? "Localizar a entrada"
										: "Localizar a saída"
									: undefined
							}
							onAction={guideAction}
							onStep={changeGuideStep}
							onExit={() => finishGuide(false)}
							onKeep={() => finishGuide(true)}
						/>
					)}
				</GuideSpotlight>
			) : (
				// Quem já tem um mapa próprio não precisa mais do convite.
				!guideSeen &&
				saveState === "idle" && (
					<GuideInvitation
						ready={ready}
						table={{ href: backHref, fromCampaign: Boolean(campaign) }}
						onPlay={() => {
							setDemo(true);
							setAdventureVisits(0);
							playingAdventure.current = true;
							setShowAdventures(true);
						}}
						onStart={beginGuide}
						onDismiss={dismissGuide}
					/>
				)
			)}

			<div className="studio-project">
				<div>
					<form
						onSubmit={(event) => {
							event.preventDefault();
							const name = String(
								new FormData(event.currentTarget).get("mapName") || "",
							).trim();
							if (name && name !== map.name) change({ ...map, name });
						}}
					>
						<Input
							className="shadow-none"
							key={map.id + map.name}
							defaultValue={map.name}
							name="mapName"
							aria-label="Nome do mapa"
							maxLength={80}
							onBlur={(event) => event.currentTarget.form?.requestSubmit()}
							readOnly={player}
						/>
					</form>
					<p>
						<span>
							{map.width} × {map.height} casas
						</span>
						{!player && !map.background && !guide && (
							<Button
								type="button"
								variant="ghost"
								size="icon-touch"
								aria-label="Ampliar mapa"
								title="Ampliar mapa"
								onClick={() => setShowSize(true)}
							>
								<Maximize2 />
							</Button>
						)}
						<span className="studio-dot" />
						<output>{guide ? "Rascunho de treino" : saveText}</output>
					</p>
				</div>
				{!player && !guide && (
					<Dialog
						onOpenChange={(open) => {
							if (!open) {
								const snapshot = table.current?.snapshot();
								setPausedTable(
									snapshot && tablePreparation
										? { map, session: tablePreparation, snapshot }
										: null,
								);
								return;
							}
							// Uma edição no mapa pede uma mesa nova. Sem ela, a partida segue.
							if (pausedTable?.map === map)
								setTablePreparation(pausedTable.session);
							else {
								setPausedTable(null);
								setTablePreparation(prepareTableSession(map, activeMaps));
							}
						}}
						onOpenChangeComplete={(open) => {
							if (!open) setTablePreparation(null);
						}}
					>
						<DialogTrigger render={<Button type="button" size="touch" />}>
							Experimentar mesa
						</DialogTrigger>
						<DialogContent
							closeButtonSize="icon-touch"
							className="flex max-h-[calc(100dvh-1.5rem)] w-[min(78rem,calc(100%-1.5rem))] max-w-none flex-col gap-4 overflow-hidden p-4 sm:max-w-none sm:p-6"
						>
							<div className="pr-12">
								<DialogTitle className="font-display text-2xl">
									Mesa de teste
								</DialogTitle>
								<DialogDescription className="mt-1">
									Prepare a cena e jogue neste navegador.
								</DialogDescription>
							</div>
							<Suspense fallback={<AdventureTableLoading />}>
								{tablePreparation && (
									<StudioTablePreview
										table={table}
										resume={pausedTable?.snapshot ?? null}
										session={tablePreparation}
										retry={() =>
											setTablePreparation(prepareTableSession(map, activeMaps))
										}
										campaign={campaign ?? undefined}
									/>
								)}
							</Suspense>
						</DialogContent>
					</Dialog>
				)}

				<Input
					className="hidden"
					type="file"
					aria-label="Selecionar arquivo do mapa"
					accept="image/png,image/jpeg,image/webp"
					ref={picker}
					hidden
					onChange={importMap}
				/>
				{notice && (
					<output className="studio-notice">
						{notice}{" "}
						<button
							type="button"
							className="studio-icon"
							aria-label="Dispensar aviso"
							onClick={() => setNotice("")}
						>
							<X size={16} />
						</button>
					</output>
				)}
			</div>

			<div className={`studio-workspace ${player ? "studio-player" : ""}`}>
				{!player && (
					<section className="studio-tools" aria-label="Ferramentas do mapa">
						<h2>Construir</h2>
						<button
							type="button"
							className="studio-tool"
							aria-pressed={tool.type === "select"}
							onClick={() => chooseTool(selectTool)}
						>
							<MousePointer2 size={17} /> Selecionar
						</button>
						{brushChoices.map((brush) => {
							const Icon = brushIcons[brush];
							return (
								<button
									type="button"
									key={brush}
									className="studio-tool"
									aria-pressed={tool.type === "paint" && tool.brush === brush}
									data-guide-highlight={
										guideBrush === brush && !guideDrawing
											? "control"
											: undefined
									}
									onClick={() => chooseTool({ type: "paint", brush })}
								>
									<span data-brush={brush}>
										<Icon size={16} />
									</span>{" "}
									{brushLabel(brush)}
								</button>
							);
						})}
						<div className="studio-tool-divider" />
						<h2>Ambientar</h2>
						<Button
							type="button"
							variant="outline"
							size="touch"
							className="studio-add-effect"
							disabled={Object.keys(map.tiles).length === 0 || Boolean(guide)}
							onClick={() => setShowFinish(true)}
						>
							<Sparkles /> Acabamento
						</Button>
						<button
							type="button"
							className="studio-tool"
							aria-pressed={tool.type === "furnish"}
							disabled={
								Boolean(guide) ||
								!Object.values(map.tiles).some(isStudioRoomFloor)
							}
							onClick={() => {
								chooseTool(
									tool.type === "furnish" ? selectTool : { type: "furnish" },
								);
								setNotice("");
								focusGuideTarget(".studio-board", true);
							}}
						>
							Mobiliar sala
						</button>
						<button
							type="button"
							className="studio-tool"
							data-guide-highlight={
								guideStep === "objects" && panel !== "assets" && !activeAsset
									? "control"
									: undefined
							}
							onClick={() => {
								setPanel("assets");
								chooseTool(selectTool);
								if (guideStep === "objects")
									focusGuideTarget('[aria-label="Buscar objetos"]', true);
							}}
						>
							<Box size={17} /> Colocar objeto
						</button>
						<Button
							type="button"
							size="touch"
							className="studio-add-effect"
							data-guide-highlight={
								guideStep === "effects" &&
								!showEffects &&
								tool.type !== "effect"
									? "control"
									: undefined
							}
							onClick={() => setShowEffects(true)}
						>
							<Plus /> Adicionar efeito
						</Button>
						{!guide && (
							<StudioAmbientLightSelect
								outdoors={Boolean(map.roofs?.length)}
								value={map.ambientLight}
								onChange={(ambientLight) => {
									if (ambientLight !== map.ambientLight)
										change({ ...map, ambientLight });
								}}
							/>
						)}
						{!guide && (
							<StudioAmbienceSelect
								value={map.ambiencePreset}
								onChange={(ambiencePreset) => {
									if (ambiencePreset !== map.ambiencePreset)
										change({ ...map, ambiencePreset });
								}}
							/>
						)}
						<button
							type="button"
							className="studio-tool"
							aria-pressed={tool.type === "door"}
							data-guide-highlight={
								guideStep === "doors" &&
								tool.type !== "door" &&
								!guideEntrance &&
								!doorPoint
									? "control"
									: undefined
							}
							onClick={() => chooseTool({ type: "door" })}
						>
							<Link2 size={17} /> Vincular local
						</button>
						<button
							type="button"
							className="studio-tool"
							aria-pressed={tool.type === "entry"}
							disabled={Boolean(guide)}
							onClick={() => {
								chooseTool(
									tool.type === "entry" ? selectTool : { type: "entry" },
								);
								focusGuideTarget(".studio-board", true);
							}}
						>
							<MapPin size={17} /> Marcar chegada
						</button>
					</section>
				)}

				<section className="studio-stage" aria-label="Área de edição">
					<div className="studio-stage-top">
						<div className="studio-stage-context" data-idle={!currentTitle}>
							{player ? <Eye size={16} /> : <Layers3 size={16} />}
							<span>{currentTitle || "Mesa de desenho"}</span>
						</div>
						<div className="studio-stage-actions">
							{!player && !guide && (
								<EditorMapPreview
									map={map}
									onSaveInitialOpenings={(openings) => {
										change({
											...map,
											initialOpenings: Object.keys(openings).length
												? openings
												: undefined,
										});
										setNotice("Estado inicial de portas e janelas salvo.");
									}}
								/>
							)}
							{guide && (
								<IconAction
									label="Voltar ao tutorial"
									Icon={BookOpen}
									onClick={() => focusGuideTarget("[data-guide-heading]", true)}
								/>
							)}
							{!player && (
								<>
									<IconAction
										label="Desfazer"
										Icon={Undo2}
										disabled={!history.length}
										onClick={() => goHistory()}
									/>
									<IconAction
										label="Refazer"
										Icon={Redo2}
										disabled={!nextHistory.length}
										onClick={() => goHistory(true)}
									/>
								</>
							)}
							<IconAction
								label={animate ? "Pausar animações" : "Retomar animações"}
								Icon={animate ? Pause : Play}
								onClick={() => setAnimate(!animate)}
							/>
							{!player && !guide && map.generatedEncounter && (
								<Button
									type="button"
									size="touch"
									variant={editingEncounter ? "secondary" : "ghost"}
									aria-pressed={editingEncounter}
									onClick={() => {
										if (editingEncounter && tool.type === "encounter")
											chooseTool(selectTool);
										setShowEncounterPositions(!editingEncounter);
									}}
								>
									Encontro
								</Button>
							)}
							{!player && !guide && Boolean(map.roomLabels?.length) && (
								<IconAction
									label="Mostrar nomes das salas"
									Icon={Tag}
									pressed={showRoomLabels}
									onClick={() => setShowRoomLabels(!showRoomLabels)}
								/>
							)}

							<IconAction
								label="Mostrar grade"
								Icon={Grid2X2}
								pressed={map.grid}
								onClick={() => {
									const next = { ...map, grid: !map.grid };
									setMap(next);
									if (!player) persist(next);
								}}
							/>
						</div>
					</div>
					{editingEncounter && (
						<StudioEncounterPositions
							slots={enemyPositions}
							onChoose={(index, figure) => {
								const next = changeStudioOpponent(map, index, figure);
								if (next === map) return;
								change(next);
								setNotice("");
							}}
							moving={tool.type === "encounter" ? tool.index : undefined}
							onMove={(index) => {
								const active =
									tool.type === "encounter" && tool.index === index;
								chooseTool(active ? selectTool : { type: "encounter", index });
								if (!active)
									setCursor(
										enemyPositions[index]?.point ??
											map.generatedEncounter?.roomAnchor ??
											map.token,
									);
								setNotice("");
								focusGuideTarget(".studio-board", true);
							}}
						/>
					)}
					<div className="studio-viewport" ref={viewport}>
						<div
							className="studio-board-frame"
							ref={board}
							style={{
								width: `calc(min(100%, var(--studio-viewport-height) * ${boardRatio}) * ${zoom / 100})`,
								aspectRatio: boardRatio,
							}}
						>
							<button
								type="button"
								aria-label="Mapa interativo"
								className="studio-board"
								data-guide-highlight={guideBoard ? "board" : undefined}
								data-guide-cue={
									guideStep === "room"
										? "Arraste na grade para construir a sala. Um toque também funciona."
										: guideStep === "terrain"
											? "Toque ou arraste na grade para pintar perto da sala."
											: guideStep === "objects"
												? "Toque na grade onde quiser colocar o objeto."
												: guideStep === "doors"
													? "Marque na grade o ponto que vai funcionar como entrada."
													: guideStep === "player"
														? "Toque na grade para mover o token de teste."
														: isRegion
															? "Marque três ou mais pontos na grade para delimitar o efeito."
															: "Escolha um ponto na grade para instalar a arandela."
								}
								data-tool={player ? "player" : tool.type}
								onPointerDown={pointerDown}
								onPointerMove={pointerMove}
								onPointerUp={pointerUp}
								onPointerLeave={() => showAssetAt()}
								onPointerCancel={() => {
									showAssetAt();
									gesture.current = null;
									setDraftTiles(null);
									setMoving(null);
								}}
								onKeyDown={mapKeys}
								onBlur={() => {
									setCursor(null);
									showAssetAt();
								}}
							>
								<MapCanvas
									map={renderedMap}
									animate={animate}
									player={player}
									selected={selected}
									draft={draft}
									showToken={Boolean(map.background && tool.type === "select")}
								/>
								{activeAsset && !player && (
									<img
										key={activeAsset.id}
										ref={assetPreview}
										alt=""
										aria-hidden
										hidden
										draggable={false}
										src={objectArt(activeAsset.id)}
										className="pointer-events-none absolute z-[8] aspect-square max-w-none -translate-x-1/2 -translate-y-1/2 select-none object-contain opacity-65"
										style={{
											width: `${(activeAsset.size / map.width) * 100}%`,
											rotate: `${assetAngle}deg`,
										}}
									/>
								)}
								{cursor && !player && (
									<span
										className="studio-cursor"
										style={{
											left: `${cursor.x * 100}%`,
											top: `${cursor.y * 100}%`,
										}}
									/>
								)}
							</button>
							{enemyPositions.map(
								({ id, index, name, point }) =>
									point && (
										<span
											key={id}
											role="img"
											aria-label={`Posição inicial de ${name}`}
											className="pointer-events-none absolute z-10 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-destructive bg-card text-xs font-semibold text-foreground shadow-sm"
											style={{
												left: `${point.x * 100}%`,
												top: `${point.y * 100}%`,
											}}
										>
											{index + 1}
										</span>
									),
							)}
							{showRoomLabels &&
								!player &&
								!guide &&
								map.layers.ground &&
								map.roomLabels?.map(({ name, point }) => {
									const { col, row } = tileAt(point, map);
									if (!isStudioRoomFloor(renderedMap.tiles[`${col},${row}`]))
										return null;
									return (
										<span
											key={`${point.x},${point.y}`}
											className="pointer-events-none absolute z-[9] max-w-[28%] -translate-x-1/2 -translate-y-1/2 rounded-md border border-border/70 bg-card/95 px-1.5 py-0.5 text-center text-[10px] leading-tight font-semibold text-foreground shadow-sm sm:text-xs"
											style={{
												left: `${point.x * 100}%`,
												top: `${point.y * 100}%`,
											}}
										>
											{name}
										</span>
									);
								})}

							{!player && map.entryPoint && (
								<span
									role="img"
									aria-label="Ponto de chegada da mesa"
									className="pointer-events-none absolute z-10 grid size-8 -translate-x-1/2 -translate-y-full place-items-center rounded-lg border border-primary bg-card text-primary shadow-md"
									style={{
										left: `${map.entryPoint.x * 100}%`,
										top: `${map.entryPoint.y * 100}%`,
									}}
								>
									<MapPin size={16} />
								</span>
							)}
							{showEntrances &&
								renderedMap.doors?.map((door) => (
									<button
										key={door.id}
										type="button"
										className="studio-door-pin"
										style={{
											left: `${door.point.x * 100}%`,
											top: `${door.point.y * 100}%`,
										}}
										title={door.label}
										data-guide-highlight={
											guideEntrance?.id === door.id ? "control" : undefined
										}
										aria-label={door.label}
										data-guide-cue={
											map.id === guide?.rootId
												? "Toque na entrada para visitar o outro mapa."
												: "Toque na saída para voltar ao mapa de treino."
										}
										onClick={() => followDoor(door)}
									>
										<DoorOpen size={17} />
									</button>
								))}
						</div>
					</div>
					{showEntrances && Boolean(map.doors?.length) && (
						<section
							className="studio-entrances"
							aria-label="Locais conectados"
						>
							<header>
								<h3>
									<DoorOpen size={15} /> Locais conectados
								</h3>
								{!player && (
									<Button
										type="button"
										variant="ghost"
										size="touch"
										aria-pressed={manageDoors}
										onClick={() => setManageDoors(!manageDoors)}
									>
										{manageDoors ? "Concluir" : "Editar acessos"}
									</Button>
								)}
							</header>
							<div>
								{map.doors?.map((door) => (
									<span key={door.id} className="studio-entrance-item">
										<button type="button" onClick={() => followDoor(door)}>
											{door.label}
											<ArrowUpRight size={13} aria-hidden="true" />
										</button>
										{manageDoors && !player && (
											<>
												<button
													type="button"
													aria-label={`Editar acesso: ${door.label}`}
													onClick={() => setEditDoorId(door.id)}
												>
													<Pencil size={15} aria-hidden="true" />
												</button>
												<button
													type="button"
													aria-label={`Remover acesso: ${door.label}`}
													onClick={() => {
														const doors = map.doors?.filter(
															({ id }) => id !== door.id,
														);
														change({ ...map, doors });
														if (doors?.length === 0) setManageDoors(false);
													}}
												>
													<X size={15} aria-hidden="true" />
												</button>
											</>
										)}
									</span>
								))}
							</div>
						</section>
					)}
					<div className="studio-stage-footer">
						<div className="studio-instructions">
							{instruction && (
								<p>
									{instruction}
									{keyboardTip && (
										<span className="[@media(pointer:coarse)]:hidden">
											{" "}
											{keyboardTip}
										</span>
									)}
								</p>
							)}
							{!instruction && (
								<p>Selecione uma ferramenta ou toque em um item do mapa.</p>
							)}
							{!player && activeAsset && (
								<Button
									type="button"
									variant="outline"
									size="touch"
									onClick={rotateAsset}
								>
									Girar 90°
								</Button>
							)}
							{!player && tool.type !== "select" && (
								<Button
									type="button"
									variant="ghost"
									size="touch"
									onClick={() => chooseTool(selectTool)}
								>
									{activeAsset ? "Concluir" : "Cancelar"}
								</Button>
							)}
							{!player && tool.type === "entry" && map.entryPoint && (
								<Button
									type="button"
									variant="ghost"
									size="touch"
									onClick={() => {
										change({ ...map, entryPoint: undefined });
										chooseTool(selectTool);
										setNotice("Ponto de chegada removido.");
									}}
								>
									Remover chegada
								</Button>
							)}
							{isRegion && (
								<Button
									type="button"
									size="touch"
									disabled={draft.length < 3}
									data-guide-highlight={guideApplying ? "control" : undefined}
									data-guide-cue="A área está marcada. Aplique o efeito para vê-lo no mapa."
									onClick={() => addEffect(tool.id, draft)}
								>
									<Check /> Aplicar {EFFECTS[tool.id].action}{" "}
									{draft.length < 3 ? `(${draft.length}/3)` : ""}
								</Button>
							)}
						</div>
						<fieldset className="studio-zoom" aria-label="Zoom do mapa">
							<IconAction
								label="Diminuir zoom"
								Icon={Minus}
								disabled={zoom <= 75}
								onClick={() => zoomMap(zoom - 25)}
							/>
							<button
								type="button"
								onClick={() => zoomMap(100)}
								aria-label="Restaurar zoom"
							>
								{zoom}%
							</button>
							<IconAction
								label="Aumentar zoom"
								Icon={Plus}
								disabled={zoom >= 400}
								onClick={() => zoomMap(zoom + 25)}
							/>
						</fieldset>
					</div>
				</section>

				{!player && (
					<StudioInspector
						panel={panel}
						guide={
							guideStep === "layers"
								? "layers"
								: guideStep === "objects" && !activeAsset
									? "objects"
									: undefined
						}
						setPanel={setPanel}
						map={map}
						selected={selected}
						setSelected={(id) => {
							setSelected(id);
							chooseTool(selectTool);
						}}
						setLayer={(layer: Layer) =>
							change({
								...map,
								layers: { ...map.layers, [layer]: !map.layers[layer] },
							})
						}
						openEffects={() => setShowEffects(true)}
						clueAction={
							clueTarget && !guide
								? {
										label:
											generatedClue?.prop.id === clueTarget.id ||
											map.objectDiscoveries?.[clueTarget.id]
												? "Editar descoberta"
												: "Adicionar descoberta",
										onClick: () => setEditingClueId(clueTarget.id),
									}
								: undefined
						}
						update={updateItem}
						onRemove={(id) => {
							const prop = map.props.find((item) => item.id === id);
							const objectDiscoveries = { ...map.objectDiscoveries };
							delete objectDiscoveries[id];
							change({
								...removeStudioItem(map, id),
								objectDiscoveries: Object.keys(objectDiscoveries).length
									? objectDiscoveries
									: undefined,
								doors: prop
									? studioPassagesWithProp(map, prop, null)
									: map.doors,
							});
							setSelected(null);
						}}
						onAsset={(asset) => {
							chooseTool({ type: "asset", id: asset.id, angle: 0 });
							if (guideStep === "objects")
								focusGuideTarget(".studio-board", true);
						}}
						picked={activeAsset?.id ?? null}
					/>
				)}
			</div>

			<NewMapDialog
				open={showNew}
				setOpen={setShowNew}
				maps={maps}
				current={map.id}
				onTemplate={chooseTemplate}
				onGenerate={(item, related) => {
					if (related?.length) {
						openMap(item, false, false, true);
						persist(item, related);
					} else {
						openMap(item);
					}
				}}
				onOpen={(item) => openMap(item, false)}
				onImport={() => picker.current?.click()}
			/>
			<MapSizeDialog
				open={showSize}
				setOpen={setShowSize}
				map={map}
				onResize={(width, height, offset) => {
					const next = resizeStudioMap(map, width, height, offset);
					if (!next) return;
					if (next.width !== map.width || next.height !== map.height) {
						change(next);
						chooseTool(selectTool);
					}
					setShowSize(false);
				}}
			/>
			<FinishDialog
				open={showFinish}
				setOpen={setShowFinish}
				finish={map.finish}
				onVaryArea={() => {
					setShowFinish(false);
					chooseTool({ type: "finish-area" });
					focusGuideTarget(".studio-board", true);
				}}
				onApply={(finish) => {
					change({ ...map, finish });
					chooseTool(selectTool);
					setShowFinish(false);
					setNotice(
						finish
							? "Acabamento aplicado. Continue editando o mapa na grade."
							: "Acabamento removido.",
					);
				}}
			/>
			{editingObject && (
				<DiscoveryEditor
					studio={{
						publishable: canPublishStudioDiscovery(map, editingObject),
					}}
					key={`${map.id}:${editingObject.id}`}
					sceneId={map.id}
					editor={{
						id: editingObject.id,
						...editingObject.point,
						suggestedLabel: editingObject.name,
						current: editingContent && {
							...editingContent,
							id: editingObject.id,
							scene_id: map.id,
							x_ratio: editingObject.point.x,
							y_ratio: editingObject.point.y,
						},
					}}
					onClose={() => setEditingClueId(null)}
					onSaved={() => {
						setEditingClueId(null);
						setNotice("Descobertas do objeto atualizadas.");
					}}
					onRemoveDraft={
						!editingGenerated && editingContent
							? () => {
									const objectDiscoveries = { ...map.objectDiscoveries };
									delete objectDiscoveries[editingObject.id];
									change({
										...map,
										objectDiscoveries: Object.keys(objectDiscoveries).length
											? objectDiscoveries
											: undefined,
									});
								}
							: undefined
					}
					onSaveDraft={({
						id,
						scene_id: _scene,
						x_ratio: _x,
						y_ratio: _y,
						...content
					}) =>
						change(
							editingGenerated
								? { ...map, generatedClueOverride: { propId: id, content } }
								: {
										...map,
										objectDiscoveries: {
											...map.objectDiscoveries,
											[id]: content,
										},
									},
						)
					}
				/>
			)}
			{roomToFurnish && (
				<StudioRoomFurnishingDialog
					map={map}
					room={roomToFurnish}
					onClose={() => {
						setRoomToFurnish(null);
						focusGuideTarget(".studio-board", true);
					}}
					onApply={(next, notice) => {
						change(next);
						setRoomToFurnish(null);
						if (next.roomLabels?.length) setShowRoomLabels(true);
						setNotice(
							notice ??
								"Sala mobiliada. Você pode mover os objetos ou desfazer.",
						);
						focusGuideTarget(".studio-board", true);
					}}
				/>
			)}
			<DoorDialog
				key={editingDoor?.id ?? "new"}
				guided={guideStep === "doors"}
				door={editingDoor}
				open={doorPoint !== null || editingDoor !== undefined}
				setOpen={(open) => {
					if (!open) {
						setDoorPoint(null);
						setEditDoorId(null);
					}
				}}
				onReposition={
					editingDoor
						? () => {
								chooseTool({ type: "door", accessId: editingDoor.id });
								setCursor(editingDoor.point);
								setEditDoorId(null);
								focusGuideTarget(".studio-board", true);
							}
						: undefined
				}
				maps={activeMaps.filter(({ id }) => id !== map.id)}
				catalogId={map.catalogId}
				onGenerate={(kind, name, playerVisible) => {
					if (!doorPoint) return;
					const interior = createStudioInterior(map, kind, name, playerVisible);
					change(
						{
							...map,
							doors: [
								...(map.doors ?? []),
								{
									id: crypto.randomUUID(),
									label: `Entrar: ${interior.name}`,
									point: doorPoint,
									target: { mapId: interior.id },
									playerVisible,
								},
							],
						},
						[interior],
					);
					setDoorPoint(null);
					chooseTool(selectTool);
					setNotice("Interior criado. Abra a entrada para editá-lo.");
				}}
				onSubmit={(label, target, playerVisible) => {
					if (editingDoor) {
						change({
							...map,
							doors: map.doors?.map((door) =>
								door.id === editingDoor.id
									? { ...door, label, target, playerVisible }
									: door,
							),
						});
						setEditDoorId(null);
						return;
					}
					if (!doorPoint) return;
					change({
						...map,
						doors: [
							...(map.doors ?? []),
							{
								id: crypto.randomUUID(),
								label,
								point: doorPoint,
								target,
								playerVisible,
							},
						],
					});
					setDoorPoint(null);
					chooseTool(selectTool);
				}}
			/>
			<EffectsDialog
				guided={guideStep === "effects"}
				open={showEffects}
				setOpen={setShowEffects}
				onPick={(id) => {
					setShowEffects(false);
					chooseTool({ type: "effect", id });
				}}
			/>
		</main>
	);
}

function IconAction({
	label,
	Icon,
	onClick,
	disabled,
	pressed,
}: {
	label: string;
	Icon: typeof Minus;
	onClick: () => void;
	disabled?: boolean;
	pressed?: boolean;
}) {
	return (
		<button
			type="button"
			className="studio-icon"
			aria-label={label}
			title={label}
			aria-pressed={pressed}
			disabled={disabled}
			onClick={onClick}
		>
			<Icon size={17} />
		</button>
	);
}

const root = document.getElementById("app");
if (root)
	createRoot(root).render(
		<StudioAccessGate>
			<MapStudio />
		</StudioAccessGate>,
	);
