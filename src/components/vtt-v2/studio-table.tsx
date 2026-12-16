import {
	Box,
	BrickWall,
	DoorOpen,
	Eraser,
	Eye,
	FileUp,
	Flame,
	Grid2X2,
	Layers3,
	Minus,
	Plus,
	ScrollText,
	Shield,
	Swords,
} from "lucide-react";
import {
	type ChangeEvent,
	lazy,
	type Ref,
	Suspense,
	useCallback,
	useImperativeHandle,
	useMemo,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import { VTTAmbienceControl } from "@/components/vtt/vtt-ambience";
import { VTT_ATTACK_RESULT_MS } from "@/components/vtt/vtt-attack-result";
import { VTTLetter } from "@/components/vtt/vtt-letter";
import { VTTTokenFigureSelect } from "@/components/vtt/vtt-token-figure-select";
import { AREA_EFFECTS, type AreaEffect } from "@/lib/vtt/area-impact";
import { doorRevealed } from "@/lib/vtt/explored";
import { facingFromMove, pointInPolygon } from "@/lib/vtt/vision";
import {
	doorIconRadius,
	doorWithinReach,
	hitTestDoorIcon,
	hitTestWall,
	isOpenable,
	type WallPoint,
} from "@/lib/vtt/walls";
import {
	type AdventureStory,
	adventureFacts,
	fallenEnemies,
	reachedEnding,
	revealDoors,
} from "./studio-adventure-story";
import type {
	StudioAttackAim,
	StudioAttackFeedback,
} from "./studio-attack-aim";
import {
	canInspectDiscovery,
	discoveryPoint,
	opensFreely,
	resolveDiscovery,
	STUDIO_DISCOVERIES,
	type StudioDiscoveryMarker,
	type StudioDiscoveryResult,
} from "./studio-discovery";
import { StudioDiscoveryDialog } from "./studio-discovery-dialog";
import {
	advanceEncounter,
	canTakeSecondWind,
	createEncounter,
	damageEncounterActor,
	ENCOUNTER_ACTIONS,
	encounterAimMarkers,
	encounterAttackApproach,
	encounterDoorApproach,
	encounterWalkRange,
	HERO_MAX_HP,
	moveEncounterActor,
	previewEncounterAction,
	resolveEncounterAction,
	runEnemyTurn,
	SECOND_WIND,
	type StudioCombatAction,
	type StudioCombatResult,
	type StudioEncounter,
	takeSecondWind,
} from "./studio-encounter";
import {
	type StudioBoardCue,
	StudioEncounterPanel,
	type StudioTarget,
} from "./studio-encounter-panel";
import { StudioEndingDialog } from "./studio-ending-dialog";
import {
	StudioLessonCard,
	type StudioLessonStep,
	useStudioLesson,
} from "./studio-lesson";
import { StudioRollPanel } from "./studio-roll-panel";
import { StudioTableBoard } from "./studio-table-board";
import {
	createCryptTable,
	createImportedTable,
	createTavernTable,
	createTowerTable,
	rollStudioDice,
	type StudioTablePassage,
	type StudioTableScene,
	studioDiceForTray,
	type TrayDie,
	tableMoveIssue,
	tableWall,
} from "./studio-table-model";
import {
	rememberSight,
	sightOutline,
	type TableMemory,
	tableSight,
} from "./studio-table-sight";
import { walkNear, walkToPoint } from "./studio-table-walk";

const StudioTable3D = lazy(() => import("./studio-table-3d"));
const StudioDiceTray = lazy(() => import("./studio-dice-tray"));

const PASSAGE_REACH = 1.65;
const LIGHT_REACH = 2.5;
const CLOSED_WAY =
	"Não há caminho livre até lá. Abra uma porta ou dê a volta por outra passagem.";

const tools = [
	{ id: "wall", Icon: BrickWall, label: "Parede" },
	{ id: "door", Icon: DoorOpen, label: "Porta" },
	{ id: "erase", Icon: Eraser, label: "Apagar" },
] as const;
type Tool = (typeof tools)[number]["id"];
type Roll = ReturnType<typeof rollStudioDice> & { id: number; label?: string };
type ResolvedCue = StudioBoardCue & {
	attack?: Omit<StudioAttackFeedback, "started">;
	tokenIds?: string[];
};

// No celular as cenas cabem numa faixa rolável. Ao abrir a mesa, a cena
// escolhida precisa aparecer sem que a pessoa procure por ela.
function revealPressedScene(strip: HTMLFieldSetElement | null) {
	const pressed = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
	if (!strip || !pressed || strip.scrollWidth <= strip.clientWidth) return;
	const start = pressed.offsetLeft - strip.offsetLeft;
	const end = start + pressed.offsetWidth;
	if (start >= strip.scrollLeft && end <= strip.scrollLeft + strip.clientWidth)
		return;
	strip.scrollLeft = Math.max(0, end - strip.clientWidth);
}

// Uma cena tocada pela metade na borda da faixa termina de aparecer.
function revealTappedScene(button: HTMLElement) {
	button.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

function readMap(file: File) {
	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () =>
			typeof reader.result === "string"
				? resolve(reader.result)
				: reject(reader.error);
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});
}

/** Uma partida em andamento, para continuar depois de fechar a mesa. */
export type StudioTableSnapshot = {
	scene: StudioTableScene;
	location: StudioTableScene | undefined;
	progress: TableProgress;
	visitedScenes: ReadonlyMap<string, StudioTableScene>;
	visitedProgress: ReadonlyMap<string, TableProgress>;
	rolls: Roll[];
	view: "plan" | "three";
	groupView: boolean;
	heroHp: number;
	lessonDone?: ReadonlySet<string>;
	/** Inimigos vencidos em combates já encerrados. */
	fallen?: ReadonlySet<string>;
	endingId?: string;
};

const NO_FOG_PATHS: readonly never[] = [];

type TableProgress = {
	encounter: StudioEncounter | null;
	encounterStart: StudioTableScene | null;
	discoveryResults: ReadonlyMap<string, StudioDiscoveryResult>;
	explored: TableMemory | null;
};

/** Plantas importadas sem mapa salvo não têm identidade para voltar depois. */
function visitKey({ studioMapId, theme, planImage, title }: StudioTableScene) {
	return studioMapId ?? theme ?? (planImage === undefined ? title : undefined);
}

/** Acima disto, a lista mostra só as portas perto da peça. */
const DOOR_LIST_LIMIT = 4;

export default function StudioTable({
	initialScene,
	resume,
	ref,
	loadPassage,
	showSamples = true,
	onSendScene,
	lesson: lessonPlan,
	story,
	onLeave,
}: {
	/** Finais e segredos da aventura em jogo. */
	story?: AdventureStory;
	onLeave?: () => void;
	lesson?: { id: string; steps: readonly StudioLessonStep[] };
	resume?: StudioTableSnapshot | null;
	ref?: Ref<{ snapshot: () => StudioTableSnapshot }>;
	onSendScene?: (scene: StudioTableScene) => Promise<void>;
	initialScene?: StudioTableScene;
	showSamples?: boolean;
	loadPassage?: (
		from: string,
		id: string,
	) => Promise<{ scene: StudioTableScene; point: WallPoint } | null>;
}) {
	const [scene, setScene] = useState(
		() => resume?.scene ?? initialScene ?? createCryptTable(),
	);
	const lesson = useStudioLesson(lessonPlan, resume?.lessonDone);
	// O guia abre perto de quem joga, e não sobre o mapa inteiro.
	const [guideFocus, setGuideFocus] = useState<WallPoint>();
	const [lessonStart] = useState(() =>
		lesson.open && !resume
			? scene.tokens.find(({ id }) => id === "scout")?.point
			: undefined,
	);
	const [studioLocation, setStudioLocation] = useState(
		resume?.location ?? initialScene,
	);
	const visitedScenes = useRef(new Map(resume?.visitedScenes));
	const visitedProgress = useRef(new Map(resume?.visitedProgress));
	const [arrival, setArrival] = useState<WallPoint>();
	const [crossing, setCrossing] = useState(false);
	const crossingRef = useRef(false);
	const [mode, setMode] = useState<"play" | "build">("play");
	const [view, setView] = useState<"plan" | "three">(resume?.view ?? "three");
	const [lowWalls, setLowWalls] = useState(false);
	const [followTurns, setFollowTurns] = useState(true);
	const [tool, setTool] = useState<Tool>("wall");
	const [start, setStart] = useState<WallPoint | null>(null);
	const [grid, setGrid] = useState(false);
	const [zoom, setZoom] = useState(1);
	const [selected, setSelected] = useState("scout");
	const [notice, setNotice] = useState("");
	const [formula, setFormula] = useState("");
	const [rollError, setRollError] = useState("");
	const [rolls, setRolls] = useState<Roll[]>(resume?.rolls ?? []);
	const [animation, setAnimation] = useState<{
		dice: TrayDie[];
		shownCount: number;
		rolledCount: number;
		seed: number;
		result: Roll;
		additional: Roll[];
		impact?: ResolvedCue;
		before?: StudioEncounter;
		afterReveal?: () => void;
	} | null>(null);
	const [revealedRoll, setRevealedRoll] = useState(0);
	const [sampleCardOpen, setSampleCardOpen] = useState(false);
	const [activeDiscoveryId, setActiveDiscoveryId] = useState<string | null>(
		null,
	);
	const [discoveryResults, setDiscoveryResults] = useState<
		ReadonlyMap<string, StudioDiscoveryResult>
	>(() => resume?.progress.discoveryResults ?? new Map());
	const recordedDiscoveryRoll = useRef(0);
	const table = useRef<HTMLDivElement>(null);
	const [fallen, setFallen] = useState<ReadonlySet<string>>(
		() => resume?.fallen ?? new Set(),
	);
	const [endingId, setEndingId] = useState(resume?.endingId);
	const [endingOpen, setEndingOpen] = useState(false);
	const imported = scene.planImage !== undefined;
	const [sendingScene, setSendingScene] = useState(false);
	const [encounter, setEncounter] = useState<StudioEncounter | null>(
		resume?.progress.encounter ?? null,
	);
	// A cena no começo do combate. Reiniciar volta para ela, e não para a
	// entrada do mapa, para não desfazer a exploração.
	const [encounterStart, setEncounterStart] = useState<StudioTableScene | null>(
		resume?.progress.encounterStart ?? null,
	);
	const [encounterRun, setEncounterRun] = useState(0);
	// PV da Batedora fora de combate. Um encontro começa com o que ela tiver.
	const [heroHp, setHeroHp] = useState(resume?.heroHp ?? HERO_MAX_HP);
	const [groupView, setGroupView] = useState(resume?.groupView ?? false);
	const [explored, setExplored] = useState<{
		sight: unknown;
		memory: TableMemory | null;
	}>({ sight: null, memory: resume?.progress.explored ?? null });
	const [areaEffect, setAreaEffect] = useState<AreaEffect>("arcane");
	const [action, setAction] = useState<StudioCombatAction | null>(null);
	const [target, setTarget] = useState<StudioTarget | null>(null);
	const [impact, setImpact] = useState<
		(ResolvedCue & { started: number }) | null
	>(null);
	const resolvedAttack = useMemo(
		() => impact?.attack && { ...impact.attack, started: impact.started },
		[impact],
	);
	const resolvedArea = useMemo(
		() =>
			impact?.footprint
				? {
						id: `flare-${impact.key}`,
						sceneId: scene.studioMapId ?? "studio",
						tokenIds: impact.tokenIds ?? [],
						footprint: impact.footprint,
						effect: impact.effect,
						startedAt: impact.started,
					}
				: null,
		[impact, scene.studioMapId],
	);
	const impactId = useRef(0);
	const upload = useRef<HTMLInputElement>(null);
	const importVersion = useRef(0);
	const rollId = useRef(Math.max(0, ...rolls.map(({ id }) => id)));
	const token = scene.tokens.find(({ id }) => id === selected);
	const fighting = mode === "play" && encounter?.outcome === "active";
	const { walls, cell, top } = scene;
	const eyes = scene.tokens.find(({ id }) => id === "scout");
	const eyePoint = eyes?.point;
	const eyePath = eyes?.travelPath;
	// Na visão do grupo, a mesa mostra só o que a Batedora vê e o que ela já viu.
	const sight = useMemo(() => {
		if (!groupView || mode !== "play" || !eyePoint) return null;
		const at = (point: WallPoint) => {
			const polygon = tableSight({ walls, cell }, point);
			return {
				polygon,
				outline: sightOutline({ cell, top }, point, polygon),
			};
		};
		// O caminho andado também conta como explorado.
		const walked = (eyePath ?? []).slice(0, -1).map((p) => at(p).outline);
		return { ...at(eyePoint), walked };
	}, [groupView, mode, eyePoint, eyePath, walls, cell, top]);
	if (sight && explored.sight !== sight)
		setExplored({
			sight,
			memory: rememberSight(scene, explored.memory, [
				...sight.walked,
				sight.outline,
			]),
		});
	const remembered = explored.memory?.rects;
	const fog = useMemo(
		() =>
			sight
				? {
						paths: NO_FOG_PATHS,
						exploration: true,
						visible: [sight.outline],
						remembered: remembered ?? [],
					}
				: null,
		[sight, remembered],
	);
	const unseen = useMemo(
		() =>
			new Set(
				sight
					? scene.tokens
							.filter(
								({ id, point }) =>
									id !== "scout" && !pointInPolygon(point, sight.polygon),
							)
							.map(({ id }) => id)
					: [],
			),
		[sight, scene.tokens],
	);
	useImperativeHandle(ref, () => ({
		snapshot: () => ({
			scene,
			location: studioLocation,
			progress: {
				encounter,
				encounterStart,
				discoveryResults,
				explored: explored.memory,
			},
			visitedScenes: visitedScenes.current,
			visitedProgress: visitedProgress.current,
			rolls: animation
				? [animation.result, ...animation.additional, ...rolls]
				: rolls,
			view,
			groupView,
			heroHp,
			lessonDone: lesson.done,
			fallen,
			endingId,
		}),
	}));
	const range = useMemo(
		() =>
			view === "three" &&
			mode === "play" &&
			encounter &&
			!action &&
			!animation &&
			selected === encounter.turnId
				? encounterWalkRange(encounter, scene)
				: null,
		[view, mode, encounter, action, animation, selected, scene],
	);
	const [hoverRoute, setHoverRoute] = useState<{
		range: NonNullable<typeof range>;
		path: WallPoint[];
	} | null>(null);
	const approach = useMemo(
		() =>
			encounter && action && action !== "flare" && target?.tokenId && !animation
				? encounterAttackApproach(encounter, scene, action, target.tokenId)
				: null,
		[encounter, scene, action, target, animation],
	);
	const route =
		approach?.path ??
		(range && hoverRoute?.range === range ? hoverRoute.path : null);
	function previewMove(point: WallPoint | null) {
		const path =
			point &&
			range &&
			!hitTestDoorIcon(scene.walls, point, doorIconRadius(scene.cell))
				? range.pathTo(point)
				: undefined;
		setHoverRoute((previous) => {
			if (!range || !path) return null;
			const last = previous?.path.at(-1);
			const to = path[path.length - 1];
			if (previous?.range === range && last?.x === to.x && last.y === to.y)
				return previous;
			return { range, path };
		});
	}
	const preview = useMemo(
		() =>
			encounter && action && target
				? previewEncounterAction(
						encounter,
						scene,
						action,
						target.point,
						target.tokenId,
					)
				: null,
		[encounter, scene, action, target],
	);
	const previewAreas = useMemo(
		() =>
			preview?.footprint
				? [
						{
							id: "flare-preview",
							points: preview.footprint.points,
							color: AREA_EFFECTS[areaEffect].color,
							preview: true,
						},
					]
				: undefined,
		[preview, areaEffect],
	);
	const cue: StudioBoardCue | null = preview
		? {
				point: preview.target,
				radius: preview.radius,
				footprint: preview.footprint,
				effect: areaEffect,
				kind: preview.valid ? "preview" : "invalid",
			}
		: impact;
	const aimMarkers = useMemo(
		() =>
			encounter && action && !animation
				? encounterAimMarkers(encounter, scene, action)
				: undefined,
		[encounter, action, scene, animation],
	);
	// Um alvo além do alcance que a peça da vez alcança andando neste turno
	// não deve aparecer como inatingível na lista de alvos.
	const approachCosts = useMemo(() => {
		if (!encounter || !action || action === "flare" || !aimMarkers) return;
		const costs = new Map<string, number>();
		for (const [id, mark] of aimMarkers) {
			if (mark !== "outside") continue;
			const reach = encounterAttackApproach(encounter, scene, action, id);
			if (reach) costs.set(id, reach.cost);
		}
		return costs;
	}, [encounter, action, scene, aimMarkers]);
	const attackAim: StudioAttackAim | undefined =
		action &&
		action !== "flare" &&
		encounter?.turnId &&
		preview &&
		target?.tokenId
			? {
					attackerId: encounter.turnId,
					targetId: target.tokenId,
					obstructed: !preview.valid && !approach,
					previewFrom: approach?.destination,
				}
			: undefined;
	const areaTargetIds = useMemo(
		() =>
			action === "flare" && preview?.valid
				? new Set(preview.affected.filter((id) => !unseen.has(id)))
				: undefined,
		[action, preview, unseen],
	);
	const visibleEncounter =
		animation?.before && animation.result.id > revealedRoll
			? animation.before
			: encounter;
	// O tabuleiro só passa ao próximo turno quando a rolagem sai de cena. Antes
	// disso, a câmera largaria o alvo no instante do impacto.
	const boardTurn =
		animation?.impact && animation.before ? animation.before : visibleEncounter;
	const inSight = boardTurn?.actors
		.filter(({ id, hp }) => hp > 0 && !unseen.has(id))
		.map(({ id }) => id);
	function cameraFocus() {
		if (!followTurns || mode !== "play") return;
		if (boardTurn?.turnId && inSight) {
			const seen = scene.tokens
				.filter(({ id }) => !unseen.has(id))
				.map(({ id }) => id)
				.join();
			return {
				key: `${encounterRun}:${boardTurn.round}:${boardTurn.turnId}:${seen}`,
				tokenId: unseen.has(boardTurn.turnId) ? "scout" : boardTurn.turnId,
				frameIds: inSight,
				encounter: `${encounterRun}:${seen}`,
			};
		}
		// Ao explorar no escuro, a câmera só acompanha quem saiu do quadro.
		if (fog && eyePoint)
			return {
				key: `sight:${eyePoint.x}:${eyePoint.y}`,
				tokenId: "scout",
				frameIds: ["scout"],
				encounter: "sight",
			};
	}
	const boardFocus = cameraFocus();
	const ending = story?.endings?.find(({ id }) => id === endingId);
	if (
		story?.endings &&
		!endingId &&
		!animation &&
		!activeDiscoveryId &&
		encounter?.outcome !== "active"
	) {
		const here = visitKey(scene);
		const reached = reachedEnding(
			story,
			adventureFacts(
				[
					...[...visitedScenes.current]
						.filter(([key]) => key !== here)
						.map(([key, visited]) => ({
							scene: visited,
							...visitedProgress.current.get(key),
						})),
					{ scene, encounter, discoveryResults },
				],
				fallen,
			),
		);
		if (reached) {
			setEndingId(reached.id);
			setEndingOpen(true);
		}
	}
	const defeated = visibleEncounter
		? visibleEncounter.actors.filter(({ hp }) => hp === 0).map(({ id }) => id)
		: heroHp === 0
			? ["scout"]
			: undefined;
	const enemyIds = useMemo(
		() =>
			visibleEncounter
				? new Set(
						visibleEncounter.actors
							.filter(({ side }) => side === "enemy")
							.map(({ id }) => id),
					)
				: undefined,
		[visibleEncounter],
	);

	const discoveries = useMemo(
		() =>
			scene.discoveries ??
			(scene.theme
				? [{ ...STUDIO_DISCOVERIES[scene.theme], id: scene.theme }]
				: []),
		[scene.discoveries, scene.theme],
	);
	// Quem conversa pode ter mudado de lugar. A conversa vai junto.
	const spotOf = (entry: (typeof discoveries)[number]) =>
		(entry.spoken && scene.tokens.find(({ id }) => id === entry.id)?.point) ||
		discoveryPoint(entry, scene.cell);
	const atPeace = discoveries.some(
		({ id, label }) =>
			story?.truces?.includes(label) &&
			discoveryResults.get(id)?.outcome === "found",
	);
	const setbackOf = (label: string) =>
		story?.setbacks?.find((entry) => entry.label === label)?.text;
	const discovery = discoveries.find(({ id }) => id === activeDiscoveryId);
	const setback = discovery && setbackOf(discovery.label);
	const discoveryResult = discovery
		? (discoveryResults.get(discovery.id) ?? null)
		: null;
	const canInspect =
		mode === "play" &&
		!action &&
		!animation &&
		token?.id === "scout" &&
		!defeated?.includes("scout");
	const nearbyDiscoveries = canInspect
		? discoveries.flatMap((entry) => {
				const result = discoveryResults.get(entry.id);
				// Quem não achou ainda pode voltar e procurar com calma.
				if (
					result?.outcome === "found" ||
					(result && (entry.trapConsequence || setbackOf(entry.label)))
				)
					return [];
				const point = spotOf(entry);
				return canInspectDiscovery(
					token.point,
					point,
					scene.cell,
					scene.walls,
					entry.reach,
				)
					? [{ entry, point }]
					: [];
			})
		: [];
	const nearDiscovery = nearbyDiscoveries.some(
		({ entry }) => entry.id === activeDiscoveryId,
	);
	const openChests = useMemo(
		() =>
			discoveries.flatMap((entry) =>
				entry.reward && discoveryResults.get(entry.id)?.outcome === "found"
					? [discoveryPoint(entry, scene.cell)]
					: [],
			),
		[discoveries, discoveryResults, scene.cell],
	);

	const seenScene = useMemo(
		() =>
			unseen.size
				? {
						...scene,
						tokens: scene.tokens.filter(({ id }) => !unseen.has(id)),
					}
				: scene,
		[scene, unseen],
	);
	const sceneWithVitals = useMemo(() => {
		if (!visibleEncounter) {
			// Fora de combate, os PV só aparecem quando há o que perder ou curar.
			if (
				heroHp === HERO_MAX_HP &&
				!discoveries.some(({ trapDamage }) => trapDamage)
			)
				return seenScene;
			const vitals = { current: heroHp, max: HERO_MAX_HP, temporary: 0 };
			return {
				...seenScene,
				tokens: seenScene.tokens.map((token) =>
					token.id === "scout" ? { ...token, vitals } : token,
				),
			};
		}
		return {
			...seenScene,
			tokens: seenScene.tokens.map((token) => {
				const actor = visibleEncounter.actors.find(({ id }) => id === token.id);
				return actor
					? {
							...token,
							vitals: { current: actor.hp, max: actor.maxHp, temporary: 0 },
							conditions: actor.conditions?.map(({ id }) => id),
						}
					: token;
			}),
		};
	}, [seenScene, visibleEncounter, heroHp, discoveries]);

	function chooseAction(next: StudioCombatAction | null) {
		setImpact(null);
		setTarget(null);
		setAction(next);
	}

	/** Guarda a cena atual com o combate e as descobertas dela. */
	function rememberVisit() {
		const key = visitKey(scene);
		if (!key) return;
		visitedScenes.current.set(key, scene);
		visitedProgress.current.set(key, {
			encounter,
			encounterStart,
			discoveryResults,
			explored: explored.memory,
		});
	}

	function switchToSample(sample: StudioTableScene) {
		const key = visitKey(sample);
		if (key === visitKey(scene)) return;
		rememberVisit();
		openSample((key && visitedScenes.current.get(key)) || sample);
	}

	function openSample(next: StudioTableScene) {
		finishAnimation();
		importVersion.current++;
		setScene(next);
		const key = visitKey(next);
		const progress = key ? visitedProgress.current.get(key) : undefined;
		setEncounter(progress?.encounter ?? null);
		setEncounterStart(progress?.encounterStart ?? null);
		setExplored({ sight: null, memory: progress?.explored ?? null });
		chooseAction(null);
		setSelected(progress?.encounter?.turnId ?? next.tokens[0]?.id ?? "");
		setArrival(undefined);
		setStart(null);
		setGrid(false);
		setZoom(1);
		setActiveDiscoveryId(null);
		setSampleCardOpen(false);
		setDiscoveryResults(progress?.discoveryResults ?? new Map());
		setMode("play");
		setView(next.theme || next.planImage ? "three" : "plan");
		setNotice("");
	}

	function beginEncounter(start: StudioTableScene) {
		const prepared = start.preparedEnemies;
		finishAnimation();
		setEncounterStart(start);
		setScene(start);
		setEncounterRun((run) => run + 1);
		setEncounter(
			prepared?.length
				? createEncounter(
						{ hero: "scout", enemies: prepared.map(({ id }) => id) },
						new Map(prepared.map((enemy) => [enemy.id, enemy])),
						heroHp,
					)
				: createEncounter(undefined, undefined, heroHp),
		);
		setSelected("scout");
		chooseAction(null);
		setNotice("");
	}

	function startEncounter() {
		if (!scene.tokens.some(({ id }) => id === "scout")) {
			setNotice("Traga a Batedora para esta cena antes de começar.");
			return;
		}
		if (heroHp === 0) {
			setNotice("A Batedora caiu. Descanse antes de começar o encontro.");
			return;
		}
		const prepared = scene.preparedEnemies ?? [];
		const enemies = new Set(prepared.map(({ id }) => id));
		beginEncounter({
			...scene,
			tokens: [
				...scene.tokens
					.filter(({ id }) => !enemies.has(id))
					.map((token) => ({ ...token, travelPath: undefined })),
				...prepared,
			],
		});
	}

	// As peças e as portas voltam ao começo do combate. O que foi construído em
	// Preparar durante a luta continua no mapa.
	function resetEncounter() {
		if (!encounterStart) return startEncounter();
		const tokens = new Map(
			encounterStart.tokens.map((token) => [token.id, token]),
		);
		const walls = new Map(encounterStart.walls.map((wall) => [wall.id, wall]));
		const present = new Set(scene.tokens.map(({ id }) => id));
		beginEncounter({
			...scene,
			tokens: [
				...scene.tokens.map((token) => ({
					...token,
					...tokens.get(token.id),
					figure: token.figure,
				})),
				...encounterStart.tokens.filter(({ id }) => !present.has(id)),
			],
			walls: scene.walls.map((wall) => {
				const before = walls.get(wall.id);
				return before ? { ...wall, isOpen: before.isOpen } : wall;
			}),
		});
	}

	function leaveEncounter() {
		finishAnimation();
		// Os inimigos do mapa gerado só existem em combate. Nos exemplos, saem os
		// que caíram, para não aparecerem de pé.
		const gone = new Set(
			scene.preparedEnemies?.length
				? scene.preparedEnemies.map(({ id }) => id)
				: encounter?.actors
						.filter(({ side, hp }) => side === "enemy" && hp === 0)
						.map(({ id }) => id),
		);
		setScene((current) => ({
			...current,
			tokens: current.tokens.filter(({ id }) => !gone.has(id)),
		}));
		const beaten = fallenEnemies(scene, encounter);
		if (beaten.length) setFallen((current) => new Set([...current, ...beaten]));
		const hero = encounter?.actors.find(({ id }) => id === "scout");
		if (hero) setHeroHp(Math.max(1, hero.hp));
		setEncounter(null);
		setSelected("scout");
		chooseAction(null);
		setNotice("");
	}

	function chooseMode(next: "play" | "build") {
		setMode(next);
		if (next === "build") {
			finishAnimation();
			setView("plan");
			setActiveDiscoveryId(null);
			setSampleCardOpen(false);
			chooseAction(null);
		} else if (encounter?.turnId) setSelected(encounter.turnId);
		setStart(null);
		setNotice("");
	}

	function chooseToken(id: string) {
		const item = scene.tokens.find((entry) => entry.id === id);
		if (action && item) {
			setTarget({ point: item.point, tokenId: id });
			return;
		}
		if (fighting && encounter.turnId !== id) {
			setNotice("Mova o personagem que está no turno.");
			return;
		}
		setSelected(id);
		setNotice("");
	}

	/** Leva a Batedora até onde dá para conversar e já começa a conversa. */
	function touchToken(id: string) {
		const talk =
			mode === "play" &&
			!action &&
			!fighting &&
			!defeated?.includes("scout") &&
			discoveries.find((entry) => entry.spoken && entry.id === id);
		if (!talk || !eyePoint) {
			chooseToken(id);
			return;
		}
		approachDiscovery(talk);
	}

	function approachDiscovery(talk: (typeof discoveries)[number]) {
		if (animation || !eyePoint) return;
		setSelected("scout");
		setNotice("");
		if (discoveryResults.has(talk.id)) {
			setActiveDiscoveryId(talk.id);
			return;
		}
		const spot = spotOf(talk);
		const path = walkNear(scene, eyePoint, spot, talk.reach ?? 1, (point) =>
			canInspectDiscovery(point, spot, scene.cell, scene.walls, talk.reach),
		);
		if (!path) {
			setNotice(CLOSED_WAY);
			return;
		}
		walkAlong("scout", path);
		inspectDiscovery(talk);
	}

	function walkAlong(id: string, path: WallPoint[]) {
		const destination = path.at(-1);
		if (destination && path.length > 1)
			applyMovement(id, destination, path.length > 2 ? path : undefined);
	}

	function moveToken(
		id: string,
		point: WallPoint,
		walkRange = view === "three" ? range : undefined,
	) {
		if (animation && (encounter || animation.afterReveal)) return;
		const item = scene.tokens.find((entry) => entry.id === id);
		if (!item) return;
		if (mode === "play" && defeated?.includes(id)) {
			setNotice(`${item.name} está fora de combate.`);
			return;
		}
		if (fighting) {
			const actor = encounter.actors.find(({ id }) => id === encounter.turnId);
			if (actor?.side === "enemy") {
				setNotice("Use Resolver turno inimigo para avançar.");
				return;
			}
			const move = moveEncounterActor(encounter, scene, id, point, walkRange);
			if (move.reason) {
				setNotice(move.reason);
				return;
			}
			setEncounter(move.state);
			setNotice("");
			applyMovement(id, move.path?.at(-1) ?? point, move.path);
			return;
		}
		const issue = tableMoveIssue(scene, item.point, point);
		setNotice(issue ?? "");
		if (!issue) applyMovement(id, point);
	}

	function applyMovement(
		id: string,
		point: WallPoint,
		travelPath?: WallPoint[],
	) {
		if (id === "scout") lesson.complete("walk");
		setScene((current) => ({
			...current,
			tokens: current.tokens.map((entry) =>
				entry.id === id
					? {
							...entry,
							point,
							travelPath,
							facing:
								facingFromMove(travelPath?.at(-2) ?? entry.point, point) ??
								entry.facing,
						}
					: entry,
			),
		}));
	}

	// Em combate, quem está na vez vai até a porta, gastando o deslocamento, e
	// mexe nela. Fora dele, a porta abre de onde a pessoa estiver.
	function doorAccess(id: string) {
		return fighting ? encounterDoorApproach(encounter, scene, id) : { cost: 0 };
	}

	function flipDoor(id: string) {
		if (animation?.impact) return;
		const access = doorAccess(id);
		if (!access) {
			setNotice(
				encounter?.actors.find(({ id }) => id === encounter.turnId)?.side ===
					"party"
					? "A porta está longe demais para este turno."
					: "Espere a vez do grupo para mexer nas portas.",
			);
			return;
		}
		if ("path" in access && access.path) {
			setEncounter(access.state);
			applyMovement(access.tokenId, access.destination, access.path);
		}
		setScene((current) => ({
			...current,
			walls: current.walls.map((wall) =>
				wall.id === id ? { ...wall, isOpen: !wall.isOpen } : wall,
			),
		}));
		setNotice("");
	}

	// Mesmas regras de crossPassage, mostradas antes do toque.
	function passageReach(passage: StudioTablePassage) {
		if (!token || scene.preparedEnemies?.some(({ id }) => id === token.id))
			return;
		const distance = Math.hypot(
			token.point.x - passage.point.x,
			token.point.y - passage.point.y,
		);
		if (distance > scene.cell * PASSAGE_REACH) {
			const cells = Math.max(2, Math.round(distance / scene.cell));
			return `A ${cells.toLocaleString("pt-BR")} casas`;
		}
		return tableMoveIssue(scene, token.point, passage.point)
			? "Bloqueada"
			: "Ao alcance";
	}

	function flipLight(id: string) {
		const light = scene.lights?.find((entry) => entry.id === id);
		if (!light || !eyePoint || animation) return;
		const reach = (point: WallPoint) =>
			Math.hypot(point.x - light.x, point.y - light.y) <=
			scene.cell * LIGHT_REACH;
		if (!reach(eyePoint)) {
			const path =
				!fighting && walkNear(scene, eyePoint, light, LIGHT_REACH, reach);
			if (!path) {
				setNotice(
					fighting ? "Aproxime a Batedora da luz para mexer nela." : CLOSED_WAY,
				);
				return;
			}
			walkAlong("scout", path);
		}
		setNotice("");
		setScene((current) => ({
			...current,
			lights: current.lights?.map((entry) =>
				entry.id === id
					? { ...entry, level: entry.level === "dark" ? "bright" : "dark" }
					: entry,
			),
		}));
	}

	async function crossPassage(passage: StudioTablePassage) {
		if (!loadPassage || !scene.studioMapId || crossingRef.current || animation)
			return;
		if (!token) {
			setNotice("Selecione um token para atravessar.");
			return;
		}
		if (scene.preparedEnemies?.some(({ id }) => id === token.id)) {
			setNotice("Selecione a Batedora para atravessar a passagem.");
			return;
		}

		if (
			Math.hypot(
				token.point.x - passage.point.x,
				token.point.y - passage.point.y,
			) >
			scene.cell * PASSAGE_REACH
		) {
			const path =
				!fighting &&
				walkNear(
					scene,
					token.point,
					passage.point,
					PASSAGE_REACH,
					(point) =>
						Math.hypot(point.x - passage.point.x, point.y - passage.point.y) <=
							scene.cell * PASSAGE_REACH &&
						!tableMoveIssue(scene, point, passage.point),
				);
			if (path) {
				walkAlong(token.id, path);
				setNotice(`${token.name} chegou. Toque de novo para atravessar.`);
			} else
				setNotice(
					fighting
						? "Aproxime o token da passagem para atravessar."
						: CLOSED_WAY,
				);
			return;
		}
		if (tableMoveIssue(scene, token.point, passage.point)) {
			setNotice("Há uma parede ou porta fechada entre o token e a passagem.");
			return;
		}

		crossingRef.current = true;
		setCrossing(true);
		try {
			const connection = await loadPassage(scene.studioMapId, passage.id);
			const mapId = connection?.scene.studioMapId;
			if (!connection || !mapId || mapId === scene.studioMapId) {
				setNotice("O mapa ligado a esta passagem não está disponível.");
				return;
			}
			const { scene: prepared, point } = connection;
			const visited = visitedScenes.current.get(mapId);
			const arrived: StudioTableScene = {
				...(visited ?? prepared),
				passages: prepared.passages,
				tokens: [
					...(visited ?? prepared).tokens.filter(({ id }) => id !== token.id),
					{ ...token, point, travelPath: undefined },
				],
			};
			visitedScenes.current.set(scene.studioMapId, {
				...scene,
				tokens: scene.tokens.filter(({ id }) => id !== token.id),
			});
			visitedProgress.current.set(scene.studioMapId, {
				encounter,
				encounterStart,
				discoveryResults,
				explored: explored.memory,
			});
			const progress = visitedProgress.current.get(mapId);
			setEncounter(progress?.encounter ?? null);
			setEncounterStart(progress?.encounterStart ?? null);
			setExplored({ sight: null, memory: progress?.explored ?? null });
			setDiscoveryResults(progress?.discoveryResults ?? new Map());
			setActiveDiscoveryId(null);
			setSampleCardOpen(false);
			chooseAction(null);
			setArrival(point);
			setGuideFocus(undefined);
			setScene(arrived);
			setStudioLocation(arrived);
			lesson.complete(`passage:${passage.id}`);
			setNotice(`${token.name} chegou: ${arrived.title}.`);
		} catch {
			setNotice(
				"Não foi possível abrir o destino. Tente atravessar novamente.",
			);
		} finally {
			crossingRef.current = false;
			setCrossing(false);
		}
	}

	function returnToStudioMap() {
		if (!studioLocation?.studioMapId || scene.studioMapId) return;
		openSample(
			visitedScenes.current.get(studioLocation.studioMapId) ?? studioLocation,
		);
	}

	function mapPoint(point: WallPoint) {
		if (mode === "play") {
			if (action) {
				setTarget({ point });
				return;
			}
			const opening = hitTestDoorIcon(
				scene.walls,
				point,
				doorIconRadius(scene.cell),
			);
			if (opening) flipDoor(opening.id);
			else if (token && !fighting && !animation) {
				const path = walkToPoint(scene, token.point, point);
				setNotice(path ? "" : CLOSED_WAY);
				if (path) walkAlong(token.id, path);
			} else moveToken(selected, point);
			return;
		}
		if (tool === "erase") {
			const id = hitTestWall(scene.walls, point, Math.max(8, scene.cell / 2));
			if (id)
				setScene((current) => ({
					...current,
					walls: current.walls.filter((wall) => wall.id !== id),
				}));
			setNotice(id ? "Segmento removido." : "Toque em uma parede ou porta.");
			return;
		}
		if (!start) {
			setStart(point);
			setNotice("Marque a outra extremidade.");
			return;
		}
		if (Math.hypot(point.x - start.x, point.y - start.y) < 5) {
			setNotice("Marque um ponto mais distante.");
			return;
		}
		const wall = tableWall(crypto.randomUUID(), tool, start, point);
		setScene((current) => ({ ...current, walls: [...current.walls, wall] }));
		setStart(null);
		setNotice(tool === "wall" ? "Parede adicionada." : "Porta adicionada.");
	}

	function addToken() {
		const number = scene.tokens.length + 1;
		const id = crypto.randomUUID();
		const anchor = token?.point ??
			scene.tokens[0]?.point ?? {
				x: scene.width / 2,
				y: (scene.top + scene.bottom) / 2,
			};
		const candidate = { x: anchor.x - scene.cell, y: anchor.y };
		const point = tableMoveIssue(scene, anchor, candidate) ? anchor : candidate;
		setScene((current) => ({
			...current,
			tokens: [...current.tokens, { id, name: `Explorador ${number}`, point }],
		}));
		chooseToken(id);
	}

	const revealImpact = useCallback((cue: ResolvedCue) => {
		const started = performance.now();
		setImpact((current) =>
			current?.key === cue.key ? current : { ...cue, started },
		);
		if (cue.attack) {
			window.setTimeout(() => {
				setImpact((current) => (current?.key === cue.key ? null : current));
			}, VTT_ATTACK_RESULT_MS);
		}
	}, []);

	const recordRolls = useCallback((result: Roll, additional: Roll[]) => {
		setRolls((current) =>
			current.some(({ id }) => id === result.id)
				? current
				: [result, ...additional, ...current]
						.sort((a, b) => b.id - a.id)
						.slice(0, 8),
		);
	}, []);

	const recordAnimation = useCallback(() => {
		if (!animation) return;
		const result = animation.result;
		setRevealedRoll(result.id);
		recordRolls(result, animation.additional);
		if (animation.impact) revealImpact(animation.impact);
		if (animation.afterReveal && recordedDiscoveryRoll.current !== result.id) {
			recordedDiscoveryRoll.current = result.id;
			animation.afterReveal();
		}
	}, [animation, revealImpact, recordRolls]);

	const finishAnimation = useCallback(() => {
		recordAnimation();
		setAnimation(null);
	}, [recordAnimation]);

	function showRoll(
		value: ReturnType<typeof rollStudioDice>,
		options: {
			additional?: Omit<Roll, "id">[];
			impact?: ResolvedCue;
			label?: string;
			afterReveal?: () => void;
		} = {},
	) {
		const result = { ...value, id: ++rollId.current, label: options.label };
		const additional = (options.additional ?? []).map((entry) => ({
			...entry,
			id: ++rollId.current,
		}));
		const tray = studioDiceForTray(result);
		if (
			!animation &&
			tray.dice.length > 0 &&
			!matchMedia("(prefers-reduced-motion: reduce)").matches
		) {
			const seed = crypto.getRandomValues(new Uint32Array(1))[0];
			setAnimation({
				...tray,
				seed,
				result,
				additional,
				impact: options.impact,
				before: options.impact ? (encounter ?? undefined) : undefined,
				afterReveal: options.afterReveal,
			});
		} else {
			recordRolls(result, additional);
			if (options.impact) revealImpact(options.impact);
			options.afterReveal?.();
		}
	}

	function roll(value: string) {
		if (animation) return;
		try {
			setRollError("");
			showRoll(rollStudioDice(value));
		} catch (error) {
			setRollError(
				error instanceof Error
					? error.message
					: "Não foi possível rolar os dados.",
			);
		}
	}

	function revealDiscovery(id: string, next: StudioDiscoveryResult) {
		const entry = discoveries.find((candidate) => candidate.id === id);
		setDiscoveryResults((current) => new Map(current).set(id, next));
		if (entry) lesson.complete(`discovery:${entry.label}`);
		if (entry && next.outcome === "found")
			setScene((current) => revealDoors(current, story, entry.label));
		const trap = next.outcome === "missed" && entry?.trapConsequence;
		setActiveDiscoveryId(id);
		setNotice("");
		if (!trap || !entry?.trapDamage) return;
		const { trapDamage } = entry;
		if (encounter)
			setEncounter(
				(current) =>
					current && damageEncounterActor(current, "scout", trapDamage),
			);
		else setHeroHp((current) => Math.max(0, current - trapDamage));
	}

	function inspectDiscovery(entry: (typeof discoveries)[number]) {
		setSampleCardOpen(false);
		if (opensFreely(entry)) {
			revealDiscovery(entry.id, { outcome: "found", total: 0 });
			return;
		}
		setActiveDiscoveryId(entry.id);
	}

	function searchSlowly() {
		if (discovery && discoveryResult?.outcome === "missed" && !setback)
			revealDiscovery(discovery.id, {
				...discoveryResult,
				outcome: "found",
				slow: true,
			});
	}

	function submitDiscovery(total: number) {
		if (!discovery || !nearDiscovery || discoveryResult) return;
		const next = resolveDiscovery(discovery, discoveryResult, total);
		if (next) revealDiscovery(discovery.id, next);
	}

	function rollDiscovery() {
		if (!discovery || !nearDiscovery || discoveryResult) return;
		const result = rollStudioDice(`1d20+${discovery.modifier}`);
		const next = resolveDiscovery(discovery, discoveryResult, result.total);
		if (!next) return;
		setActiveDiscoveryId(null);
		showRoll(result, {
			label: `Batedora · ${discovery.skill}`,
			afterReveal: () => revealDiscovery(discovery.id, next),
		});
	}

	function presentImpact(
		result: StudioCombatResult | null,
		hidden: ReadonlySet<string> = unseen,
	) {
		chooseAction(null);
		if (!result) return;
		const strike = result.action !== "flare" ? result.damage[0] : undefined;
		const impact: ResolvedCue = {
			point: result.target,
			radius: result.radius,
			footprint: result.footprint,
			effect: result.action === "flare" ? areaEffect : undefined,
			tokenIds: result.targetIds.filter((id) => !hidden.has(id)),
			kind: result.action,
			key: ++impactId.current,
			...(strike && {
				attack: {
					attackerId: result.actorId,
					targetId: strike.targetId,
					...(result.action === "bolt" && { projectile: "spell" as const }),
					outcome:
						result.rolls[0]?.values[0] === 20
							? "critical"
							: strike.amount > 0
								? "hit"
								: "miss",
				},
			}),
		};
		const [first, ...rest] = result.rolls;
		if (!first) return revealImpact(impact);
		const name = (id: string) =>
			hidden.has(id)
				? "Inimigo oculto"
				: (scene.tokens.find((token) => token.id === id)?.name ?? "Combate");
		const label = `${name(result.actorId)} · ${ENCOUNTER_ACTIONS[result.action].label}`;
		// As resistências e o dano acompanham a revelação do lançamento principal.
		showRoll(first, {
			impact,
			label,
			// A resistência de quem está fora de vista não entra no histórico.
			additional: rest.flatMap((entry, index) => {
				if (result.action !== "flare")
					return [{ ...entry, label: `${name(result.actorId)} · Dano` }];
				const id = result.targetIds[index];
				return hidden.has(id)
					? []
					: [
							{
								...entry,
								label: `${name(id)} · Resistência CD ${ENCOUNTER_ACTIONS.flare.saveDC}`,
							},
						];
			}),
		});
	}

	function confirmAttack() {
		if (animation || !encounter || !action || !target || !preview?.valid)
			return;
		const resolved = resolveEncounterAction(
			encounter,
			scene,
			action,
			target.point,
			target.tokenId,
			rollStudioDice,
			areaEffect,
		);
		const { lastAction } = resolved.state;
		setEncounter(
			resolved.result && lastAction
				? {
						...resolved.state,
						lastAction: { ...lastAction, concealed: unseen },
					}
				: resolved.state,
		);
		setNotice(resolved.reason ?? "");
		if (resolved.result) presentImpact(resolved.result);
	}

	function catchBreath() {
		if (animation || !encounter || !canTakeSecondWind(encounter)) return;
		const result = rollStudioDice(SECOND_WIND);
		chooseAction(null);
		showRoll(result, {
			label: "Batedora · Retomar fôlego",
			afterReveal: () =>
				setEncounter(
					(current) => current && takeSecondWind(current, result.total),
				),
		});
	}

	function rest() {
		setHeroHp(HERO_MAX_HP);
		setNotice("A Batedora descansou e recuperou todos os PV.");
	}

	function nextCombatTurn() {
		if (animation || !encounter) return;
		const current = encounter.actors.find(({ id }) => id === encounter.turnId);
		if (current?.side === "enemy") {
			const turn = runEnemyTurn(encounter, scene);
			setEncounter(turn.state);
			if (turn.movement)
				applyMovement(
					turn.movement.tokenId,
					turn.movement.point,
					turn.movement.path,
				);
			// Quem sai das sombras para atacar é visto no golpe.
			const arrivedAt = turn.movement?.point;
			const hidden =
				arrivedAt && sight && pointInPolygon(arrivedAt, sight.polygon)
					? new Set([...unseen].filter((id) => id !== current.id))
					: unseen;
			presentImpact(turn.result, hidden);
			setNotice(
				turn.reason && unseen.has(current.id)
					? "Um inimigo fora de vista encerrou o turno."
					: (turn.reason ?? ""),
			);
			if (turn.state.turnId) setSelected(turn.state.turnId);
		} else {
			const next = advanceEncounter(encounter);
			setEncounter(next);
			chooseAction(null);
			if (next.turnId) setSelected(next.turnId);
		}
	}

	function activatePlan(next: ReturnType<typeof createImportedTable>) {
		rememberVisit();
		setEncounter(null);
		setEncounterStart(null);
		setExplored({ sight: null, memory: null });
		setScene(next);
		setArrival(undefined);
		setZoom(1);
		setSelected("scout");
		setActiveDiscoveryId(null);
		setSampleCardOpen(false);
		chooseMode("build");
		setDiscoveryResults(new Map());
		setNotice("Planta carregada. Marque uma parede ou porta para começar.");
	}

	async function openInCampaign() {
		if (!onSendScene || sendingScene) return;
		setSendingScene(true);
		try {
			await onSendScene(scene);
		} catch {
			setNotice("Não foi possível preparar a cena para a campanha.");
			setSendingScene(false);
		}
	}

	async function importMap(event: ChangeEvent<HTMLInputElement>) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = "";
		if (!file) return;
		const version = ++importVersion.current;
		if (
			!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
			file.size > 12 * 1024 * 1024
		) {
			setNotice("Escolha um JPG, PNG ou WebP de até 12 MB.");
			return;
		}
		setNotice("Abrindo a planta…");
		try {
			const url = await readMap(file);
			const image = new Image();
			image.src = url;
			await image.decode();
			if (version !== importVersion.current) return;
			const aspect = image.naturalWidth / image.naturalHeight;
			if (
				aspect < 0.15 ||
				aspect > 7 ||
				Math.max(image.naturalWidth, image.naturalHeight) > 8192
			) {
				setNotice(
					"Escolha uma planta de até 8.192 pixels por lado, com proporção entre 1:7 e 7:1.",
				);
				return;
			}
			activatePlan(
				createImportedTable(
					url,
					file.name,
					image.naturalWidth,
					image.naturalHeight,
				),
			);
		} catch {
			if (version === importVersion.current)
				setNotice("Não foi possível abrir a imagem.");
		}
	}

	const openings = scene.walls
		.filter(isOpenable)
		.map((door, index) => ({ door, number: index + 1 }))
		.filter(
			({ door }) =>
				!sight ||
				!explored.memory ||
				doorRevealed(
					{ ...door, y1: door.y1 - top, y2: door.y2 - top },
					explored.memory.grid,
				),
		);
	const listedOpenings =
		openings.length > DOOR_LIST_LIMIT
			? openings.filter(
					({ door }) =>
						token && doorWithinReach(door, [token.point], scene.cell, 3),
				)
			: openings;
	const passages = mode === "play" && loadPassage && scene.passages;
	// Uma luz que o grupo alcança aparece no mapa, se nada mais pede atenção ali.
	const nearbySwitches = canInspect
		? (scene.lightSwitches ?? []).flatMap(({ id, label }) => {
				const light = scene.lights?.find((entry) => entry.id === id);
				const within = (point: WallPoint, cells: number) =>
					light &&
					Math.hypot(point.x - light.x, point.y - light.y) <=
						scene.cell * cells;
				return light &&
					within(token.point, LIGHT_REACH) &&
					!nearbyDiscoveries.some(({ point }) => within(point, 1))
					? [
							{
								id,
								point: { x: light.x, y: light.y },
								label: `${light.level === "dark" ? "Acender" : "Apagar"} ${label}`,
								onInspect: () => flipLight(id),
							},
						]
					: [];
			})
		: [];
	const markers: StudioDiscoveryMarker[] = [
		...nearbyDiscoveries.map(
			({ entry, point }): StudioDiscoveryMarker => ({
				id: entry.id,
				point,
				label: entry.spoken
					? entry.label
					: opensFreely(entry)
						? `Abrir ${entry.label}`
						: scene.theme && !scene.discoveries
							? "Inspecionar"
							: `Inspecionar ${entry.label}`,
				onInspect: () => inspectDiscovery(entry),
			}),
		),
		...(passages
			? passages
					.filter(
						({ point }) =>
							token &&
							Math.hypot(token.point.x - point.x, token.point.y - point.y) <=
								scene.cell * PASSAGE_REACH,
					)
					.map((passage) => ({
						...passage,
						onInspect: () => void crossPassage(passage),
					}))
			: []),
		...nearbySwitches,
	];
	// O guia aponta o próprio lugar no mapa, e tocar nele já faz o passo.
	const goal =
		mode === "play" && lesson.open && !fighting && !activeDiscoveryId
			? lesson.step?.goal
			: undefined;
	const goalLabel =
		goal?.kind === "discovery"
			? goal.label
			: scene.passages?.find(
					({ id }) => goal?.kind === "passage" && id === goal.id,
				)?.label;
	if (goal?.kind === "walk") {
		const point = discoveryPoint({ at: goal.at }, scene.cell);
		markers.push({
			id: "guia",
			point,
			label: "Ande até aqui",
			onInspect: () => mapPoint(point),
		});
	} else if (goal?.kind === "discovery") {
		const entry = discoveries.find(({ label }) => label === goal.label);
		if (entry && !markers.some(({ id }) => id === entry.id))
			markers.push({
				id: "guia",
				point: spotOf(entry),
				label: entry.label,
				onInspect: () => approachDiscovery(entry),
			});
	} else if (goal?.kind === "passage") {
		const passage = scene.passages?.find(({ id }) => id === goal.id);
		if (passage && !markers.some(({ id }) => id === passage.id))
			markers.push({
				id: "guia",
				point: passage.point,
				label: passage.label,
				onInspect: () => void crossPassage(passage),
			});
	}

	const guideTarget = goal
		? markers.find(({ id, label }) => id === "guia" || label === goalLabel)
				?.point
		: undefined;

	const focusArrivalHeading = useCallback(
		(heading: HTMLHeadingElement | null) => {
			if (arrival) heading?.focus({ preventScroll: true });
		},
		[arrival],
	);

	return (
		<>
			{crossing && (
				<output className="text-sm text-muted-foreground">
					Abrindo o destino…
				</output>
			)}
			{/* biome-ignore lint/a11y/noStaticElementInteractions: Só ouve o Esc dos controles de dentro. */}
			<div
				inert={crossing}
				ref={table}
				tabIndex={-1}
				// Esc larga a mira sem fechar a partida.
				onKeyDown={(event) => {
					if (event.key !== "Escape" || !action) return;
					event.stopPropagation();
					chooseAction(null);
				}}
				data-encounter={Boolean(visibleEncounter && mode === "play")}
				data-fighting={fighting || undefined}
				className="studio-table-session relative grid min-h-0 items-start gap-4 overflow-y-auto overscroll-contain px-0.5 pb-0.5 lg:grid-cols-[minmax(0,1fr)_17.5rem]"
			>
				<section aria-label="Editor e tabuleiro" className="min-w-0 space-y-3">
					{showSamples && (
						<fieldset
							ref={revealPressedScene}
							aria-label="Cenas de teste"
							className="studio-table-samples -mx-0.5 flex min-w-0 snap-x gap-2 overflow-x-auto px-0.5 [scrollbar-width:none] *:shrink-0 [&::-webkit-scrollbar]:hidden *:snap-start sm:flex-wrap sm:overflow-visible"
						>
							<Button
								type="button"
								size="touch"
								variant={scene.theme === "crypt" ? "secondary" : "ghost"}
								aria-pressed={scene.theme === "crypt"}
								onClick={(event) => {
									revealTappedScene(event.currentTarget);
									switchToSample(createCryptTable());
								}}
							>
								Cripta de Salmoura
							</Button>
							<Button
								type="button"
								size="touch"
								variant={scene.theme === "tavern" ? "secondary" : "ghost"}
								aria-pressed={scene.theme === "tavern"}
								onClick={(event) => {
									revealTappedScene(event.currentTarget);
									switchToSample(createTavernTable());
								}}
							>
								Estalagem da Lanterna Baixa
							</Button>
							<Button
								type="button"
								size="touch"
								variant={!imported && !scene.theme ? "secondary" : "ghost"}
								aria-pressed={!imported && !scene.theme}
								onClick={(event) => {
									revealTappedScene(event.currentTarget);
									switchToSample(createTowerTable());
								}}
							>
								Torre da Tocha
							</Button>
							{studioLocation?.studioMapId && (
								<Button
									type="button"
									size="touch"
									className="max-w-full"
									variant={scene.studioMapId ? "secondary" : "ghost"}
									aria-pressed={Boolean(scene.studioMapId)}
									title={studioLocation.title}
									onClick={(event) => {
										revealTappedScene(event.currentTarget);
										returnToStudioMap();
									}}
								>
									<span className="truncate">{studioLocation.title}</span>
								</Button>
							)}
						</fieldset>
					)}
					<div className="flex items-center gap-2 overflow-x-auto rounded-xl border border-border/70 bg-card p-2 [scrollbar-width:none] *:shrink-0 [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible">
						<fieldset
							aria-label="Modo da mesa"
							className="flex min-w-0 gap-1 *:shrink-0 sm:flex-wrap"
						>
							<Button
								type="button"
								size="touch"
								variant={mode === "play" ? "secondary" : "ghost"}
								aria-pressed={mode === "play"}
								onClick={() => chooseMode("play")}
							>
								<Swords /> Jogar
							</Button>
							<Button
								type="button"
								size="touch"
								variant={mode === "build" ? "secondary" : "ghost"}
								aria-pressed={mode === "build"}
								onClick={() => chooseMode("build")}
							>
								<Layers3 /> Preparar
							</Button>
						</fieldset>
						<fieldset
							aria-label="Vista do mapa"
							className="flex min-w-0 gap-1 *:shrink-0 sm:ml-auto sm:flex-wrap"
						>
							<Button
								type="button"
								size="touch"
								variant={view === "plan" ? "secondary" : "ghost"}
								aria-pressed={view === "plan"}
								onClick={() => setView("plan")}
							>
								<Grid2X2 /> Planta
							</Button>
							<Button
								type="button"
								size="touch"
								variant={view === "three" ? "secondary" : "ghost"}
								aria-pressed={view === "three"}
								onClick={() => {
									setView("three");
									setStart(null);
									setNotice("");
								}}
							>
								<Box /> Vista 3D
							</Button>
							{mode === "play" && eyes && (
								<Button
									type="button"
									size="touch"
									variant={groupView ? "secondary" : "ghost"}
									aria-pressed={groupView}
									onClick={() => {
										setGroupView((enabled) => !enabled);
										setTarget(null);
									}}
								>
									<Eye /> Visão do grupo
								</Button>
							)}
							{view === "three" && (
								<Button
									type="button"
									size="touch"
									variant={lowWalls ? "secondary" : "ghost"}
									aria-pressed={lowWalls}
									onClick={() => setLowWalls((previous) => !previous)}
								>
									Paredes baixas
								</Button>
							)}
							{view === "three" &&
								mode === "play" &&
								visibleEncounter?.turnId && (
									<Button
										type="button"
										size="touch"
										variant={followTurns ? "secondary" : "ghost"}
										aria-pressed={followTurns}
										onClick={() => setFollowTurns((enabled) => !enabled)}
									>
										Seguir turnos
									</Button>
								)}
							{view === "plan" && (
								<>
									<Button
										type="button"
										size="icon-touch"
										variant="ghost"
										aria-label="Afastar a planta"
										disabled={zoom <= 1}
										onClick={() =>
											setZoom((current) => Math.max(1, current - 0.5))
										}
									>
										<Minus />
									</Button>
									<Button
										type="button"
										size="icon-touch"
										variant="ghost"
										aria-label="Aproximar a planta"
										disabled={zoom >= 2}
										onClick={() =>
											setZoom((current) => Math.min(2, current + 0.5))
										}
									>
										<Plus />
									</Button>
								</>
							)}
						</fieldset>
						<VTTAmbienceControl
							combatEffects={view === "three"}
							liveScene={{
								id: scene.studioMapId ?? scene.title,
								name: scene.title,
								ambiencePreset: scene.ambiencePreset,
								combatAmbiencePreset: "tension",
								combatActive: encounter?.outcome === "active",
							}}
						/>
					</div>

					{mode === "play" && (
						<StudioLessonCard
							lesson={lesson}
							onShow={
								view === "three" && guideTarget
									? () =>
											// Um desvio mínimo faz a câmera voltar mesmo ao repetir o toque.
											setGuideFocus((current) => ({
												x:
													guideTarget.x +
													(current?.x === guideTarget.x ? 0.01 : 0),
												y: guideTarget.y,
											}))
									: undefined
							}
						/>
					)}

					<header className="studio-table-heading flex flex-wrap items-end justify-between gap-2 px-0.5">
						<div className="min-w-0">
							<h3
								ref={focusArrivalHeading}
								tabIndex={-1}
								className="break-words font-display text-lg font-semibold text-foreground"
							>
								{scene.title}
							</h3>
							<p className="text-xs text-muted-foreground">
								{imported && !scene.studioMapId
									? "Planta importada neste navegador"
									: scene.description}
							</p>
						</div>
						{onSendScene && (
							<Button
								type="button"
								size="touch"
								variant="outline"
								disabled={sendingScene}
								onClick={() => void openInCampaign()}
							>
								{sendingScene ? "Preparando cena…" : "Usar na campanha"}
							</Button>
						)}
						{mode === "build" && (
							<div className="flex flex-wrap gap-1.5">
								<input
									type="file"
									ref={upload}
									accept="image/png,image/jpeg,image/webp"
									className="hidden"
									onChange={(event) => void importMap(event)}
								/>
								<Button
									type="button"
									size="touch"
									variant="outline"
									onClick={() => upload.current?.click()}
								>
									<FileUp /> Importar planta
								</Button>
							</div>
						)}
					</header>

					{mode === "build" && view === "plan" && (
						<div className="flex flex-wrap items-center gap-1.5">
							{tools.map(({ id, Icon, label }) => (
								<Button
									key={id}
									type="button"
									size="touch"
									variant={id === tool ? "secondary" : "ghost"}
									aria-pressed={id === tool}
									onClick={() => {
										setTool(id);
										setStart(null);
										setNotice("");
									}}
								>
									<Icon /> {label}
								</Button>
							))}
							<Button
								type="button"
								size="touch"
								variant="ghost"
								aria-pressed={grid}
								onClick={() => setGrid(!grid)}
							>
								<Grid2X2 /> Grade
							</Button>
							{grid && !scene.theme && (
								<>
									<Button
										type="button"
										size="touch"
										variant="outline"
										aria-label="Reduzir tamanho da grade"
										onClick={() =>
											setScene((current) => ({
												...current,
												cell: Math.max(8, current.cell - 2),
											}))
										}
									>
										−
									</Button>
									<Button
										type="button"
										size="touch"
										variant="outline"
										aria-label="Aumentar tamanho da grade"
										onClick={() =>
											setScene((current) => ({
												...current,
												cell: Math.min(current.width / 2, current.cell + 2),
											}))
										}
									>
										+
									</Button>
								</>
							)}
						</div>
					)}

					<div className="studio-table-stage relative">
						{visibleEncounter?.outcome === "active" && (
							// O painel já anuncia a rodada a leitores de tela.
							<p
								key={visibleEncounter.round}
								aria-hidden="true"
								className="studio-round-call pointer-events-none absolute inset-x-0 top-[18%] z-20 text-center text-3xl font-semibold tracking-tight text-foreground sm:text-5xl"
							>
								Rodada {visibleEncounter.round}
							</p>
						)}
						{notice && (
							// Fica sobre o mapa: abaixo dele, o aviso passa da dobra. Nas telas
							// empilhadas, quem toca na lista não vê o mapa: fica preso à janela.
							<output
								key={notice}
								onAnimationEnd={() => setNotice("")}
								className="studio-table-notice pointer-events-none absolute max-lg:fixed max-lg:top-auto max-lg:bottom-6 inset-x-3 top-3 z-20 mx-auto w-fit max-w-md rounded-xl border border-border/70 bg-card-elevated/95 px-4 py-2 text-center text-sm shadow-lg backdrop-blur-md"
							>
								{notice}
							</output>
						)}
						{view === "plan" ? (
							<StudioTableBoard
								scene={seenScene}
								fog={fog}
								knownDoors={
									fog ? new Set(openings.map(({ door }) => door.id)) : undefined
								}
								tool={mode === "build" ? tool : null}
								selected={selected}
								marker={start}
								grid={grid}
								targeting={Boolean(action)}
								attackAim={attackAim}
								areaTargetIds={areaTargetIds}
								cue={cue}
								defeated={defeated}
								enemyIds={enemyIds}
								markers={markers}
								zoom={zoom}
								onMapPoint={mapPoint}
								onDoor={flipDoor}
								onToken={touchToken}
								onMove={moveToken}
							/>
						) : (
							<Suspense
								fallback={
									<output className="grid min-h-48 place-items-center text-muted-foreground">
										Preparando a vista 3D…
									</output>
								}
							>
								<StudioTable3D
									className="max-h-[var(--studio-combat-height,40rem)] lg:h-[clamp(15rem,62dvh,40rem)]"
									key={scene.studioMapId}
									initialFocus={guideFocus ?? arrival ?? lessonStart}
									onReturnToPlan={() => setView("plan")}
									showCameraControls
									scene={sceneWithVitals}
									fog={fog}
									turnTokenId={boardTurn?.turnId}
									focusTurn={boardFocus}
									lowWalls={lowWalls}
									aimMarkers={
										action === "flare" && target ? undefined : aimMarkers
									}
									attackAim={attackAim}
									attackFeedback={resolvedAttack}
									areaTargetIds={areaTargetIds}
									lights={scene.lights}
									ambientLight={scene.ambientLight}
									selected={selected}
									areas={previewAreas}
									areaImpact={resolvedArea}
									cue={preview && !preview.footprint ? cue : null}
									defeated={defeated}
									enemyIds={enemyIds}
									discoveries={markers}
									openChests={openChests}
									discoveryOpen={Boolean(
										scene.theme &&
											discoveryResults.get(scene.theme)?.outcome === "found",
									)}
									moveRange={range}
									movePreview={
										route
											? {
													from: route[0],
													to: route[route.length - 1],
													path: route,
													blocked: false,
												}
											: null
									}
									onHover={range ? previewMove : undefined}
									onPoint={mapPoint}
									pickOpenings={mode === "play" && !action}
									onToken={touchToken}
								/>
							</Suspense>
						)}
					</div>

					<div className="min-h-6 px-0.5 text-sm text-muted-foreground">
						{range ? (
							<p>Toque dentro do contorno para mover a miniatura.</p>
						) : view === "three" ? (
							<p>
								Toque no chão para andar. Arraste para girar.{" "}
								{/* Em tela de toque não há roda do mouse para citar. */}
								<span className="[@media(pointer:coarse)]:hidden">
									Aproxime com a roda do mouse ou a pinça.
								</span>
								<span className="hidden [@media(pointer:coarse)]:inline">
									Aproxime com a pinça.
								</span>
							</p>
						) : mode === "build" ? (
							<p>
								{tool === "erase"
									? "Toque em um segmento para removê-lo."
									: "Marque duas extremidades na planta."}
							</p>
						) : (
							<p>
								Arraste o token ou toque no destino.{" "}
								{/* As setas só servem para quem tem teclado. */}
								<span className="[@media(pointer:coarse)]:hidden">
									Use as setas com o token em foco.
								</span>
							</p>
						)}
					</div>
				</section>

				<aside
					aria-label="Ações e histórico"
					className="min-w-0 space-y-4 rounded-xl border border-border/70 bg-card p-3 sm:p-4"
				>
					{(scene.theme || Boolean(scene.preparedEnemies?.length)) &&
						mode === "play" &&
						(visibleEncounter ? (
							<StudioEncounterPanel
								effect={areaEffect}
								onEffect={setAreaEffect}
								aimMarkers={aimMarkers}
								approachCosts={approachCosts}
								scene={scene}
								unseen={unseen}
								encounter={visibleEncounter}
								action={action}
								busy={Boolean(animation)}
								preview={preview}
								target={target}
								approach={
									approach && {
										cost: approach.cost,
										onMove: () =>
											moveToken(
												approach.tokenId,
												approach.destination,
												approach.range,
											),
									}
								}
								onTarget={chooseToken}
								onAction={chooseAction}
								onAdvance={nextCombatTurn}
								onOpenDoor={flipDoor}
								onConfirm={confirmAttack}
								onReset={resetEncounter}
								onLeave={leaveEncounter}
								onRest={
									canTakeSecondWind(visibleEncounter) ? catchBreath : undefined
								}
								doorCost={(id) => doorAccess(id)?.cost}
							/>
						) : atPeace ? null : (
							<Button
								type="button"
								size="touch"
								className="w-full"
								disabled={heroHp === 0}
								onClick={startEncounter}
							>
								{showSamples && scene.preparedEnemies?.length
									? "Testar encontro gerado"
									: "Iniciar encontro"}
							</Button>
						))}
					{!visibleEncounter && mode === "play" && heroHp < HERO_MAX_HP && (
						<section
							aria-label="Estado da Batedora"
							className="flex items-center justify-between gap-3"
						>
							<p className="text-sm tabular-nums" aria-live="polite">
								{heroHp === 0 ? "A Batedora caiu" : "Batedora"} · {heroHp}/
								{HERO_MAX_HP} PV
							</p>
							<Button
								type="button"
								size="touch"
								variant="secondary"
								disabled={Boolean(animation)}
								onClick={rest}
							>
								Descansar
							</Button>
						</section>
					)}
					{ending && mode === "play" && (
						<Button
							type="button"
							size="touch"
							variant="secondary"
							className="h-auto min-h-[44px] w-full justify-start py-1 text-left whitespace-normal"
							onClick={() => setEndingOpen(true)}
						>
							<ScrollText aria-hidden="true" />
							Desfecho: {ending.title}
						</Button>
					)}
					{passages && passages.length > 0 && (
						<section aria-label="Passagens" className="space-y-2">
							<h3 className="text-sm font-semibold text-foreground">
								Passagens
							</h3>
							{passages.map((passage) => {
								const reach = passageReach(passage);
								return (
									<Button
										key={passage.id}
										type="button"
										size="touch"
										variant="outline"
										className="h-auto min-h-[44px] w-full justify-start"
										aria-description={reach}
										onClick={() => void crossPassage(passage)}
									>
										<DoorOpen aria-hidden="true" />
										<span className="py-1 text-left whitespace-normal">
											{passage.label}
										</span>
										{reach && (
											<span
												aria-hidden="true"
												className="ml-auto shrink-0 text-xs font-normal text-muted-foreground"
											>
												{reach}
											</span>
										)}
									</Button>
								);
							})}
						</section>
					)}
					<section className="space-y-2" aria-label="Tokens da cena">
						<div className="flex flex-wrap items-center justify-between gap-1">
							<h3 className="flex items-center gap-2 font-semibold">
								<Shield size={16} /> Tokens
							</h3>
							<Button
								type="button"
								size="icon-touch"
								variant="ghost"
								aria-label="Adicionar token"
								onClick={addToken}
							>
								<Plus />
							</Button>
						</div>
						<div className="flex flex-wrap gap-1.5">
							{seenScene.tokens.map(({ id, name }) => (
								<Button
									key={id}
									type="button"
									size="touch"
									variant={selected === id ? "secondary" : "outline"}
									aria-pressed={selected === id}
									onClick={() => chooseToken(id)}
								>
									{name}
								</Button>
							))}
						</div>
						{view === "three" && mode === "play" && token && (
							<VTTTokenFigureSelect
								figure={token.figure ?? null}
								allowPortrait={false}
								onChange={(figure) =>
									setScene((current) => ({
										...current,
										tokens: current.tokens.map((entry) =>
											entry.id === token.id
												? { ...entry, figure: figure ?? undefined }
												: entry,
										),
									}))
								}
							/>
						)}
						{mode === "play" && openings.length > 0 && (
							<div className="flex flex-wrap gap-1">
								{listedOpenings.map(({ door, number }) => (
									<Button
										key={door.id}
										type="button"
										size="touch"
										variant="ghost"
										disabled={Boolean(animation?.impact)}
										onClick={() => flipDoor(door.id)}
									>
										{door.kind === "door" && <DoorOpen />}{" "}
										{door.isOpen ? "Fechar" : "Abrir"}{" "}
										{scene.theme === "tavern" && door.id === "tavern-pantry"
											? "despensa"
											: scene.theme === "tavern" && door.id === "tavern-guest"
												? "quarto"
												: door.kind === "window"
													? `janela ${number}`
													: `entrada ${number}`}
									</Button>
								))}
								{listedOpenings.length < openings.length && (
									<p className="text-xs text-muted-foreground">
										{listedOpenings.length
											? "As outras portas aparecem aqui quando a peça chega perto."
											: "Aproxime a peça de uma porta para abri-la por aqui."}
									</p>
								)}
							</div>
						)}
					</section>

					{mode === "play" && Boolean(scene.lightSwitches?.length) && (
						<section
							aria-label="Luzes da cena"
							className="space-y-2 border-t border-border/70 pt-4"
						>
							{scene.lightSwitches?.map(({ id, label }) => {
								const lit =
									scene.lights?.find((light) => light.id === id)?.level !==
									"dark";
								return (
									<Button
										key={id}
										type="button"
										size="touch"
										variant="outline"
										className="h-auto min-h-[44px] w-full justify-start py-1 text-left whitespace-normal"
										onClick={() => flipLight(id)}
									>
										<Flame aria-hidden="true" />
										{lit ? "Apagar" : "Acender"}: {label}
									</Button>
								);
							})}
						</section>
					)}

					{discoveries.length > 0 && mode === "play" && (
						<section
							className="space-y-2 border-t border-border/70 pt-4"
							aria-label="Descobertas da cena"
						>
							{scene.discoveries &&
								nearbyDiscoveries.map(({ entry }) => (
									<Button
										key={entry.id}
										type="button"
										size="touch"
										variant="outline"
										className="w-full justify-start whitespace-normal text-left"
										onClick={() => inspectDiscovery(entry)}
									>
										{entry.label}
									</Button>
								))}
							{discoveries.map((entry) => {
								const result = discoveryResults.get(entry.id);
								const label =
									result?.outcome === "found"
										? entry.title
										: result?.outcome === "missed" && entry.trapConsequence
											? `Armadilha · ${entry.label}`
											: null;
								return (
									label && (
										<Button
											key={entry.id}
											type="button"
											size="touch"
											variant="outline"
											className="w-full justify-start whitespace-normal text-left"
											onClick={() => setActiveDiscoveryId(entry.id)}
										>
											{label}
										</Button>
									)
								);
							})}
							{!nearbyDiscoveries.length &&
								discoveryResults.size < discoveries.length && (
									<p className="text-sm text-muted-foreground">
										Aproxime a Batedora de um objeto para poder inspecioná-lo.
									</p>
								)}
							{discoveries.some(
								({ id, label, trapConsequence }) =>
									!trapConsequence &&
									!setbackOf(label) &&
									discoveryResults.get(id)?.outcome === "missed",
							) && (
								<p className="text-sm text-muted-foreground">
									Ainda há algo por achar. Volte ao lugar para procurar com
									calma.
								</p>
							)}
						</section>
					)}

					{scene.sampleCard && mode === "play" && (
						<section
							className="space-y-2 border-t border-border/70 pt-4"
							aria-label="Carta da sessão"
						>
							<Button
								type="button"
								size="touch"
								variant={sampleCardOpen ? "secondary" : "outline"}
								className="w-full justify-start"
								aria-expanded={sampleCardOpen}
								onClick={() => setSampleCardOpen(!sampleCardOpen)}
							>
								<ScrollText />{" "}
								{sampleCardOpen ? "Fechar carta" : "Abrir carta da vigia"}
							</Button>
							{sampleCardOpen && (
								<VTTLetter
									heading
									title="À próxima vigia"
									body="Se a lanterna da torre apagar antes do amanhecer, procure o ferrolho solto na entrada. Passe em silêncio. Alguém ainda responde do lado de dentro."
								/>
							)}
						</section>
					)}

					<StudioRollPanel
						formula={formula}
						setFormula={(value) => {
							setFormula(value);
							setRollError("");
						}}
						busy={Boolean(animation)}
						error={rollError}
						rolls={rolls}
						onRoll={() => roll(formula)}
					/>
				</aside>
				{!imported && !scene.theme && (
					<p className="text-xs text-muted-foreground lg:col-span-2">
						Aventura de Michael E. Shea (CC BY 4.0). Carta original do
						Arkhiveon.{" "}
						<a
							className="underline underline-offset-2"
							href="https://slyflourish.com/lazy_gm_resource_document.html#the-night-blade"
							target="_blank"
							rel="noreferrer"
						>
							Fonte e créditos
						</a>
					</p>
				)}
			</div>
			{discovery && (
				<StudioDiscoveryDialog
					key={discovery.id}
					discovery={discovery}
					result={discoveryResult}
					open={nearDiscovery || discoveryResult !== null}
					onOpenChange={(open) => {
						if (!open) setActiveDiscoveryId(null);
					}}
					onRoll={rollDiscovery}
					onSubmitTotal={submitDiscovery}
					onSearchSlowly={searchSlowly}
					setback={setback}
					finalFocus={table}
				/>
			)}
			{ending && (
				<StudioEndingDialog
					ending={ending}
					open={endingOpen}
					onClose={() => setEndingOpen(false)}
					onLeave={onLeave}
					finalFocus={table}
				/>
			)}
			{animation && (
				<Suspense
					fallback={
						<div className="pointer-events-none absolute inset-x-3 bottom-3 z-40 flex justify-center">
							<Button
								type="button"
								className="pointer-events-auto"
								onClick={finishAnimation}
							>
								Mostrar resultado
							</Button>
						</div>
					}
				>
					<StudioDiceTray
						key={animation.result.id}
						dice={animation.dice}
						seed={animation.seed}
						total={animation.result.total}
						context={{ ...animation, formula: animation.result.formula }}
						onSettle={recordAnimation}
						onClose={finishAnimation}
					/>
				</Suspense>
			)}
		</>
	);
}
