import { Maximize, Minus, Plus, Undo2 } from "lucide-react";
import {
	type RefObject,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import * as THREE from "three";
import { Button } from "@/components/ui/button";
import type { StudioRulerPointer } from "@/components/vtt/use-vtt-scene-3d-ruler";
import { VTTAttackResult } from "@/components/vtt/vtt-attack-result";
import {
	campaignOverviewInsets,
	mobileAttackViewport,
} from "@/components/vtt/vtt-attack-viewport";
import { VTTGraphicsMenu } from "@/components/vtt/vtt-graphics-menu";
import { markerEdge, VTTMapMarker } from "@/components/vtt/vtt-map-marker";
import { cn } from "@/lib/utils";
import { type AreaImpact, areaWave } from "@/lib/vtt/area-impact";
import { playCombatAudio } from "@/lib/vtt/combat-audio";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import { playOpeningAudio } from "@/lib/vtt/opening-audio";
import type { ActivePing } from "@/lib/vtt/ping-queue";
import { seedOf } from "@/lib/vtt/spell-fx/math";
import type { FxPoint } from "@/lib/vtt/spell-fx/types";
import { stage } from "@/lib/vtt/stage";
import {
	createStudioAdaptiveResolution,
	type StudioGraphicsMode,
	studioDrawingRatio,
	studioGraphicsProfile,
	useStudioGraphics,
} from "@/lib/vtt/studio-graphics";
import type { ActiveTokenOutcome } from "@/lib/vtt/token-outcomes";
import type { LightLevel } from "@/lib/vtt/vision";
import { doorIconCenter, isOpenable, type WallPoint } from "@/lib/vtt/walls";
import { createStudioActionCamera } from "./studio-action-camera";
import { mountStudioAimMarkers } from "./studio-aim-markers";
import type { StudioAimStatus } from "./studio-aim-status";
import { mountStudioArcaneCores } from "./studio-arcane-cores";
import { mountStudioAreaImpact } from "./studio-area-impact";
import { mountStudioAreas, type StudioArea } from "./studio-areas";
import { mountStudioAtmosphere } from "./studio-atmosphere";
import {
	mountStudioAttackAim,
	type StudioAttackAim,
	type StudioAttackFeedback,
} from "./studio-attack-aim";
import { mountStudioAttackProjectile } from "./studio-attack-projectile";
import { mountStudioBedrock } from "./studio-bedrock";
import { mountStudioBoardWalls } from "./studio-board-walls";
import { mountStudioBoats } from "./studio-boats";
import { mountStudioBridges } from "./studio-bridges";
import {
	createStudioCameraPan,
	createStudioOrbit,
	STUDIO_CAMERA_FOCUS_MS,
	type StudioCameraMode,
	studioTacticalOffset,
} from "./studio-camera-angle";
import {
	overviewControls,
	studioFloorBounds,
	studioOverviewHeight,
	studioOverviewPose,
	studioPavedCells,
} from "./studio-camera-overview";
import { mountStudioMapBells } from "./studio-crypt-bell";
import { mountCryptEnvironment } from "./studio-crypt-environment";
import { mountStudioCryptFloor } from "./studio-crypt-floor";
import { stoneInterior } from "./studio-crypt-relief";
import type { StudioDiscoveryMarker } from "./studio-discovery";
import { createStudioDoorPicker } from "./studio-door-picker";
import type { StudioBoardCue } from "./studio-encounter-panel";
import { mountStudioFog } from "./studio-fog";
import type { StudioFog } from "./studio-fog-mask";
import { mountStudioFurniture } from "./studio-furniture";
import {
	createStudioGroundField,
	type StudioGroundField,
	studioScenery,
} from "./studio-ground-field";
import { mountStudioHearths } from "./studio-hearths";
import { mountStudioLandmarks } from "./studio-landmark-lights";
import { mountStudioLavaGlow } from "./studio-lava-glow";
import { createStudioLightMap } from "./studio-light-map";
import {
	mountStudioMovePreview,
	type StudioMovePreview,
} from "./studio-move-preview";
import {
	mountStudioMoveRange,
	type StudioMoveRange,
} from "./studio-move-range";
import { mountStudioOpenEdge } from "./studio-open-edge";
import { insideCamera, mountStudioPings } from "./studio-pings";
import { mountStudioPool } from "./studio-pool";
import {
	createStudioRenderLoop,
	type StudioCadence,
} from "./studio-render-loop";
import { mountStudioRoofs } from "./studio-roofs";
import {
	mountStudioRoomAtmosphere,
	studioMood,
} from "./studio-room-atmosphere";
import { mountStudioRulers, type StudioRuler } from "./studio-rulers";
import { mountStudioSceneLights } from "./studio-scene-lights";
import { mountStudioSpellFx, type StudioSpellCast } from "./studio-spell-fx";
import { mountStudioSurfaceEffects } from "./studio-surface-effects";
import type { StudioTableScene } from "./studio-table-model";
import {
	mountStudioTacticalGrid,
	type StudioTacticalGrid,
} from "./studio-tactical-grid";
import { mountTavernEnvironment } from "./studio-tavern-environment";
import { mountStudioTokenAura } from "./studio-token-aura";
import { tokenClearance } from "./studio-token-clearance";
import { mountStudioFallenMarks } from "./studio-token-fallen";
import { mountStudioTokenHit, STUDIO_TOKEN_HIT_MS } from "./studio-token-hit";
import { studioMarqueeHits } from "./studio-token-marquee";
import { mountStudioTokenMiniatures } from "./studio-token-miniature";
import { mountStudioTokenSilhouettes } from "./studio-token-silhouette";
import {
	mountStudioTokenStatus,
	studioElevationInWorld,
} from "./studio-token-status";
import { studioTokenTravel, travelFacing } from "./studio-token-travel";
import { mountStudioTokenVitals } from "./studio-token-vitals";
import { mountStudioTorchFire } from "./studio-torch-fire";
import {
	mountStudioTurnLabel,
	STUDIO_OVER_FOG_LAYER,
} from "./studio-turn-label";
import {
	createStudioWallCutaway,
	studioActorTargets,
	studioCutawayTargets,
	studioDuelTargets,
} from "./studio-wall-cutaway";
import { mountStudioWater } from "./studio-water";
import { mountStudioWindowLight } from "./studio-window-light";

export type StudioCameraControls = {
	zoomBy: (factor: number) => void;
	reframe: () => void;
	/** Traz o ponto para a área livre se ele estiver perto da borda. */
	keepInView?: (point: WallPoint) => void;
	center: (point: WallPoint) => void;
	focus: (
		point: WallPoint,
		locateTokenId?: string,
		framing?: "immersive",
	) => void;
	focusRegion: (from: WallPoint, to: WallPoint) => void;
	focusTokens: (attackerId: string, targetId: string) => void;
	restoreAttackView?: () => void;
	pointOnScreen: (point: WallPoint) => boolean;
};

type BoardState = {
	cameraScope?: string;
	initialFocus?: WallPoint;
	/** Quem chega vê só o próprio entorno: o resto do mapa está no escuro. */
	arriveClose?: boolean;
	immersive?: boolean;
	scene: StudioTableScene;
	selected: string | readonly string[];
	cue: StudioBoardCue | null;
	defeated?: readonly string[];
	/** Quem já está declarado como inimigo no encontro visível desta pessoa. */
	enemyIds?: ReadonlySet<string>;
	onPoint?: (
		point: WallPoint,
		pointerType?: string,
		obscured?: boolean,
	) => void;
	onToken?: (id: string, additive: boolean) => void;
	onMarquee?: (ids: string[]) => void;
	marqueeMode?: boolean;
	onHover?: (point: WallPoint | null) => void;
	onLight?: (id: string) => void;
	onOpening?: (id: string) => void;
	pickOpenings?: boolean;
	areas?: readonly StudioArea[];
	fog?: StudioFog | null;
	moveRange?: StudioMoveRange | null;
	movePreview?: StudioMovePreview | null;
	lights?: readonly VTTLightSource[];
	ambientLight?: LightLevel;
	turnTokenId?: string | null;
	aimMarkers?: ReadonlyMap<string, StudioAimStatus>;
	attackAim?: StudioAttackAim;
	attackFeedback?: StudioAttackFeedback | null;
	showAttackResult?: boolean;
	/** Salvaguardas e danos resolvidos, já filtrados por quem pode vê-los. */
	outcomes?: readonly ActiveTokenOutcome[];
	areaTargetIds?: ReadonlySet<string>;
	areaImpact?: (AreaImpact & { startedAt: number }) | null;
	/** Já filtrada por quem está à vista: não traz ids ocultos. */
	spellCast?: StudioSpellCast | null;
	/**
	 * `frameIds` abre o encontro com todos os combatentes à vista. Nos turnos
	 * seguintes, a câmera só anda se quem age estiver fora do quadro.
	 */
	focusTurn?: {
		key: string;
		tokenId: string;
		frameIds?: readonly string[];
		/** Muda quando o encontro começa ou alguém entra em vista, para enquadrar
		 * o grupo outra vez. */
		encounter?: string;
	};
	focusHistory?: { id: string; from: WallPoint; to: WallPoint };
	className?: string;
	cameraRef?: RefObject<StudioCameraControls | null>;
	showCameraControls?: boolean;
	onAttackViewAvailable?: (available: boolean) => void;
	onReturnToPlan?: () => void;
	panMode?: boolean;
	actionCamera?: boolean;
	cameraMode?: StudioCameraMode;
	lowWalls?: boolean;
	showRoofs?: boolean;
	tacticalGrid?: StudioTacticalGrid;
	pings?: readonly ActivePing[];
	rulers?: readonly StudioRuler[];
	onMeasurePointer?: StudioRulerPointer;
	discoveries?: readonly StudioDiscoveryMarker[];
	openChests?: readonly WallPoint[];
	discoveryOpen?: boolean;
};
const ATTACK_MOTION_MS = 180;
const ATTACK_RELEASE_MS = 74;

type CameraPose = {
	scope: string;
	initialFocus?: WallPoint;
	overview: boolean;
	position: THREE.Vector3;
	target: THREE.Vector3;
	zoom: number;
};

function sameFocus(a?: WallPoint, b?: WallPoint) {
	return a?.x === b?.x && a?.y === b?.y;
}

const PHONE_WIDTH = 480;
const ARRIVAL_CELLS = 16;
const CLOSE_ARRIVAL_CELLS = 10;
const WIDE_ARRIVAL_CELLS = 18;

const failureMessage = {
	graphics: "A vista 3D perdeu a conexão com o navegador.",
	map: "A imagem do mapa não carregou.",
	setup: "A vista 3D não pôde iniciar.",
} as const;

// Ruas e pátios a céu aberto leem a luz da cena como horário: dia claro,
// entardecer e luar. Salas fechadas seguem com a própria penumbra.
const skies = {
	bright: {
		above: "hsl(208, 62%, 90%)",
		below: "hsl(34, 24%, 42%)",
		fill: 0.95,
		sun: "hsl(40, 88%, 86%)",
		strength: 1.02,
		from: [-7, 14, 7],
	},
	dim: {
		above: "hsl(252, 40%, 76%)",
		below: "hsl(20, 34%, 30%)",
		fill: 0.46,
		sun: "hsl(30, 76%, 71%)",
		strength: 0.82,
		from: [-13, 8, 5],
	},
	dark: {
		above: "hsl(222, 58%, 72%)",
		below: "hsl(228, 30%, 22%)",
		fill: 0.24,
		sun: "hsl(214, 70%, 78%)",
		strength: 0.3,
		from: [8, 14, -5],
	},
} satisfies Record<
	LightLevel,
	{
		above: string;
		below: string;
		fill: number;
		sun: string;
		strength: number;
		from: [number, number, number];
	}
>;
type BoardFailure = keyof typeof failureMessage;

function mountBoard(
	host: HTMLDivElement,
	table: StudioTableScene,
	fail: (reason: BoardFailure) => void,
	cameraPose: { current: CameraPose | null },
	discoveryButtons: ReadonlyMap<string, HTMLDivElement>,
	attackLabel: { readonly current: HTMLDivElement | null },
	marqueeBox: HTMLDivElement,
	initialGraphics: StudioGraphicsMode,
	onAttackViewAvailable: (available: boolean) => void,
	initialFocus?: WallPoint,
	cameraScope = table.image,
	arriveClose = false,
) {
	const renderer = new THREE.WebGLRenderer({
		antialias: true,
		stencil: true,
		powerPreference: "low-power",
	});
	const touch = matchMedia("(pointer: coarse)").matches;
	let graphicsMode = initialGraphics;
	let graphics = studioGraphicsProfile(graphicsMode, touch);
	const adaptiveResolution = createStudioAdaptiveResolution();
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.shadowMap.enabled = true;
	renderer.localClippingEnabled = true;
	renderer.shadowMap.autoUpdate = false;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.13;
	renderer.domElement.className = "block size-full touch-none";
	renderer.domElement.setAttribute("role", "img");
	renderer.domElement.setAttribute(
		"aria-label",
		"Mapa 3D com paredes, portas e miniaturas",
	);
	host.append(renderer.domElement);

	const scene = new THREE.Scene();
	const background = new THREE.Color("hsl(225, 19%, 10%)");
	scene.background = background;
	const scale = 24 / Math.max(table.width, table.bottom - table.top);
	const depth = (table.bottom - table.top) * scale;
	const width = table.width * scale;
	const x = (value: number) => value * scale - width / 2;
	const z = (value: number) => (value - table.top) * scale - depth / 2;
	const project = (point: WallPoint) =>
		new THREE.Vector3(x(point.x), 0, z(point.y));
	const frustumHeight = 9;
	const camera = new THREE.OrthographicCamera(
		-12,
		12,
		frustumHeight,
		-frustumHeight,
		0.1,
		100,
	);
	camera.layers.enable(STUDIO_OVER_FOG_LAYER);
	const controls = createStudioOrbit(camera, renderer.domElement);
	const defaultOffset = new THREE.Vector3(3.5, table.theme ? 15 : 24, 17);
	const savedPose =
		cameraPose.current?.scope === cameraScope &&
		sameFocus(cameraPose.current.initialFocus, initialFocus)
			? cameraPose.current
			: null;
	let overview = savedPose?.overview ?? !initialFocus;
	const bounds = new THREE.Box3(
		new THREE.Vector3(-width / 2, 0, -depth / 2),
		new THREE.Vector3(
			width / 2,
			table.theme ? 3 : table.walls.length ? 2.6 : 0,
			depth / 2,
		),
	);
	let arrival = !savedPose && initialFocus ? project(initialFocus) : undefined;
	let attackView: { target: THREE.Vector3; zoom: number } | undefined;
	camera.position.copy(savedPose?.position ?? defaultOffset);
	if (savedPose) {
		controls.target.copy(savedPose.target);
		camera.zoom = savedPose.zoom;
	} else if (arrival) {
		camera.position.add(arrival);
		controls.target.copy(arrival);
	}
	controls.update();
	const actionCamera = createStudioActionCamera(camera, controls.target, host);
	const cameraPan = createStudioCameraPan(camera.position, controls.target, {
		read: () => camera.zoom,
		write: (zoom) => {
			camera.zoom = zoom;
			camera.updateProjectionMatrix();
		},
	});
	let tactical = false;
	let orbitOffset = camera.position.clone().sub(controls.target);

	const tacticalGrid = mountStudioTacticalGrid(
		scene,
		table.width,
		table.bottom - table.top,
		(point) => project({ x: point.x, y: point.y + table.top }),
	);
	const studioAreas = mountStudioAreas(scene, project, table.cell * scale);
	const rulers = mountStudioRulers(
		scene,
		host,
		camera,
		project,
		table.cell * scale,
	);
	const fallenMarks = mountStudioFallenMarks(host);
	const vitals = mountStudioTokenVitals(host, () => renderLoop.invalidate());
	const areaImpacts = mountStudioTokenAura();
	const areaBurst = mountStudioAreaImpact(
		scene,
		project,
		table,
		table.cell * scale,
	);
	const spellFx = mountStudioSpellFx(scene, table.cell * scale, {
		width,
		depth,
	});
	const attackImpacts = mountStudioTokenHit();
	const statuses = mountStudioTokenStatus();
	const aimMarkers = mountStudioAimMarkers(scene, table.cell * scale);
	const attackAim = mountStudioAttackAim(scene, table.cell * scale);
	const aimOrigin = new THREE.Vector3();
	const projectile = mountStudioAttackProjectile(scene, table.cell * scale, {
		width,
		depth,
	});
	const turnLabel = mountStudioTurnLabel(host, scene);
	const moveRange = mountStudioMoveRange(scene, project);
	const movePreview = mountStudioMovePreview(
		scene,
		project,
		table.cell * scale,
	);
	const mapGeometry = new THREE.PlaneGeometry(width, depth);
	mapGeometry.rotateX(-Math.PI / 2);
	const ground = new THREE.MeshStandardMaterial({
		color: "hsl(0, 0%, 91%)",
		alphaTest: 0.5,
		roughness: 1,
	});
	const floor = new THREE.Mesh(mapGeometry, ground);
	floor.name = "studio-floor";
	floor.receiveShadow = true;
	const supportsFloorRelief = Boolean(
		table.rockWalls || table.furniture?.length,
	);
	function applyFloorRelief() {
		// Reuse the floor texture and its UV transform, including cropped maps.
		const bump =
			supportsFloorRelief && graphics.floorRelief ? ground.map : null;
		if (ground.bumpMap === bump) return;
		ground.bumpMap = bump;
		ground.bumpScale = Math.min(0.04, table.cell * scale * 0.065);
		ground.needsUpdate = true;
	}
	if (table.theme === "crypt") {
		floor.position.y = -0.07;
		ground.color.set("hsl(224, 19%, 12%)");
		renderer.toneMappingExposure = 1.08;
	}
	if (!table.theme) {
		// Antes de a imagem chegar, o material sem textura cria um clarão branco.
		floor.visible = false;
		scene.add(floor);
	}
	const carvedMasonry = table.cryptFloor?.cells.some(({ wood }) => !wood);
	const lightMap =
		!table.theme &&
		(table.cryptFloor?.cells.length ||
			(supportsFloorRelief && table.walls.length))
			? createStudioLightMap(
					table,
					project,
					table.cell,
					table.cryptFloor && !carvedMasonry ? 1 : 1.75,
				)
			: undefined;
	const wallStyle = carvedMasonry
		? "crypt"
		: !table.rockWalls && table.cryptFloor?.cells.some(({ wood }) => wood)
			? "timber"
			: undefined;
	const cryptFloor =
		!table.theme && table.cryptFloor
			? mountStudioCryptFloor(
					scene,
					table.cryptFloor,
					table.width,
					table.height,
					project,
					() => renderLoop.invalidate(),
				)
			: null;
	cryptFloor?.setGraphics(graphics.floorRelief);
	const hemisphere = new THREE.HemisphereLight(
		"hsl(220, 34%, 93%)",
		"hsl(28, 27%, 34%)",
		table.theme ? 1 : 2,
	);
	scene.add(hemisphere);
	const key = new THREE.DirectionalLight(
		table.theme === "crypt"
			? "hsl(221, 61%, 83%)"
			: table.theme === "tavern"
				? "hsl(218, 52%, 84%)"
				: "hsl(34, 78%, 83%)",
		table.theme ? 1.15 : 2.2,
	);
	key.position.set(-4, 16, 8);
	key.castShadow = true;
	key.shadow.mapSize.setScalar(graphics.shadowSize);
	key.shadow.camera.left = key.shadow.camera.bottom = -16;
	key.shadow.camera.right = key.shadow.camera.top = 16;
	key.shadow.camera.far = 44;
	key.shadow.normalBias = 0.02;
	renderer.shadowMap.needsUpdate = true;
	scene.add(key);
	const openSky = Boolean(
		table.furniture?.some(({ kind }) => kind === "slate-roof"),
	);
	const baseFill = hemisphere.intensity;
	const baseKey = key.intensity;
	const fire = mountStudioTorchFire();
	const environment =
		table.theme === "crypt"
			? mountCryptEnvironment(scene, table, project, fire, () =>
					renderLoop.invalidate(),
				)
			: table.theme === "tavern"
				? mountTavernEnvironment(scene, table, project, fire)
				: null;
	environment?.setGraphics(graphics.floorRelief);
	const genericWalls = mountStudioBoardWalls(
		scene,
		environment
			? table.walls.filter(({ kind }) => kind === "window")
			: table.walls,
		project,
		table.cell * scale,
		table.rockWalls,
		() => renderLoop.invalidate(),
		wallStyle,
		carvedMasonry && table.cryptFloor
			? stoneInterior(table.cryptFloor, table.width, table.height, project)
			: undefined,
	);
	const boardWalls = environment ?? genericWalls;
	const pickDoor = createStudioDoorPicker(boardWalls.doors, table.walls);
	const cutaway = createStudioWallCutaway(
		environment
			? [...environment.cutawayWalls, ...genericWalls.cutawayWalls]
			: genericWalls.cutawayWalls,
	);
	const windowLight = mountStudioWindowLight(
		scene,
		genericWalls.windows,
		project,
		table,
		scale,
		table.cell * scale,
		key.position,
		Boolean(environment),
	);
	windowLight?.setGraphics(graphics.floorRelief);
	const sceneLights = mountStudioSceneLights(
		scene,
		project,
		table,
		scale,
		table.cell * scale,
		fire,
		cutaway.wallMount,
		lightMap,
	);
	const furniture = table.furniture?.length
		? mountStudioFurniture(scene, table.furniture, project, scale)
		: null;
	const bells = mountStudioMapBells(
		scene,
		table.furniture ?? [],
		project,
		scale,
	);
	const arcaneCores = table.furniture?.length
		? mountStudioArcaneCores(scene, table.furniture, project, scale)
		: null;
	const roofs = mountStudioRoofs(
		scene,
		table.furniture ?? [],
		project,
		scale,
		table.cell * scale,
	);
	const bridges = mountStudioBridges(
		scene,
		table.furniture ?? [],
		project,
		scale,
		table.cell * scale,
	);
	const water =
		table.rockWalls && table.water?.length
			? mountStudioPool(scene, table, project)
			: mountStudioWater(scene, table, project);
	const boats = mountStudioBoats(scene, table, project, scale);
	const lavaGlow = mountStudioLavaGlow(scene, table, project, lightMap);
	const surfaceEffects = mountStudioSurfaceEffects(
		scene,
		table,
		project,
		renderer.getPixelRatio(),
	);
	const hearths = table.furniture?.length
		? mountStudioHearths(
				scene,
				table.furniture,
				table,
				project,
				scale,
				fire,
				lightMap,
			)
		: null;
	const scenery = studioScenery(scene);
	let groundField: StudioGroundField | undefined;
	let overviewOutline: THREE.Vector3[] | undefined;
	let bedrock: ReturnType<typeof mountStudioBedrock>;
	let landmarks: ReturnType<typeof mountStudioLandmarks> | undefined;
	let roomAir: ReturnType<typeof mountStudioRoomAtmosphere> | undefined;
	let openEdge: ReturnType<typeof mountStudioOpenEdge> | undefined;
	// O recinto sai das paredes, então vale para a demonstração e para qualquer
	// planta gerada. `paved` lista as casas com piso, corredores incluídos.
	function encloseRooms(paved?: readonly { col: number; row: number }[]) {
		groundField = createStudioGroundField(
			table.walls,
			table,
			project,
			table.cell,
			paved,
			table.rockWalls,
		);
		if (!groundField) return;
		groundField.bindScenery(scenery);
		// Enquadre as salas, não a margem vazia do mapa.
		const { min, max } = groundField.enclosure;
		bounds.min.set(min.x - 0.3, 0, min.z - 0.3);
		bounds.max.set(max.x + 0.3, bounds.max.y, max.z + 0.3);
		// Quintal, poço e carroça de uma planta editada também entram no quadro.
		const objects = (table.furniture ?? []).map(({ point }) => project(point));
		for (const { x, z } of objects) {
			bounds.min.set(Math.min(bounds.min.x, x), 0, Math.min(bounds.min.z, z));
			bounds.max.set(
				Math.max(bounds.max.x, x),
				bounds.max.y,
				Math.max(bounds.max.z, z),
			);
		}
		bedrock = mountStudioBedrock(
			scene,
			groundField,
			table.rockWalls
				? "cavern"
				: table.theme === "tavern" || wallStyle === "timber"
					? "earth"
					: "rock",
			// As plantas geradas usam a penumbra da cena, mais escura que a da demonstração.
			table.theme ? 1 : 2.4,
			table.rockWalls ? 1.12 : 0,
		);
		if (!environment) bedrock?.follow(genericWalls.cutawayWalls);
		if (table.theme) return;
		overviewOutline = [...groundField.outline(1.9), ...objects];
		landmarks = mountStudioLandmarks(
			scene,
			table,
			groundField,
			project,
			carvedMasonry,
		);
		roomAir = mountStudioRoomAtmosphere(
			scene,
			table,
			groundField,
			project,
			studioMood(table, carvedMasonry),
		);
	}
	// Nas demais plantas o piso só é conhecido quando a imagem chega.
	if (table.theme || table.cryptFloor?.cells.length)
		encloseRooms(carvedMasonry ? table.cryptFloor?.cells : undefined);
	lightMap?.bindScene(scene);
	const miniatures = mountStudioTokenMiniatures(host, lightMap);
	const silhouettes = mountStudioTokenSilhouettes(miniatures.accent, camera);
	const hinged = new Set<THREE.Object3D>([
		...boardWalls.doors.values(),
		...[...genericWalls.windows.values()].flat(),
	]);
	silhouettes.occluders.scan(scene, hinged);
	const appearance = new Map<string, ReturnType<typeof miniatures.create>>();
	const tokens = new Map<string, THREE.Group>();
	const portraits = new Map<string, { url: string; sprite: THREE.Sprite }>();
	const portraitLoader = new THREE.TextureLoader();
	const motion = new Map<
		string,
		{
			start: THREE.Vector3;
			end: THREE.Vector3;
			at: number;
			duration: number;
			travel: ReturnType<typeof studioTokenTravel>;
			progress: number;
			initialHeading: number;
			route?: readonly WallPoint[];
			facing?: number;
		}
	>();
	const effects = new THREE.Group();
	const area = new THREE.Mesh(
		new THREE.CircleGeometry(1, 48),
		new THREE.MeshBasicMaterial({
			transparent: true,
			depthWrite: false,
			polygonOffset: true,
			polygonOffsetFactor: -1,
		}),
	);
	area.rotation.x = -Math.PI / 2;
	const rim = new THREE.Mesh(
		new THREE.RingGeometry(0.965, 1, 48),
		new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
	);
	rim.rotation.x = -Math.PI / 2;
	rim.position.y = 0.015;
	effects.add(area, rim);
	effects.visible = false;
	scene.add(effects);
	let disposed = false;
	let current: BoardState | undefined;
	let fog: ReturnType<typeof mountStudioFog> = null;
	let visible = true;
	let inViewport = true;
	let cutawayNeedsAim = true;
	let discoveryPose = 0;
	let discoveryMotion: { from: number; to: number; at: number } | null = null;
	const swinging = new Map<
		THREE.Group,
		{ from: number; to: number; started: number }
	>();
	const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
	let reducedMotion = motionPreference.matches;
	hearths?.setReducedMotion(reducedMotion);
	const atmosphere = table.theme
		? mountStudioAtmosphere(
				scene,
				table.theme,
				table.cell,
				project,
				reducedMotion,
			)
		: null;
	const pings = mountStudioPings(host, camera, (ping) => {
		if (ping.kind !== "highlight") return project(ping).setY(0.12);
		const group = ping.tokenId ? tokens.get(ping.tokenId) : undefined;
		if (!group?.visible) return null;
		const position = group.position.clone();
		position.y += group.scale.y * 0.9;
		return position;
	});
	function syncRoomAir(flat = tactical) {
		roomAir?.setVisible(!reducedMotion && !flat);
	}
	function paintDiscoveryMarkers() {
		for (const discovery of current?.discoveries ?? []) {
			const marker = discoveryButtons.get(discovery.id);
			if (!marker) continue;
			const point = project(discovery.point);
			point.y = table.cell * scale * 0.95;
			point.project(camera);
			const visible = insideCamera(point);
			marker.style.visibility = visible ? "visible" : "hidden";
			if (!visible) continue;
			// O rótulo inteiro fica dentro do mapa, mesmo com o objeto na borda.
			const left = `${(point.x + 1) * 50}%`;
			const top = `${(1 - point.y) * 50}%`;
			const halfWidth = marker.offsetWidth / 2 + 8;
			const fromLeft = marker.offsetWidth / 2 + markerEdge();
			const halfHeight = marker.offsetHeight / 2 + 8;
			marker.style.left = `clamp(${fromLeft}px, ${left}, calc(100% - ${halfWidth}px))`;
			marker.style.top = `clamp(${halfHeight}px, ${top}, calc(100% - ${halfHeight}px))`;
		}
	}
	const turnFogSample = new THREE.Vector3(Number.NaN, 0, Number.NaN);
	let turnCovered = false;
	let pendingTurnFocus = false;
	function turnPointCovered(point: THREE.Vector3) {
		if (!fog) return false;
		if (point.x !== turnFogSample.x || point.z !== turnFogSample.z) {
			turnFogSample.copy(point);
			turnCovered = fog.pointCovered(
				{
					x: (point.x + width / 2) / scale,
					y: (point.z + depth / 2) / scale,
				},
				"combat",
			);
		}
		return turnCovered;
	}
	const attackLabelPoint = new THREE.Vector3();
	const spellOrigin = new THREE.Vector3();
	let sharedTargetId: string | undefined;
	let pendingAttackImpact: StudioAttackFeedback | undefined;

	let attackMotion:
		| {
				feedback: StudioAttackFeedback;
				attacker: THREE.Group;
				target: THREE.Group;
				miniature: ReturnType<typeof miniatures.create>;
				started: number;
				restFacing: number;
				turn: number;
				released: boolean;
		  }
		| undefined;

	let flight:
		| {
				feedback: StudioAttackFeedback;
				attacker: THREE.Group;
				target: THREE.Group;
				started: number;
				duration: number;
		  }
		| undefined;

	function updateTokenVitals(
		token: StudioTableScene["tokens"][number],
		group: THREE.Group,
		showImpact = true,
	) {
		vitals.update(
			token.id,
			group,
			token.vitals,
			reducedMotion,
			() =>
				visible &&
				!fog?.pointCovered(
					{
						x: token.point.x,
						y: token.point.y - table.top,
					},
					"combat",
				),
			showImpact,
		);
		const miniature = appearance.get(token.id);
		vitals.setCompact(
			token.id,
			Boolean(
				current?.immersive &&
					!miniature?.selected.visible &&
					!miniature?.turn.visible &&
					!miniature?.target.visible &&
					!miniature?.area.visible,
			),
		);
	}

	let pendingDamage: StudioAttackFeedback | undefined;

	function settleDamage(time: number) {
		if (!pendingDamage) return;
		const { targetId } = pendingDamage;
		pendingDamage = undefined;
		const miniature = appearance.get(targetId);
		if (!miniature || !current) return;
		const token = current.scene.tokens.find(({ id }) => id === targetId);
		if (token) updateTokenVitals(token, miniature.group, false);
		if (!token?.fallen && !current.defeated?.includes(targetId)) return;
		fallenMarks.set(targetId, miniature.group, token?.fallen);
		miniatures.setProne(
			miniature,
			true,
			portraits.get(targetId)?.sprite,
			time,
			!reducedMotion && visible && !turnPointCovered(miniature.group.position),
		);
		renderer.shadowMap.needsUpdate = true;
	}

	function canShowAttack(
		feedback: StudioAttackFeedback,
		attacker: THREE.Group,
		target: THREE.Group,
	) {
		return (
			visible &&
			current?.attackFeedback === feedback &&
			tokens.get(feedback.attackerId) === attacker &&
			tokens.get(feedback.targetId) === target &&
			attacker.visible &&
			target.visible &&
			!turnPointCovered(attacker.position) &&
			!turnPointCovered(target.position)
		);
	}

	function playAttackImpact(
		feedback: StudioAttackFeedback,
		attacker: THREE.Group,
		target: THREE.Group,
		time: number,
	) {
		const { outcome, targetId } = feedback;
		if (outcome === "targeted") return;
		if (pendingDamage === feedback) settleDamage(time);
		const onScreen = () =>
			insideCamera(attackLabelPoint.copy(target.position).project(camera));
		if (!onScreen()) return;
		playCombatAudio(outcome);
		const defender = appearance.get(targetId);
		attackImpacts.strike(targetId, target, time, {
			outcome,
			attacker,
			canShow: () => canShowAttack(feedback, attacker, target) && onScreen(),
			react: defender?.body.visible
				? (progress, angle) => {
						miniatures.setReactionPose(defender, outcome, angle, progress);
						renderer.shadowMap.needsUpdate = true;
					}
				: undefined,
		});
	}

	function releaseAttack(
		feedback: StudioAttackFeedback,
		attacker: THREE.Group,
		target: THREE.Group,
		time: number,
		castPoint?: THREE.Vector3,
	) {
		if (!feedback.projectile) {
			playAttackImpact(feedback, attacker, target, time);
			return;
		}
		flight = {
			feedback,
			attacker,
			target,
			started: time,
			duration: projectile.launch(
				attacker,
				target,
				feedback.outcome,
				feedback.projectile,
				castPoint,
			),
		};
	}

	function tickProjectile(time: number) {
		if (!flight) return;
		const { feedback, attacker, target, started, duration } = flight;
		const elapsed = time - started;
		if (!canShowAttack(feedback, attacker, target)) {
			flight = undefined;
			projectile.hide();
		} else if (elapsed >= duration) {
			flight = undefined;
			projectile.hide();
			if (elapsed < duration + STUDIO_TOKEN_HIT_MS)
				playAttackImpact(feedback, attacker, target, time);
		} else {
			projectile.paint(
				Math.max(0, elapsed / duration),
				target,
				turnPointCovered,
				(camera.top - camera.bottom) /
					(camera.zoom * Math.max(1, host.clientHeight)),
			);
		}
	}

	function stopAttackMotion() {
		if (!attackMotion) return;
		const { miniature, restFacing, feedback } = attackMotion;
		if (!attackMotion.released && feedback.projectile === "spell")
			projectile.hide();
		miniatures.setAttackPose(miniature, restFacing, 0, 0);
		// A orientação da mesa pode ter mudado durante o gesto.
		miniatures.setFacing(
			miniature,
			current?.scene.tokens.find((token) => token.id === feedback.attackerId)
				?.facing,
		);
		attackMotion = undefined;
		renderer.shadowMap.needsUpdate = true;
	}

	function beginAttackMotion(feedback: StudioAttackFeedback, time: number) {
		stopAttackMotion();
		const { attackerId, targetId } = feedback;
		const attacker = tokens.get(attackerId);
		const target = tokens.get(targetId);
		if (
			!attacker ||
			!target ||
			!canShowAttack(feedback, attacker, target) ||
			!insideCamera(attackLabelPoint.copy(target.position).project(camera))
		)
			return;

		const miniature = appearance.get(attackerId);
		const dx = target.position.x - attacker.position.x;
		const dz = target.position.z - attacker.position.z;
		if (
			!miniature?.body.visible ||
			miniature.prone >= 1 ||
			motion.has(attackerId) ||
			Math.hypot(dx, dz) < 0.0001 ||
			!insideCamera(attackLabelPoint.copy(attacker.position).project(camera))
		) {
			releaseAttack(feedback, attacker, target, time);
			return;
		}

		const restFacing = miniature.body.rotation.y;
		const angle = Math.atan2(dx, dz) - restFacing;
		attackMotion = {
			feedback,
			attacker,
			target,
			miniature,
			started: time,
			restFacing,
			turn: Math.atan2(Math.sin(angle), Math.cos(angle)),
			released: false,
		};
	}

	function tickAttackMotion(time: number) {
		const pose = attackMotion;
		if (!pose) return;
		const { feedback, attacker, target, miniature } = pose;
		if (!canShowAttack(feedback, attacker, target)) {
			stopAttackMotion();
			return;
		}

		const elapsed = time - pose.started;
		if (elapsed > ATTACK_MOTION_MS + STUDIO_TOKEN_HIT_MS) {
			stopAttackMotion();
			return;
		}
		// A miniatura encara o alvo antes de estender os braços. O preparo
		// e a extensão têm picos distintos e deixam a posição inicial intacta.
		const ready = ATTACK_RELEASE_MS * 0.52;
		const turn = THREE.MathUtils.smoothstep(elapsed, 0, ready);
		const release = THREE.MathUtils.smoothstep(
			elapsed,
			ready,
			ATTACK_RELEASE_MS,
		);
		const settle =
			1 -
			THREE.MathUtils.smoothstep(elapsed, ATTACK_RELEASE_MS, ATTACK_MOTION_MS);
		miniatures.setAttackPose(
			miniature,
			pose.restFacing + pose.turn * turn * settle,
			turn * (1 - release),
			release * settle,
			feedback.projectile,
		);
		if (!pose.released) {
			const castPoint =
				feedback.projectile === "spell" &&
				miniature.body.visible &&
				!miniature.prone
					? miniatures.castPoint(miniature, spellOrigin)
					: undefined;
			if (elapsed >= ATTACK_RELEASE_MS) {
				pose.released = true;
				releaseAttack(feedback, attacker, target, time, castPoint);
			} else if (castPoint && !flight) {
				projectile.charge(
					castPoint,
					elapsed / ATTACK_RELEASE_MS,
					feedback.outcome === "critical",
					turnPointCovered,
				);
			} else if (feedback.projectile === "spell" && !flight) projectile.hide();
		}
		if (elapsed >= ATTACK_MOTION_MS) stopAttackMotion();
		renderer.shadowMap.needsUpdate = true;
	}

	function attackInProgress(feedback: StudioAttackFeedback) {
		return (
			pendingAttackImpact === feedback ||
			flight?.feedback === feedback ||
			(attackMotion?.feedback === feedback && !attackMotion.released)
		);
	}

	function paintAttackFeedback(damageTop?: number) {
		if (sharedTargetId) {
			const marker = appearance.get(sharedTargetId)?.target;
			if (marker)
				marker.visible = current?.attackAim?.targetId === sharedTargetId;
			sharedTargetId = undefined;
		}
		const label = attackLabel.current;
		const feedback = current?.attackFeedback;
		if (!label || !feedback) return;
		const token = tokens.get(feedback.targetId);
		const attacker = tokens.get(feedback.attackerId);
		if (!token || !attacker || !canShowAttack(feedback, attacker, token)) {
			label.style.visibility = "hidden";
			return;
		}
		const inProgress = attackInProgress(feedback);
		label.style.visibility = inProgress ? "hidden" : "visible";
		if (inProgress) return;

		attackLabelPoint.copy(token.position).project(camera);
		const offscreen = !insideCamera(attackLabelPoint);
		label.toggleAttribute("data-offscreen", offscreen);
		if (offscreen) {
			const x = attackLabelPoint.x;
			const y = -attackLabelPoint.y;
			label.style.setProperty(
				"--attack-direction",
				`${Math.atan2(y * host.clientHeight, x * host.clientWidth)}rad`,
			);
			label.style.left = `clamp(5rem, ${(x + 1) * 50}%, calc(100% - 5rem))`;
			label.style.top = `clamp(3.5rem, ${(y + 1) * 50}%, calc(100% - 3.5rem))`;
			return;
		}

		const offset = Math.max(
			1.85 * Math.abs(camera.matrixWorld.elements[5]),
			tokenClearance(token, camera) + 0.3,
		);
		attackLabelPoint.y +=
			(2 * offset * token.scale.y * camera.zoom) / (camera.top - camera.bottom);
		if (feedback.outcome === "targeted") {
			const marker = appearance.get(feedback.targetId)?.target;
			if (marker) {
				marker.visible = true;
				sharedTargetId = feedback.targetId;
			}
		}
		const base = ((1 - attackLabelPoint.y) * host.clientHeight) / 2;
		const top = damageTop === undefined ? base : Math.min(base, damageTop - 3);
		let left = ((1 + attackLabelPoint.x) * host.clientWidth) / 2;
		// Perto do topo não há espaço para empilhar resultado e PV.
		if (damageTop !== undefined && damageTop < 43)
			left += left < host.clientWidth / 2 ? 116 : -116;
		label.style.left = `clamp(3.5rem, ${left}px, calc(100% - 3.5rem))`;
		label.style.top = `clamp(2.5rem, ${top}px, 100%)`;
	}

	function paint() {
		if (!disposed && current) {
			lightMap?.paint();
			windowLight?.paint();
			const aim = current.attackAim;
			attackAim.update(
				aim && tokens.get(aim.attackerId),
				aim && tokens.get(aim.targetId),
				aim?.obstructed ?? false,
				aim?.previewFrom
					? aimOrigin.set(x(aim.previewFrom.x), 0, z(aim.previewFrom.y))
					: undefined,
			);
			statuses.syncElevation();
			const duel = current.attackFeedback ?? current.attackAim;
			const actorId = duel?.attackerId ?? current.turnTokenId;
			const damageTop = vitals.layoutFeedback(
				camera,
				turnPointCovered,
				current.attackFeedback?.targetId,
				actorId ? tokens.get(actorId) : undefined,
				duel ? tokens.get(duel.targetId) : undefined,
				current.turnTokenId,
			);
			turnLabel?.paint(
				(camera.top - camera.bottom) /
					(camera.zoom * Math.max(1, host.clientHeight)),
				turnPointCovered,
				camera,
			);
			paintAttackFeedback(damageTop);
			if (fog) fog.render(scene);
			else renderer.render(scene, camera);
			pings.paint();
			rulers.paint();
			paintDiscoveryMarkers();
		}
	}
	const towardCamera = new THREE.Vector3();
	let inspectedRegion: THREE.Vector3 | undefined;
	function aimCutaway() {
		camera.getWorldDirection(towardCamera).negate();
		const lowWalls = current?.lowWalls ?? false;
		const targets = lowWalls
			? []
			: studioCutawayTargets(camera, tokens.values(), (point) =>
					Boolean(
						fog?.pointCovered({
							x: (point.x + width / 2) / scale,
							y: (point.z + depth / 2) / scale,
						}),
					),
				);
		if (inspectedRegion && !lowWalls) targets.push(inspectedRegion);
		// Quem age, quem será atingido e o trajeto entre os dois ficam à vista
		// da mira até o fim do impacto, mesmo sem a câmera de ação.
		const inView = (id?: string | null) => {
			const actor = id ? tokens.get(id) : undefined;
			return actor?.visible && !turnPointCovered(actor.position)
				? actor
				: undefined;
		};
		const shot = current?.attackFeedback ?? current?.attackAim;
		const source = inView(shot?.attackerId);
		const destination = inView(shot?.targetId);
		const duel =
			source && destination
				? studioDuelTargets(source, destination, towardCamera)
				: undefined;
		const acting = inView(current?.turnTokenId);
		if (acting && !lowWalls)
			targets.push(...studioActorTargets(acting, towardCamera));
		cutaway.aim(towardCamera, targets, lowWalls, duel);
		roofs?.aim(
			current?.showRoofs !== false && !lowWalls,
			targets,
			towardCamera,
		);
		silhouettes.aim(towardCamera, turnPointCovered);
	}
	function invalidateCutaway() {
		cutawayNeedsAim = true;
		renderLoop.invalidate();
	}
	function focusPoint(
		point: WallPoint,
		locateTokenId?: string,
		framing?: "immersive",
	) {
		const destination = project(point);
		let zoom = camera.zoom;
		if (locateTokenId !== undefined) {
			const actor = tokens.get(locateTokenId);
			if (!actor?.visible || turnPointCovered(actor.position)) return;
			destination.copy(actor.position);
			destination.y += actor.scale.y * 0.5;
			// "Localizar" deve deixar a base legível, mesmo em tela estreita.
			// O acompanhamento automático do turno mantém a distância escolhida.
			if (host.clientHeight && host.clientWidth) {
				const shortSide = Math.min(host.clientWidth, host.clientHeight);
				const footprint =
					framing === "immersive"
						? THREE.MathUtils.clamp(shortSide * 0.21, 64, 124)
						: THREE.MathUtils.clamp(shortSide * 0.15, 48, 72);
				const desired =
					(footprint * (camera.top - camera.bottom)) /
					(actor.scale.x * host.clientHeight);
				zoom = Math.max(zoom, Math.min(controls.maxZoom, desired));
			}
		}
		takeCamera();
		cameraPan.focus(destination, performance.now(), !reducedMotion, zoom);
		invalidateCutaway();
	}
	function removePortrait(id: string) {
		const portrait = portraits.get(id);
		if (!portrait) return;
		const { sprite } = portrait;
		silhouettes.setPortrait(id);
		sprite.removeFromParent();
		sprite.material.map?.dispose();
		sprite.material.dispose();
		portraits.delete(id);
		const miniature = appearance.get(id);
		if (miniature && !miniature.body.visible) {
			miniature.body.visible = true;
			renderer.shadowMap.needsUpdate = true;
		}
	}
	function setPortrait(id: string, group: THREE.Group, url?: string) {
		if (portraits.get(id)?.url === url) return;
		removePortrait(id);
		if (!url) return;
		const sprite = new THREE.Sprite(
			new THREE.SpriteMaterial({
				depthWrite: false,
				toneMapped: false,
				transparent: true,
			}),
		);
		sprite.name = "token-portrait";
		sprite.visible = false;
		sprite.position.y = 0.65;
		sprite.scale.setScalar(0.78);
		group.add(sprite);
		portraits.set(id, { url, sprite });
		portraitLoader.load(url, (source) => {
			if (disposed || portraits.get(id)?.sprite !== sprite) {
				source.dispose();
				return;
			}
			const image = source.image as HTMLImageElement;
			const size = Math.min(image.width, image.height);
			const canvas = document.createElement("canvas");
			const resolution = 256;
			const center = resolution / 2;
			canvas.width = canvas.height = resolution;
			const ctx = canvas.getContext("2d");
			if (ctx && size > 0) {
				const frame = ctx.createLinearGradient(0, 0, 210, 256);
				frame.addColorStop(0, "hsl(39, 39%, 83%)");
				frame.addColorStop(0.48, "hsl(29, 15%, 44%)");
				frame.addColorStop(1, "hsl(212, 17%, 65%)");
				ctx.beginPath();
				ctx.arc(center, center, 126, 0, Math.PI * 2);
				ctx.fillStyle = frame;
				ctx.fill();
				ctx.beginPath();
				ctx.arc(center, center, 116, 0, Math.PI * 2);
				ctx.fillStyle = "hsl(224, 23%, 11%)";
				ctx.fill();
				ctx.beginPath();
				ctx.arc(center, center, 110, 0, Math.PI * 2);
				ctx.clip();
				ctx.drawImage(
					image,
					(image.width - size) / 2,
					(image.height - size) / 2,
					size,
					size,
					18,
					18,
					220,
					220,
				);
				const map = new THREE.CanvasTexture(canvas);
				map.colorSpace = THREE.SRGBColorSpace;
				sprite.material.map = map;
				sprite.material.needsUpdate = true;
				sprite.visible = true;
				const miniature = appearance.get(id);
				if (miniature) {
					miniature.body.visible = false;
					renderer.shadowMap.needsUpdate = true;
				}
				silhouettes.setPortrait(id, sprite);
				renderLoop.invalidate();
			}
			source.dispose();
		});
	}
	const animationView = new THREE.Frustum();
	const viewProjection = new THREE.Matrix4();
	function updateAnimationView() {
		camera.updateMatrixWorld();
		animationView.setFromProjectionMatrix(
			viewProjection.multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		);
		if (sceneLights.setView(animationView, controls.target))
			renderer.shadowMap.needsUpdate = true;
		hearths?.setView(animationView);
		bells?.setView(animationView);
		water?.setView(animationView);
		boats?.setView(animationView);
		surfaceEffects?.setView(animationView);
		lavaGlow?.setView(animationView);
	}
	function renderFrame(time: number) {
		if (graphicsMode === "auto") {
			// Quadros de espera do ambiente são limitados de propósito.
			if (orbiting || cadence() === "interactive") {
				if (adaptiveResolution.sample(time)) syncCanvasResolution();
			} else adaptiveResolution.pause();
		}
		const moved = motion.size > 0;
		const cameraMoved = actionCamera.tick(time) || cameraPan.tick(time);
		const poseTime = reducedMotion ? Infinity : time;
		const lidsMoved = furniture?.tick(poseTime);
		if (miniatures.tick(poseTime) || moved || swinging.size || lidsMoved)
			renderer.shadowMap.needsUpdate = true;
		// A caminhada assume os ossos do atacante. Só resolvemos o golpe
		// depois de posicionar ambos, usando a névoa do quadro atual.
		const interrupted =
			attackMotion && motion.has(attackMotion.feedback.attackerId)
				? attackMotion
				: undefined;
		if (interrupted) stopAttackMotion();
		for (const [id, move] of motion) {
			const progress = Math.min(
				1,
				Math.max(0, (poseTime - move.at) / move.duration),
			);
			const pose = tokens.get(id)?.position;
			if (pose) {
				const eased = THREE.MathUtils.smoothstep(progress, 0, 1);
				move.progress = eased;
				if (move.travel) move.travel.curve.getPoint(eased, pose);
				else pose.lerpVectors(move.start, move.end, eased);
				const miniature = appearance.get(id);
				if (miniature) {
					const dx = move.end.x - move.start.x;
					const dz = move.end.z - move.start.z;
					const horizontal = !!move.travel || Math.hypot(dx, dz) > 0.0001;
					miniatures.setTravelPose(
						miniature,
						time - move.at,
						progress,
						horizontal,
					);
					if (progress === 1 && move.facing !== undefined)
						miniatures.setFacing(miniature, move.facing);
					else if (horizontal)
						miniature.body.rotation.y = travelFacing(
							move.initialHeading,
							move.travel?.heading(eased) ?? Math.atan2(dx, dz),
							move.facing,
							progress * move.duration,
							move.duration,
						);
				}
			}
			if (progress === 1) motion.delete(id);
		}
		if (interrupted && !interrupted.released && !reducedMotion) {
			const { feedback, attacker, target, started } = interrupted;
			if (
				time - started <= ATTACK_MOTION_MS + STUDIO_TOKEN_HIT_MS &&
				canShowAttack(feedback, attacker, target)
			)
				releaseAttack(feedback, attacker, target, time);
		}
		tickAttackMotion(time);
		if (moved && current?.aimMarkers)
			aimMarkers.update(
				current.aimMarkers,
				tokens,
				current.attackAim?.targetId,
			);
		for (const [gate, { from, to, started }] of swinging) {
			const progress = Math.min(1, Math.max(0, (poseTime - started) / 180));
			gate.rotation.y = THREE.MathUtils.lerp(
				from,
				to,
				THREE.MathUtils.smoothstep(progress, 0, 1),
			);
			if (progress === 1) swinging.delete(gate);
		}
		if (cameraMoved || cutawayNeedsAim) updateAnimationView();
		if (moved || cameraMoved || cutawayNeedsAim) {
			cutawayNeedsAim = false;
			aimCutaway();
		}
		if (cutaway.tick(time, reducedMotion)) {
			sceneLights.syncMounts();
			renderer.shadowMap.needsUpdate = true;
		}
		if (roofs?.tick(time, reducedMotion)) renderer.shadowMap.needsUpdate = true;
		if (discoveryMotion && environment) {
			const { from, to, at } = discoveryMotion;
			const progress = Math.min(1, (poseTime - at) / 480);
			discoveryPose = THREE.MathUtils.lerp(
				from,
				to,
				THREE.MathUtils.smoothstep(progress, 0, 1),
			);
			environment.poseDiscovery(discoveryPose);
			renderer.shadowMap.needsUpdate = true;
			if (progress === 1) discoveryMotion = null;
		}
		// Com movimento reduzido o efeito aparece parado, por isso roda nos dois casos.
		spellFx.tick(time, reducedMotion);
		if (!reducedMotion) {
			const wallTime = Date.now() / 1000;
			environment?.update(time / 1000, wallTime);
			bells?.tick(wallTime);
			arcaneCores?.tick(time / 1000);
			atmosphere?.update(time / 1000, renderer.getPixelRatio());
			water?.tick(time / 1000);
			boats?.tick(time / 1000);
			surfaceEffects?.tick(time / 1000);
			lavaGlow?.tick(time / 1000);
			roomAir?.tick(time / 1000, renderer.getPixelRatio());
			openEdge?.tick(time / 1000);
			studioAreas.tick(time);
			sceneLights.tick(time / 1000);
			hearths?.tick(time / 1000);
			vitals.tick(time);
			areaImpacts.tick(time);
			areaBurst.tick(time);
			if (pendingAttackImpact && !cameraPan.active && !actionCamera.moving) {
				const feedback = pendingAttackImpact;
				pendingAttackImpact = undefined;
				if (
					feedback === current?.attackFeedback &&
					time - feedback.started < STUDIO_CAMERA_FOCUS_MS + STUDIO_TOKEN_HIT_MS
				)
					beginAttackMotion(feedback, time);
			}
			tickProjectile(time);
			// Ao interromper o ataque, revele os PV que já foram aplicados.
			if (
				pendingDamage &&
				pendingAttackImpact !== pendingDamage &&
				attackMotion?.feedback !== pendingDamage &&
				flight?.feedback !== pendingDamage
			)
				settleDamage(time);
			attackImpacts.tick(time);
		}
		paint();
	}

	function cadence(): StudioCadence {
		if (spellFx.animating) return "interactive";
		if (reducedMotion) return "idle";
		if (
			actionCamera.moving ||
			cameraPan.active ||
			vitals.impactAnimating ||
			areaImpacts.animating ||
			areaBurst.animating ||
			attackImpacts.animating ||
			attackMotion ||
			flight ||
			miniatures.animating ||
			swinging.size ||
			furniture?.animating ||
			roofs?.animating ||
			discoveryMotion ||
			motion.size
		)
			return "interactive";
		return actionCamera.feedback ||
			environment ||
			arcaneCores ||
			water?.visible ||
			boats?.animating ||
			surfaceEffects?.animating ||
			lavaGlow?.animating ||
			roomAir?.animating ||
			hearths?.animating ||
			bells?.animating ||
			studioAreas.animating ||
			vitals.animating ||
			sceneLights.animating ||
			cutaway.animating
			? "ambient"
			: "idle";
	}

	let stopped = false;
	function stopBoard(reason: BoardFailure) {
		if (disposed || stopped) return;
		stopped = true;
		visible = false;
		renderer.domElement.style.visibility = "hidden";
		renderLoop.dispose();
		fail(reason);
	}
	function handleContextLoss(event: Event) {
		event.preventDefault();
		stopBoard("graphics");
	}
	const renderLoop = createStudioRenderLoop({
		request: (callback) => requestAnimationFrame(callback),
		cancel: (frame) => cancelAnimationFrame(frame),
		cadence,
		ambientInterval: () => graphics.ambientInterval,
		render: renderFrame,
	});
	function restoreActionCamera() {
		if (!actionCamera.feedback) return;
		actionCamera.stop(true);
		cutawayNeedsAim = true;
		renderLoop.invalidate();
	}

	function finishAttack() {
		restoreActionCamera();
		pendingAttackImpact = undefined;
		stopAttackMotion();
		flight = undefined;
		projectile.hide();
		settleDamage(performance.now());
		attackImpacts.tick(Infinity);
	}
	function syncVisibility() {
		visible = !stopped && inViewport && !document.hidden;
		if (!visible) {
			adaptiveResolution.pause();
			finishAttack();
			spellFx.stop();
		}
		renderLoop.setVisible(visible);
	}
	function syncMotionPreference(event: MediaQueryListEvent) {
		reducedMotion = event.matches;
		atmosphere?.setReducedMotion(reducedMotion);
		syncRoomAir();
		hearths?.setReducedMotion(reducedMotion);
		if (reducedMotion) {
			cameraPan.cancel();
			finishAttack();
			areaImpacts.tick(Infinity);
			areaBurst.tick(Infinity);
			studioAreas.tick(Infinity);
			vitals.tick(Infinity);
			cutawayNeedsAim = true;
		}
		renderLoop.invalidate();
	}
	motionPreference.addEventListener?.("change", syncMotionPreference);
	const visibility = new IntersectionObserver(([entry]) => {
		inViewport = entry.isIntersecting;
		syncVisibility();
	});
	document.addEventListener("visibilitychange", syncVisibility);
	syncVisibility();
	visibility.observe(host);
	environment?.update(0);
	atmosphere?.update(0, renderer.getPixelRatio());
	const image = environment
		? null
		: new THREE.TextureLoader().load(
				table.image,
				(texture) => {
					if (disposed) return;
					texture.colorSpace = THREE.SRGBColorSpace;
					texture.anisotropy = Math.min(
						8,
						renderer.capabilities.getMaxAnisotropy(),
					);
					texture.repeat.y = (table.bottom - table.top) / table.height;
					texture.offset.y = 1 - table.bottom / table.height;
					ground.map = texture;
					floor.visible = true;
					applyFloorRelief();
					windowLight?.setFloor(texture);
					ground.needsUpdate = true;
					const footprint = studioFloorBounds(
						texture.image,
						table.top,
						table.bottom,
						table.height,
					);
					if (footprint) {
						bounds.min.x = x(footprint.left * table.width);
						bounds.max.x = x(footprint.right * table.width);
						bounds.min.z = z(
							table.top + footprint.top * (table.bottom - table.top),
						);
						bounds.max.z = z(
							table.top + footprint.bottom * (table.bottom - table.top),
						);
					}
					const paved =
						!groundField && table.walls.length
							? studioPavedCells(texture.image, table)
							: undefined;
					if (paved && openSky)
						openEdge = mountStudioOpenEdge(
							scene,
							table,
							paved,
							{ width, depth },
							background,
						);
					if (paved) {
						encloseRooms(paved);
						silhouettes.occluders.scan(scene, hinged);
						syncRoomAir();
						landmarks?.updateWalls(current?.scene.walls ?? table.walls);
						renderer.shadowMap.needsUpdate = true;
					}
					if ((footprint || paved) && (overview || arrival)) fitScene();
					renderLoop.invalidate();
				},
				undefined,
				() => stopBoard("map"),
			);
	function update(state: BoardState) {
		const previous = current;
		const previousFocus = previous?.focusTurn;
		const nextFocus = state.focusTurn;
		if (
			Boolean(previous?.onMeasurePointer) !== Boolean(state.onMeasurePointer)
		) {
			down = null;
			measuringPointer = null;
		}
		if (
			marquee &&
			(!state.onMarquee || previous?.marqueeMode !== state.marqueeMode)
		) {
			stopMarquee();
			down = null;
		}
		const wallsChanged = state.scene.walls !== previous?.scene.walls;
		if (wallsChanged) lavaGlow?.updateWalls(state.scene.walls);
		const fogChanged = state.fog !== previous?.fog;
		const chestStateChanged = state.openChests !== previous?.openChests;
		const lightsChanged = state.lights !== previous?.lights;
		const discoveryPoseChanged =
			Boolean(state.discoveryOpen) !== Boolean(previous?.discoveryOpen);
		const tokensChanged = state.scene.tokens !== previous?.scene.tokens;
		const tokenAppearanceChanged =
			state.immersive !== previous?.immersive ||
			state.enemyIds !== previous?.enemyIds ||
			state.defeated !== previous?.defeated ||
			state.selected !== previous?.selected ||
			state.turnTokenId !== previous?.turnTokenId ||
			state.attackAim?.targetId !== previous?.attackAim?.targetId ||
			state.areaTargetIds !== previous?.areaTargetIds;
		let shadowChanged =
			!previous ||
			wallsChanged ||
			lightsChanged ||
			state.defeated !== previous?.defeated;
		let aimChanged =
			!previous || wallsChanged || state.defeated !== previous?.defeated;
		const animationTime = performance.now();
		const feedback = state.attackFeedback;
		const newAttack =
			feedback &&
			feedback !== previous?.attackFeedback &&
			animationTime - feedback.started < STUDIO_TOKEN_HIT_MS;
		if (pendingDamage && feedback !== pendingDamage)
			settleDamage(animationTime);
		if (
			!reducedMotion &&
			visible &&
			feedback &&
			(newAttack || attackInProgress(feedback)) &&
			(feedback.outcome === "hit" || feedback.outcome === "critical")
		) {
			// O primeiro quadro do impacto também revela os PV e, se for o caso, a queda.
			const before = previous?.scene.tokens.find(
				(token) => token.id === feedback.targetId,
			)?.vitals;
			const after = state.scene.tokens.find(
				(token) => token.id === feedback.targetId,
			)?.vitals;
			if (
				(state.defeated?.includes(feedback.targetId) &&
					!previous?.defeated?.includes(feedback.targetId)) ||
				(before && after && after.current < before.current)
			)
				pendingDamage = feedback;
		}

		if (
			(previousFocus && !nextFocus) ||
			(previous?.focusHistory && !state.focusHistory)
		) {
			cameraPan.cancel();
			pendingAttackImpact = undefined;
		}
		if (chestStateChanged) {
			const moved = furniture?.setOpenChests(
				state.openChests ?? [],
				animationTime,
				Boolean(previous?.openChests) && !reducedMotion,
			);
			shadowChanged ||= Boolean(moved);
		}
		if (fogChanged) {
			turnFogSample.x = Number.NaN;
			silhouettes.forgetFog();
			if (state.fog) {
				fog ??= mountStudioFog(
					renderer,
					camera,
					table.width,
					table.bottom - table.top,
					width,
					depth,
					background,
					table.cell,
				);
				if (!fog) {
					stopBoard("setup");
					return;
				}
				fog.update(state.fog);
				if (areaImpacts.animating) {
					for (const [id, group] of tokens) {
						if (turnPointCovered(group.position)) areaImpacts.stop(id);
					}
				}
			} else {
				fog?.dispose();
				fog = null;
			}
			windowLight?.setFogMask(fog?.maskTexture ?? null);
			areaBurst.setFogMask(fog?.maskTexture ?? null);
			spellFx.setFogMask(fog?.maskTexture ?? null);
			projectile.setFogMask(fog?.maskTexture ?? null);
		}
		const nextTactical = state.cameraMode === "tactical";
		const tacticalChanged = nextTactical !== tactical;
		if (tacticalChanged) {
			atmosphere?.setTactical(nextTactical);
			syncRoomAir(nextTactical);
		}
		if (
			!previous ||
			tacticalChanged ||
			state.tacticalGrid !== previous.tacticalGrid
		)
			tacticalGrid.update(state.tacticalGrid, nextTactical);
		const pan = state.panMode || nextTactical;
		controls.mouseButtons.LEFT = state.onMeasurePointer
			? null
			: pan
				? THREE.MOUSE.PAN
				: THREE.MOUSE.ROTATE;
		controls.touches.ONE =
			state.onMeasurePointer || (state.onMarquee && state.marqueeMode)
				? null
				: pan
					? THREE.TOUCH.PAN
					: THREE.TOUCH.ROTATE;
		const oldCue = previous?.cue;
		const discoveryTarget = state.discoveryOpen ? 1 : 0;
		if (environment && discoveryPoseChanged) {
			if (!current || reducedMotion) {
				discoveryPose = discoveryTarget;
				environment.poseDiscovery(discoveryPose);
				shadowChanged = true;
			} else {
				discoveryMotion = {
					from: discoveryPose,
					to: discoveryTarget,
					at: performance.now(),
				};
			}
		}
		if (state.rulers !== current?.rulers) rulers.update(state.rulers ?? []);
		if (state.pings !== current?.pings) pings.update(state.pings ?? []);
		if (lightsChanged || wallsChanged)
			sceneLights.update(state.lights ?? [], state.scene.walls, wallsChanged);
		if (lightsChanged && (carvedMasonry || table.theme === "crypt")) {
			const sconces =
				state.lights?.filter(({ source }) => source === "sconce") ?? [];
			if (genericWalls.updateSconces(sconces)) shadowChanged = true;
			if (
				environment &&
				"updateSconces" in environment &&
				environment.updateSconces(sconces)
			)
				shadowChanged = true;
		}
		if (wallsChanged) {
			if (environment && "updateWalls" in environment)
				environment.updateWalls(state.scene.walls);
			hearths?.updateWalls(state.scene.walls);
			landmarks?.updateWalls(state.scene.walls);
			windowLight?.updateWalls(state.scene.walls);
		}
		if (state.ambientLight !== current?.ambientLight) {
			windowLight?.updateLight(state.ambientLight ?? "bright");
			water?.updateLight(state.ambientLight ?? "bright");
			const glow =
				state.ambientLight === "dark"
					? 0.19
					: state.ambientLight === "dim"
						? 0.54
						: 1;
			const night = lightMap && glow < 1;
			if (lightMap) {
				hemisphere.color.set(
					night ? "hsl(216, 42%, 87%)" : "hsl(220, 34%, 93%)",
				);
				key.color.set(night ? "hsl(221, 55%, 82%)" : "hsl(34, 78%, 83%)");
			}
			// Na cripta o preenchimento é baixo e neutro: a tocha desenha a sala.
			const gloom = night && carvedMasonry ? 0.66 : 1;
			if (night && carvedMasonry) hemisphere.color.set("hsl(222, 22%, 82%)");
			hemisphere.intensity = baseFill * glow * (night ? 0.78 : 1) * gloom;
			key.intensity = baseKey * glow * (night ? 0.82 : 1) * gloom;
			if (openSky) {
				const sky = skies[state.ambientLight ?? "bright"];
				hemisphere.color.set(sky.above);
				hemisphere.groundColor.set(sky.below);
				hemisphere.intensity = baseFill * sky.fill;
				key.color.set(sky.sun);
				key.intensity = baseKey * sky.strength;
				key.position.set(...sky.from);
				shadowChanged = true;
			}
		}
		if (state.moveRange !== current?.moveRange)
			moveRange.update(state.moveRange ?? null);
		if (state.movePreview !== current?.movePreview)
			movePreview.update(state.movePreview ?? null);
		current = state;
		if (!previous || state.areas !== previous.areas)
			studioAreas.update(state.areas ?? [], animationTime, reducedMotion);
		if (wallsChanged) {
			function swing(leaf: THREE.Group, angle: number) {
				if (!previous || reducedMotion) {
					if (leaf.rotation.y !== angle) shadowChanged = true;
					leaf.rotation.y = angle;
					swinging.delete(leaf);
				} else if ((swinging.get(leaf)?.to ?? leaf.rotation.y) !== angle)
					swinging.set(leaf, {
						from: leaf.rotation.y,
						to: angle,
						started: animationTime,
					});
			}
			const previousOpenings = new Map(
				previous?.scene.walls.filter(isOpenable).map((wall) => [wall.id, wall]),
			);
			let openingSoundPlayed = false;
			for (const wall of state.scene.walls) {
				if (!isOpenable(wall)) continue;
				const aperture = wall.isOpen ? Math.PI * 0.48 : 0;
				const prior = previousOpenings.get(wall.id);
				if (
					visible &&
					!openingSoundPlayed &&
					prior &&
					prior.kind === wall.kind &&
					Boolean(prior.isOpen) !== Boolean(wall.isOpen)
				) {
					const point = doorIconCenter(wall);
					if (
						!openingCovered(point) &&
						insideCamera(project(point).project(camera))
					) {
						playOpeningAudio(
							wall.kind === "window" ? "window" : "door",
							Boolean(wall.isOpen),
						);
						openingSoundPlayed = true;
					}
				}
				if (wall.kind === "door") {
					const gate = boardWalls.doors.get(wall.id);
					if (gate) swing(gate, aperture);
				} else if (wall.kind === "window") {
					const pair = genericWalls.windows.get(wall.id);
					if (!pair) continue;
					swing(pair[0], aperture);
					swing(pair[1], -aperture);
				}
			}
		}
		if (tokensChanged || tokenAppearanceChanged || fogChanged) {
			const present = new Set(state.scene.tokens.map(({ id }) => id));
			for (const [id, group] of tokens) {
				if (present.has(id)) continue;
				aimChanged = true;
				shadowChanged = true;
				group.removeFromParent();
				removePortrait(id);
				vitals.remove(id);
				fallenMarks.remove(id);
				areaImpacts.stop(id);
				attackImpacts.stop(id);
				statuses.remove(id);
				tokens.delete(id);
				const miniature = appearance.get(id);
				silhouettes.remove(id);
				if (miniature) miniatures.remove(miniature);
				appearance.delete(id);
				motion.delete(id);
			}
			for (const token of state.scene.tokens) {
				let group = tokens.get(token.id);
				const wasMounted = Boolean(group);
				const destination = project(token.point);
				destination.y = studioElevationInWorld(
					token.elevation ?? 0,
					(state.scene.elevationPxPerMeter ?? table.cell / 1.5) * scale,
				);
				if (!group) {
					aimChanged = true;
					shadowChanged = true;
					const miniature = miniatures.create(token.id, token.figure);
					appearance.set(token.id, miniature);
					silhouettes.add(token.id, miniature);
					group = miniature.group;
					tokens.set(token.id, group);
					group.position.copy(destination);
					scene.add(group);
				} else {
					const running = motion.get(token.id);
					const newRoute = token.travelPath
						? token.travelPath !== running?.route
						: running?.travel && !destination.equals(running.end);
					const travel =
						!reducedMotion && newRoute
							? studioTokenTravel(
									token.travelPath,
									group.position,
									destination,
									running?.end,
									project,
									table.cell * scale,
									running?.travel
										? { travel: running.travel, progress: running.progress }
										: undefined,
								)
							: null;
					if (running) running.facing = token.facing;
					if (
						(reducedMotion && running) ||
						travel ||
						!destination.equals(running?.end ?? group.position)
					) {
						if (reducedMotion) {
							if (motion.delete(token.id)) {
								const piece = appearance.get(token.id);
								if (piece) miniatures.setTravelPose(piece, 0, 1, false);
							}
							group.position.copy(destination);
							aimChanged = true;
							shadowChanged = true;
						} else
							motion.set(token.id, {
								start: group.position.clone(),
								end: destination,
								at: performance.now(),
								duration: travel?.duration ?? 160,
								travel,
								progress: 0,
								initialHeading:
									attackMotion?.feedback.attackerId === token.id
										? attackMotion.restFacing
										: (appearance.get(token.id)?.body.rotation.y ?? 0),
								route: travel ? token.travelPath : undefined,
								facing: token.facing,
							});
					}
				}
				const defeated = state.defeated?.includes(token.id) ?? false;
				const fallen = defeated || Boolean(token.fallen);
				const size =
					(token.sizeCells === undefined
						? environment
							? 1.28
							: 1
						: Math.max(0.24, table.cell * scale * token.sizeCells)) *
					(token.viewerHidden ? 0.82 : 1);
				if (group.scale.x !== size) {
					group.scale.setScalar(size);
					aimChanged = true;
					shadowChanged = true;
				}
				setPortrait(token.id, group, token.portrait);
				const miniature = appearance.get(token.id);
				if (miniature) {
					shadowChanged =
						miniatures.setFigure(miniature, token.figure) || shadowChanged;
					shadowChanged =
						miniatures.setProne(
							miniature,
							(fallen && pendingDamage?.targetId !== token.id) ||
								token.conditions?.includes("caido") === true,
							portraits.get(token.id)?.sprite,
							animationTime,
							wasMounted && !reducedMotion,
						) || shadowChanged;
					if (
						!motion.has(token.id) &&
						miniatures.setFacing(miniature, token.facing)
					)
						shadowChanged = true;
					// Mantém os aros acima das pedras do piso até nos tokens pequenos.
					const markerHeight = Math.max(0.044, 0.073 / size);
					miniature.selected.position.y = markerHeight;
					miniature.turn.position.y = markerHeight;
					miniature.target.position.y = markerHeight;
					miniature.area.position.y = markerHeight;
					miniature.selected.visible =
						!defeated &&
						(typeof state.selected === "string"
							? token.id === state.selected
							: state.selected.includes(token.id));
					const enemy = state.enemyIds?.has(token.id) ?? false;
					miniatures.setEnemy(miniature, enemy);
					vitals.setEnemy(token.id, enemy);
					miniature.turn.visible = !defeated && token.id === state.turnTokenId;
					miniature.target.visible =
						!defeated && token.id === state.attackAim?.targetId;
					miniature.area.visible =
						!defeated && (state.areaTargetIds?.has(token.id) ?? false);
					silhouettes.update(
						token.id,
						miniature.selected.visible
							? "selected"
							: miniature.turn.visible
								? "turn"
								: enemy || miniature.target.visible
									? "enemy"
									: "neutral",
					);
				}
				statuses.updateConditions(token.id, group, token.conditions);
				if (destination.y > 0) statuses.ensureElevationGuide(token.id, group);
				if (pendingDamage?.targetId !== token.id) {
					updateTokenVitals(token, group);
					fallenMarks.set(token.id, group, token.fallen);
				}
			}
		}
		if (tokensChanged || tokenAppearanceChanged) {
			const actor = state.scene.tokens.find(
				({ id }) => id === state.turnTokenId,
			);
			turnLabel?.setActor(actor?.name, actor && tokens.get(actor.id));
		}
		if (
			state.aimMarkers !== previous?.aimMarkers ||
			(state.aimMarkers && (tokensChanged || tokenAppearanceChanged))
		)
			aimMarkers.update(state.aimMarkers, tokens, state.attackAim?.targetId);
		const cast = state.spellCast;
		if (cast?.id !== previous?.spellCast?.id) {
			if (!cast) spellFx.stop();
			else if (visible) {
				// Os alvos já vêm filtrados. Peça fora da cena montada também não entra.
				const spot = (id: string): FxPoint | null => {
					const group = tokens.get(id);
					if (!group?.visible) return null;
					const cell = table.cell * scale;
					return [
						group.position.x / cell,
						group.position.y / cell + 0.75,
						group.position.z / cell,
					];
				};
				const origin = spot(cast.casterTokenId);
				const targets = cast.targetTokenIds
					.map(spot)
					.filter((point) => point !== null);
				if (origin && (targets.length || !cast.targetTokenIds.length))
					spellFx.play({
						id: cast.id,
						fx: cast.fx,
						startedAt: cast.startedAt,
						scene: {
							origin,
							targets,
							seed: seedOf(cast.id),
							projectiles: cast.projectiles,
							tone: cast.tone,
						},
					});
			}
		}
		const impact = state.areaImpact;
		if (
			!reducedMotion &&
			visible &&
			impact &&
			impact.id !== previous?.areaImpact?.id
		) {
			const wave = areaWave(impact.footprint, impact.effect);
			if (animationTime - impact.startedAt < wave.duration) {
				if (impact.footprint)
					areaBurst.burst(impact.footprint, impact.startedAt, impact.effect);
				const affected = new Set(impact.tokenIds);
				for (const token of state.scene.tokens) {
					if (
						!affected.has(token.id) ||
						fog?.pointCovered(
							{ x: token.point.x, y: token.point.y - table.top },
							"combat",
						)
					)
						continue;
					const group = tokens.get(token.id);
					if (
						group?.visible &&
						insideCamera(project(token.point).project(camera))
					)
						areaImpacts.pulse(token.id, group, "area", impact.startedAt, {
							color: wave.color,
							delay: wave.delayAt(token.point),
							duration: wave.duration,
						});
				}
			}
		}

		const turnChanged =
			nextFocus?.key !== previousFocus?.key ||
			nextFocus?.tokenId !== previousFocus?.tokenId;
		const shot = actionCamera.feedback;
		if (shot) {
			const source = tokens.get(shot.attackerId);
			const destination = tokens.get(shot.targetId);
			const follow = nextFocus && tokens.get(nextFocus.tokenId);
			if (turnChanged || !follow?.visible || turnPointCovered(follow.position))
				actionCamera.cancelNextFocus();
			const hidden =
				!source || !destination || !canShowAttack(shot, source, destination);
			if (hidden && pendingAttackImpact === shot)
				pendingAttackImpact = undefined;
			if (
				!state.actionCamera ||
				turnChanged ||
				nextTactical ||
				state.panMode ||
				state.onMeasurePointer ||
				state.focusHistory ||
				hidden
			)
				restoreActionCamera();
		}
		if (turnChanged) {
			pendingTurnFocus = Boolean(nextFocus);
			discardAttackView();
		}
		const cameraAvailable =
			!state.focusHistory &&
			!state.panMode &&
			!down &&
			measuringPointer === null &&
			!orbiting;
		// Na mesa de teste o resultado do inimigo e o turno seguinte podem
		// chegar juntos. O foco do próximo turno aguarda o fim do gesto.
		let actionFramed = false;
		if (
			newAttack &&
			feedback.outcome !== "targeted" &&
			state.actionCamera &&
			visible &&
			!reducedMotion &&
			!nextTactical &&
			!tactical &&
			cameraAvailable &&
			!state.onMeasurePointer &&
			!marquee &&
			nextFocus &&
			(nextFocus.tokenId === feedback.attackerId ||
				previousFocus?.tokenId === feedback.attackerId)
		) {
			const source = tokens.get(feedback.attackerId);
			const destination = tokens.get(feedback.targetId);
			const nextActor = turnChanged ? tokens.get(nextFocus.tokenId) : undefined;
			const nextPoint =
				nextActor?.visible && !turnPointCovered(nextActor.position)
					? nextActor.position
					: undefined;
			if (
				source &&
				destination &&
				canShowAttack(feedback, source, destination) &&
				!motion.has(feedback.attackerId) &&
				!motion.has(feedback.targetId)
			) {
				actionFramed = actionCamera.start(
					feedback,
					source,
					destination,
					animationTime,
					controls.maxZoom,
					nextPoint,
				);
				if (actionFramed) {
					cameraPan.cancel();
					if (nextPoint) pendingTurnFocus = false;
					invalidateCutaway();
				}
			}
		}
		if (
			nextFocus &&
			pendingTurnFocus &&
			(turnChanged || fogChanged || tokensChanged)
		) {
			const nextToken = state.scene.tokens.find(
				({ id }) => id === nextFocus.tokenId,
			);
			if (nextToken && !openingCovered(nextToken.point)) {
				pendingTurnFocus = false;
				if (cameraAvailable && !actionFramed) {
					const { frameIds, tokenId } = nextFocus;
					if (
						frameIds &&
						(!previousFocus || previousFocus.encounter !== nextFocus.encounter)
					)
						frameCombatants(frameIds, state.scene.tokens);
					else if (!frameIds || !comfortablyInView(tokenId))
						focusPoint(nextToken.point);
				}
			}
		}

		const framedAttack =
			actionFramed ||
			Boolean(
				newAttack &&
					cameraAvailable &&
					nextFocus?.tokenId === feedback.attackerId &&
					focusActorPair(
						feedback.attackerId,
						feedback.targetId,
						feedback.outcome === "targeted" || tactical ? "track" : "approach",
					),
			);
		if (
			!reducedMotion &&
			visible &&
			newAttack &&
			(feedback.outcome !== "targeted" || feedback.projectile)
		) {
			// O efeito tem sua duração inteira depois que a câmera aproxima o alvo.
			if (framedAttack && (cameraPan.active || actionCamera.moving))
				pendingAttackImpact = feedback;
			else {
				beginAttackMotion(feedback, animationTime);
				if (pendingDamage === feedback && !attackMotion && !flight)
					settleDamage(animationTime);
			}
		}

		if (reducedMotion && newAttack && feedback.outcome !== "targeted") {
			const attacker = tokens.get(feedback.attackerId);
			const target = tokens.get(feedback.targetId);
			if (
				attacker &&
				target &&
				canShowAttack(feedback, attacker, target) &&
				insideCamera(attackLabelPoint.copy(target.position).project(camera))
			)
				playCombatAudio(feedback.outcome);
		}

		if (previous && visible && state.outcomes !== previous.outcomes) {
			for (const outcome of state.outcomes ?? []) {
				const group = tokens.get(outcome.tokenId);
				if (group && !previous.outcomes?.includes(outcome))
					vitals.showOutcome(outcome.tokenId, group, outcome);
			}
			renderLoop.invalidate();
		}

		const cue = state.cue;
		effects.visible = Boolean(cue);
		if (cue) {
			const radius = (cue.radius || table.cell * 0.44) * scale;
			effects.position.copy(project(cue.point));
			effects.position.y = 0.12;
			area.scale.setScalar(radius);
			rim.scale.copy(area.scale);
			area.material.color.set(
				cue.kind === "invalid" ? "hsl(355, 77%, 56%)" : "hsl(262, 88%, 72%)",
			);
			rim.material.color.copy(area.material.color);
			area.material.opacity = 0.28;
			rim.material.opacity = 0.9;
		}
		const history = state.focusHistory;
		if (history && history.id !== previous?.focusHistory?.id) {
			const frame = new THREE.Box3()
				.setFromPoints([project(history.from), project(history.to)])
				.expandByScalar(table.cell * scale * 0.8);
			focusFrame(frame);
		}

		if (shadowChanged) renderer.shadowMap.needsUpdate = true;
		if (tacticalChanged) {
			discardAttackView();
			if (nextTactical)
				orbitOffset = camera.position.clone().sub(controls.target);
			tactical = nextTactical;
			controls.enableRotate = !tactical;
			controls.screenSpacePanning = !tactical;
			camera.position
				.copy(controls.target)
				.add(
					tactical ? studioTacticalOffset(orbitOffset.length()) : orbitOffset,
				);
			if (overview || arrival) fitScene();
			else controls.update();
		}
		if (
			previous &&
			previous.immersive !== state.immersive &&
			(overview || arrival)
		)
			fitScene();
		if (previous && !sameFocus(state.initialFocus, previous.initialFocus)) {
			takeCamera();
			overview = !state.initialFocus;
			arrival = state.initialFocus ? project(state.initialFocus) : undefined;
			fitScene();
		}
		if (
			aimChanged ||
			fogChanged ||
			tacticalChanged ||
			state.turnTokenId !== previous?.turnTokenId ||
			state.attackAim?.attackerId !== previous?.attackAim?.attackerId ||
			state.attackFeedback !== previous?.attackFeedback ||
			state.lowWalls !== previous?.lowWalls ||
			state.showRoofs !== previous?.showRoofs
		)
			invalidateCutaway();
		else if (
			tokensChanged ||
			shadowChanged ||
			tokenAppearanceChanged ||
			state.aimMarkers !== previous?.aimMarkers ||
			state.attackAim?.obstructed !== previous?.attackAim?.obstructed ||
			state.attackAim?.previewFrom !== previous?.attackAim?.previewFrom ||
			discoveryPoseChanged ||
			chestStateChanged ||
			state.cue !== oldCue ||
			state.areaImpact !== previous?.areaImpact ||
			state.spellCast !== previous?.spellCast ||
			state.ambientLight !== previous?.ambientLight ||
			state.rulers !== previous?.rulers ||
			state.pings !== previous?.pings ||
			state.areas !== previous?.areas ||
			state.moveRange !== previous?.moveRange ||
			state.movePreview !== previous?.movePreview ||
			state.discoveries !== previous?.discoveries ||
			state.tacticalGrid !== previous?.tacticalGrid
		)
			renderLoop.invalidate();
	}
	const ray = new THREE.Raycaster();
	const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
	let down: { pointerId: number; x: number; y: number } | null = null;
	let measuringPointer: number | null = null;
	let marquee: {
		pointerId: number;
		x: number;
		y: number;
		moved: boolean;
		ownsCapture: boolean;
	} | null = null;

	function stopMarquee() {
		const press = marquee;
		if (!press) return;
		marquee = null;
		marqueeBox.hidden = true;
		if (press.ownsCapture) {
			controls.enabled = true;
			const canvas = renderer.domElement;
			if (canvas.hasPointerCapture(press.pointerId))
				canvas.releasePointerCapture(press.pointerId);
		}
	}

	function marqueeRect(event: PointerEvent, press: { x: number; y: number }) {
		const bounds = renderer.domElement.getBoundingClientRect();
		return {
			x0: press.x - bounds.left,
			y0: press.y - bounds.top,
			x1: event.clientX - bounds.left,
			y1: event.clientY - bounds.top,
			width: bounds.width,
			height: bounds.height,
		};
	}

	function isMarqueeDrag(event: PointerEvent, press: { x: number; y: number }) {
		return Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5;
	}

	function selectInsideMarquee(rect: ReturnType<typeof marqueeRect>) {
		const anchors = [];
		for (const [id, group] of tokens) {
			if (
				!group.visible ||
				current?.defeated?.includes(id) ||
				fog?.pointCovered({
					x: (group.position.x + width / 2) / scale,
					y: (group.position.z + depth / 2) / scale,
				})
			)
				continue;
			const center = group.position.clone();
			center.y += group.scale.y * 0.2;
			anchors.push({ id, center });
		}
		return studioMarqueeHits(camera, anchors, rect);
	}

	function pointerDown(event: PointerEvent) {
		if (!event.isPrimary) {
			stopMarquee();
			down = null;
			cancelMeasurement(event);
			return;
		}
		if (current?.onMeasurePointer && event.button === 0) {
			measuringPointer = event.pointerId;
			readPointer(event);
			current.onMeasurePointer("down", projectedPoint(), event);
			return;
		}
		if (!current?.panMode && event.button === 0) {
			down = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
			current?.onHover?.(null);
			if (
				current?.onMarquee &&
				(current.marqueeMode ||
					(event.pointerType === "mouse" && event.shiftKey))
			) {
				// OrbitControls acompanha o primeiro dedo, mesmo sem ação de câmera
				// de um dedo, para poder iniciar a pinça assim que chegar o segundo.
				const ownsCapture = event.pointerType !== "touch";
				marquee = { ...down, moved: false, ownsCapture };
				if (ownsCapture) {
					controls.enabled = false;
					renderer.domElement.setPointerCapture(event.pointerId);
				}
			}
		}
	}
	function readPointer(event: PointerEvent) {
		const rect = renderer.domElement.getBoundingClientRect();
		camera.updateMatrixWorld();
		ray.setFromCamera(
			new THREE.Vector2(
				((event.clientX - rect.left) / rect.width) * 2 - 1,
				1 - ((event.clientY - rect.top) / rect.height) * 2,
			),
			camera,
		);
	}
	function projectedPoint() {
		const point = ray.ray.intersectPlane(groundPlane, new THREE.Vector3());
		return point
			? {
					x: (point.x + width / 2) / scale,
					y: (point.z + depth / 2) / scale + table.top,
				}
			: null;
	}
	function pointerMove(event: PointerEvent) {
		if (marquee?.pointerId === event.pointerId) {
			if (!marquee.moved && !isMarqueeDrag(event, marquee)) return;
			marquee.moved = true;
			const rect = marqueeRect(event, marquee);
			marqueeBox.hidden = false;
			marqueeBox.style.left = `${Math.min(rect.x0, rect.x1)}px`;
			marqueeBox.style.top = `${Math.min(rect.y0, rect.y1)}px`;
			marqueeBox.style.width = `${Math.abs(rect.x1 - rect.x0)}px`;
			marqueeBox.style.height = `${Math.abs(rect.y1 - rect.y0)}px`;
			return;
		}
		if (current?.onMeasurePointer) {
			if (
				event.pointerId === measuringPointer ||
				(event.pointerType === "mouse" && event.buttons === 0)
			) {
				readPointer(event);
				current.onMeasurePointer("move", projectedPoint(), event);
			}
			return;
		}
		if (down || !current?.onHover || event.pointerType !== "mouse") return;
		readPointer(event);
		current.onHover(visibleWindow()?.point ?? projectedPoint());
	}
	function openingCovered(point: WallPoint) {
		return fog?.pointCovered({ x: point.x, y: point.y - table.top });
	}

	function visibleWindow() {
		const opening = current?.pickOpenings
			? genericWalls.hitWindow(ray)
			: undefined;
		return opening && !openingCovered(opening.point) ? opening : undefined;
	}

	function pointerLeave() {
		current?.onHover?.(null);
	}
	function cancelMeasurement(event: PointerEvent) {
		if (measuringPointer === null) return;
		measuringPointer = null;
		current?.onMeasurePointer?.("cancel", null, event);
	}

	function pointerCancel(event: PointerEvent) {
		if (marquee?.pointerId === event.pointerId) stopMarquee();
		if (down?.pointerId === event.pointerId) down = null;
		if (measuringPointer === event.pointerId) cancelMeasurement(event);
	}

	function cancelMarqueeOnEscape(event: KeyboardEvent) {
		if (!marquee || event.key !== "Escape" || event.defaultPrevented) return;
		event.preventDefault();
		stopMarquee();
		down = null;
	}

	function lostPointerCapture(event: PointerEvent) {
		pointerCancel(event);
	}

	function pointerUp(event: PointerEvent) {
		const marqueeTap = marquee?.pointerId === event.pointerId;
		if (marquee && marqueeTap) {
			const press = marquee;
			stopMarquee();
			if (press.moved || isMarqueeDrag(event, press)) {
				down = null;
				current?.onMarquee?.(selectInsideMarquee(marqueeRect(event, press)));
				return;
			}
		}
		if (current?.onMeasurePointer) {
			if (event.pointerId === measuringPointer) {
				measuringPointer = null;
				readPointer(event);
				current.onMeasurePointer("up", projectedPoint(), event);
			}
			return;
		}
		if (down?.pointerId !== event.pointerId) return;
		const start = down;
		down = null;
		if (
			!current ||
			current.panMode ||
			!event.isPrimary ||
			event.button !== 0 ||
			Math.hypot(start.x - event.clientX, start.y - event.clientY) > 5
		)
			return;
		readPointer(event);
		if (
			!current.onLight &&
			!current.onToken &&
			!current.onPoint &&
			!current.onOpening
		)
			return;
		if (current.onLight) {
			const light = sceneLights.hit(ray);
			if (light) {
				current.onLight(light);
				return;
			}
		}
		const hit = ray
			.intersectObjects(
				[...tokens]
					.filter(
						([id, group]) => group.visible && !current?.defeated?.includes(id),
					)
					.map(([, group]) => group),
			)
			.find(({ object }) => object.visible);
		const hitId = hit?.object.parent?.userData.tokenId;
		const door =
			!marqueeTap && current.pickOpenings ? pickDoor(ray) : undefined;
		const doorCovered = door && openingCovered(door.point);
		if (current.onOpening && !marqueeTap) {
			const window = visibleWindow();
			const visibleDoor = doorCovered ? undefined : door;
			const opening =
				window && (!visibleDoor || window.distance < visibleDoor.distance)
					? window
					: visibleDoor;
			if (opening && (!hit || opening.distance < hit.distance)) {
				current.onOpening(opening.id);
				return;
			}
		}
		if (door && !doorCovered && (!hit || door.distance < hit.distance)) {
			current.onPoint?.(door.point, event.pointerType, doorCovered);
			return;
		}
		if (
			hit &&
			typeof hitId === "string" &&
			!fog?.pointCovered({
				x: (hit.point.x + width / 2) / scale,
				y: (hit.point.z + depth / 2) / scale,
			})
		) {
			current.onToken?.(
				hitId,
				event.shiftKey || event.ctrlKey || event.metaKey,
			);
			return;
		}
		if (!hit && current.onToken) {
			const rect = renderer.domElement.getBoundingClientRect();
			const concealed = silhouettes.pick(
				{ x: event.clientX - rect.left, y: event.clientY - rect.top },
				event.pointerType === "touch",
				// Quem já está escolhido não rouba o toque que o move para o lado.
				(id) =>
					!current?.defeated?.includes(id) &&
					!appearance.get(id)?.selected.visible,
			);
			if (concealed) {
				current.onToken(
					concealed,
					event.shiftKey || event.ctrlKey || event.metaKey,
				);
				return;
			}
		}
		if (marqueeTap) return;
		const point = visibleWindow()?.point ?? projectedPoint();
		if (point)
			current.onPoint?.(
				point,
				event.pointerType,
				fog?.pointCovered({ x: point.x, y: point.y - table.top }),
			);
	}
	window.addEventListener("keydown", cancelMarqueeOnEscape);
	renderer.domElement.addEventListener("pointerdown", pointerDown, true);
	renderer.domElement.addEventListener("pointerup", pointerUp);
	renderer.domElement.addEventListener("pointermove", pointerMove);
	renderer.domElement.addEventListener("pointerleave", pointerLeave);
	renderer.domElement.addEventListener("pointercancel", pointerCancel);
	renderer.domElement.addEventListener(
		"lostpointercapture",
		lostPointerCapture,
	);

	function fitScene() {
		if (!host.clientWidth || !host.clientHeight) return;
		const offset = tactical
			? studioTacticalOffset(orbitOffset.length())
			: orbitOffset;
		const insets = campaignOverviewInsets(host);
		const overviewPose = studioOverviewPose(
			bounds,
			offset,
			arrival,
			{ width: host.clientWidth, height: host.clientHeight },
			insets,
			overviewOutline,
			overviewControls(host),
		);
		// No celular, o mapa inteiro deixaria quem chega do tamanho de um ponto.
		const phone = host.clientWidth < PHONE_WIDTH;
		const near =
			((arriveClose
				? phone
					? CLOSE_ARRIVAL_CELLS
					: WIDE_ARRIVAL_CELLS
				: ARRIVAL_CELLS) *
				table.cell *
				scale *
				host.clientHeight) /
			(2 * host.clientWidth);
		const { target, halfHeight } =
			arrival &&
			(arriveClose || (phone && !insets)) &&
			near < overviewPose.halfHeight
				? { target: arrival, halfHeight: near }
				: overviewPose;
		controls.target.copy(target);
		camera.position.copy(controls.target).add(offset);
		camera.zoom = frustumHeight / halfHeight;
		controls.minZoom = Math.min(0.12, camera.zoom);
		camera.updateProjectionMatrix();
		controls.update();
		invalidateCutaway();
	}

	function discardAttackView() {
		if (!attackView) return;
		attackView = undefined;
		onAttackViewAvailable(false);
	}

	function takeCamera(preserveAttackView = false) {
		if (actionCamera.feedback) {
			actionCamera.stop(false);
			invalidateCutaway();
		}
		if (!preserveAttackView) discardAttackView();
		inspectedRegion = undefined;
		overview = false;
		arrival = undefined;
		cameraPan.cancel();
		pendingAttackImpact = undefined;
	}

	controls.minZoom = Math.min(0.12, camera.zoom);
	controls.maxZoom = 5;
	function syncCanvasResolution() {
		const { clientWidth, clientHeight } = host;
		if (!clientWidth || !clientHeight) return;
		const ratio =
			studioDrawingRatio(
				graphics,
				clientWidth,
				clientHeight,
				window.devicePixelRatio,
			) * adaptiveResolution.scale;
		renderer.setDrawingBufferSize(clientWidth, clientHeight, ratio);
		surfaceEffects?.setPixelRatio(ratio);
		silhouettes.resize(clientWidth, clientHeight);
		fog?.resize();
	}

	let drawnHeight = 0;
	function resize() {
		restoreActionCamera();
		const { clientWidth, clientHeight } = host;
		if (!clientWidth || !clientHeight) return;
		const ratio = clientWidth / clientHeight;
		camera.left = -frustumHeight * ratio;
		camera.right = frustumHeight * ratio;
		camera.top = frustumHeight;
		camera.bottom = -frustumHeight;
		if (overview || arrival) fitScene();
		else if (drawnHeight && drawnHeight !== clientHeight) {
			// A câmera ortográfica mantém a altura do mundo. Quando o painel do
			// encontro ou o giro do aparelho encolhe o mapa, o ponto focado
			// manteria o centro e perderia tamanho. Preserve a escala em pixels.
			camera.zoom = THREE.MathUtils.clamp(
				(camera.zoom * drawnHeight) / clientHeight,
				controls.minZoom,
				controls.maxZoom,
			);
		}
		drawnHeight = clientHeight;
		camera.updateProjectionMatrix();
		syncCanvasResolution();
		invalidateCutaway();
	}
	const observer = new ResizeObserver(resize);
	observer.observe(host);
	let orbiting = false;
	const gesturePosition = new THREE.Vector3();
	let gestureZoom = camera.zoom;
	function startOrbit() {
		adaptiveResolution.pause();
		orbiting = true;
		gesturePosition.copy(camera.position);
		gestureZoom = camera.zoom;
		takeCamera(true);
	}
	function stopOrbit() {
		orbiting = false;
	}
	function handleCameraChange() {
		if (
			orbiting &&
			(camera.position.distanceToSquared(gesturePosition) >= 1e-8 ||
				camera.zoom !== gestureZoom)
		)
			discardAttackView();
		invalidateCutaway();
	}
	controls.addEventListener("change", handleCameraChange);
	controls.addEventListener("start", startOrbit);
	controls.addEventListener("end", stopOrbit);
	renderer.domElement.addEventListener("webglcontextlost", handleContextLoss);
	resize();
	updateAnimationView();
	function focusFrame(
		frame: THREE.Box3,
		maxZoom = controls.maxZoom,
		minimumZoom = 0,
		attack?: "manual" | "track" | "approach",
	) {
		if (!host.clientWidth || !host.clientHeight) return;
		const center = frame.getCenter(new THREE.Vector3());
		const rememberAttackView = Boolean(attack);
		const visible =
			attack === "manual" ? mobileAttackViewport(host, true) : null;
		const height = visible?.height ?? host.clientHeight;
		const requiredHeight =
			(studioOverviewHeight(
				frame,
				center,
				camera.position.clone().sub(controls.target),
				host.clientWidth / height,
			) *
				host.clientHeight) /
			height;
		const zoom = THREE.MathUtils.clamp(
			frustumHeight / requiredHeight,
			controls.minZoom,
			maxZoom,
		);
		if (zoom < minimumZoom) return false;
		if (visible) {
			// O eixo vertical da tela depende da órbita, mesmo na vista de cima.
			const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
			center.addScaledVector(
				up,
				(visible.offsetY * 2 * frustumHeight) / (zoom * host.clientHeight),
			);
		}
		if (
			rememberAttackView &&
			!attackView &&
			(controls.target.distanceToSquared(center) >= 1e-8 ||
				camera.zoom !== zoom)
		) {
			attackView = { target: controls.target.clone(), zoom: camera.zoom };
			onAttackViewAvailable(true);
		}
		takeCamera(rememberAttackView);
		cameraPan.focus(center, performance.now(), !reducedMotion, zoom);
		invalidateCutaway();
		return true;
	}

	function focusActorPair(
		attackerId: string,
		targetId: string,
		auto?: "track" | "approach",
	) {
		if (!host.clientWidth || !host.clientHeight) return;
		const attacker = tokens.get(attackerId);
		const target = tokens.get(targetId);
		if (!attacker?.visible || !target?.visible) return;
		camera.updateMatrixWorld();
		const alreadyFramed = [attacker, target].every(({ position, scale }) => {
			attackLabelPoint.copy(position).project(camera);
			if (Math.abs(attackLabelPoint.x) > 0.84 || attackLabelPoint.y < -0.82)
				return false;
			attackLabelPoint.copy(position).y += scale.y * 1.85;
			attackLabelPoint.project(camera);
			return insideCamera(attackLabelPoint) && attackLabelPoint.y <= 0.78;
		});
		if (alreadyFramed && auto === "track") return;
		const frame = new THREE.Box3();
		for (const { position, scale: size } of [attacker, target]) {
			if (turnPointCovered(position)) return;
			const radius = size.x * 0.6;
			frame.expandByPoint(
				new THREE.Vector3(position.x - radius, position.y, position.z - radius),
			);
			frame.expandByPoint(
				new THREE.Vector3(
					position.x + radius,
					position.y + size.y * 1.85,
					position.z + radius,
				),
			);
		}
		let maxZoom = auto ? camera.zoom : controls.maxZoom;
		if (auto === "approach")
			maxZoom = Math.max(camera.zoom, Math.min(3.1, camera.zoom * 1.45));
		// Uma dupla já legível só merece novo movimento quando a aproximação é perceptível.
		const minimumZoom = auto && alreadyFramed ? camera.zoom * 1.18 : 0;
		return focusFrame(frame, maxZoom, minimumZoom, auto ?? "manual");
	}

	function comfortablyInView(id: string) {
		// Em plena viagem, o quadro de agora não diz onde a câmera vai parar.
		if (cameraPan.active) return false;
		const actor = tokens.get(id);
		if (!actor?.visible) return false;
		camera.updateMatrixWorld();
		attackLabelPoint.copy(actor.position).project(camera);
		return (
			Math.abs(attackLabelPoint.x) < 0.8 &&
			attackLabelPoint.y > -0.72 &&
			attackLabelPoint.y < 0.6
		);
	}

	function frameCombatants(
		ids: readonly string[],
		placed: readonly { id: string; point: WallPoint }[],
	) {
		const frame = new THREE.Box3();
		for (const { id, point } of placed) {
			if (!ids.includes(id)) continue;
			const actor = tokens.get(id);
			// A miniatura pode ainda estar a caminho: vale a casa de destino.
			const place = project(point);
			// Uma peça sob a névoa não entra no quadro, para não se denunciar.
			if (!actor?.visible || turnPointCovered(place)) continue;
			frame.expandByPoint(place);
			frame.expandByPoint(
				attackLabelPoint.copy(place).setY(place.y + actor.scale.y * 1.6),
			);
		}
		if (frame.isEmpty()) return;
		const margin = table.cell * scale;
		frame.min.x -= margin;
		frame.min.z -= margin;
		frame.max.x += margin;
		frame.max.z += margin;
		focusFrame(frame, 3.1);
	}

	const cameraControls: StudioCameraControls = {
		zoomBy(factor) {
			takeCamera();
			const next = THREE.MathUtils.clamp(
				camera.zoom * factor,
				controls.minZoom,
				controls.maxZoom,
			);
			if (next === camera.zoom) return;
			camera.zoom = next;
			camera.updateProjectionMatrix();
			invalidateCutaway();
		},
		reframe() {
			takeCamera();
			overview = true;
			orbitOffset = defaultOffset.clone();
			fitScene();
		},
		pointOnScreen(point) {
			camera.updateMatrixWorld();
			return insideCamera(project(point).project(camera));
		},
		focus: focusPoint,
		keepInView(point) {
			camera.updateMatrixWorld();
			const { x, y } = project(point).project(camera);
			// O cabeçalho e a faixa tomam mais altura do que as laterais.
			if (Math.abs(x) > 0.6 || Math.abs(y) > 0.4) focusPoint(point);
		},
		focusRegion(from, to) {
			const start = project(from);
			const end = project(to);
			end.y = Math.min(2.6, table.cell * scale * 2);
			if (focusFrame(new THREE.Box3().setFromPoints([start, end]))) {
				inspectedRegion = start.lerp(end, 0.5);
			}
		},
		focusTokens(attackerId, targetId) {
			focusActorPair(attackerId, targetId);
		},
		restoreAttackView() {
			const view = attackView;
			if (!view) return;
			takeCamera();
			cameraPan.focus(
				view.target,
				performance.now(),
				!reducedMotion,
				view.zoom,
			);
			invalidateCutaway();
		},
		center(point) {
			takeCamera();
			const target = project(point);
			camera.position.add(target.clone().sub(controls.target));
			controls.target.copy(target);
			controls.update();
			invalidateCutaway();
		},
	};
	return {
		update,
		cameraControls,
		setGraphics(mode: StudioGraphicsMode) {
			if (graphicsMode === mode) return;
			graphicsMode = mode;
			const next = studioGraphicsProfile(mode, touch);
			graphics = next;
			adaptiveResolution.reset();
			applyFloorRelief();
			cryptFloor?.setGraphics(next.floorRelief);
			environment?.setGraphics(next.floorRelief);
			windowLight?.setGraphics(next.floorRelief);
			if (key.shadow.mapSize.x !== next.shadowSize) {
				key.shadow.mapSize.setScalar(next.shadowSize);
				key.shadow.map?.dispose();
				key.shadow.map = null;
				renderer.shadowMap.needsUpdate = true;
			}
			syncCanvasResolution();
			renderLoop.invalidate();
		},
		dispose() {
			actionCamera.stop(true);
			cameraPose.current = {
				scope: cameraScope,
				initialFocus: current?.initialFocus,
				overview,
				position: tactical
					? controls.target.clone().add(orbitOffset)
					: camera.position.clone(),
				target: controls.target.clone(),
				zoom: camera.zoom,
			};
			disposed = true;
			renderLoop.dispose();
			document.removeEventListener("visibilitychange", syncVisibility);
			motionPreference.removeEventListener?.("change", syncMotionPreference);
			visibility.disconnect();
			observer.disconnect();
			controls.removeEventListener("change", handleCameraChange);
			controls.removeEventListener("start", startOrbit);
			controls.removeEventListener("end", stopOrbit);
			controls.dispose();
			renderer.domElement.removeEventListener(
				"webglcontextlost",
				handleContextLoss,
			);
			window.removeEventListener("keydown", cancelMarqueeOnEscape);
			renderer.domElement.removeEventListener("pointerdown", pointerDown, true);
			renderer.domElement.removeEventListener("pointerup", pointerUp);
			renderer.domElement.removeEventListener("pointermove", pointerMove);
			renderer.domElement.removeEventListener("pointerleave", pointerLeave);
			renderer.domElement.removeEventListener("pointercancel", pointerCancel);
			renderer.domElement.removeEventListener(
				"lostpointercapture",
				lostPointerCapture,
			);
			stopMarquee();
			environment?.dispose();
			landmarks?.dispose();
			cryptFloor?.dispose();
			genericWalls.dispose();
			furniture?.dispose();
			roofs?.dispose();
			bridges?.dispose();
			arcaneCores?.dispose();
			boats?.dispose();
			surfaceEffects?.dispose();
			lavaGlow?.dispose();
			atmosphere?.dispose();
			roomAir?.dispose();
			openEdge?.dispose();
			tacticalGrid.dispose();
			studioAreas.dispose();
			pings.dispose();
			rulers.dispose();
			sceneLights.dispose();
			windowLight?.dispose();
			water?.dispose();
			hearths?.dispose();
			lightMap?.dispose();
			groundField?.dispose();
			bedrock?.dispose();
			bells?.dispose();
			fire.dispose();
			vitals.dispose();
			fallenMarks.dispose();
			areaImpacts.dispose();
			areaBurst.dispose();
			spellFx.dispose();
			attackImpacts.dispose();
			projectile.dispose();
			statuses.dispose();
			turnLabel?.dispose();
			moveRange.dispose();
			movePreview.dispose();
			aimMarkers.dispose();
			attackAim.dispose();
			fog?.dispose();
			for (const id of portraits.keys()) removePortrait(id);
			silhouettes.dispose();
			miniatures.dispose();
			[
				mapGeometry,
				ground,
				area.geometry,
				area.material,
				rim.geometry,
				rim.material,
				image,
			].forEach((asset) => {
				asset?.dispose();
			});
			key.shadow.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
			renderer.domElement.remove();
		},
	};
}

export default function StudioTable3D(state: BoardState) {
	const host = useRef<HTMLDivElement>(null);
	const marquee = useRef<HTMLDivElement>(null);
	const discoveryButtons = useRef(new Map<string, HTMLDivElement>());
	const attackLabel = useRef<HTMLDivElement>(null);
	const board = useRef<ReturnType<typeof mountBoard> | null>(null);
	const cameraPose = useRef<CameraPose | null>(null);
	const [failure, setFailure] = useState<{
		image: string;
		reason: BoardFailure;
	}>();
	const [showRoofs, setShowRoofs] = useState(true);
	const [attackViewAvailable, setAttackViewAvailable] = useState(false);
	const latestState = useRef(state);
	const graphicsMode = useStudioGraphics((settings) => settings.mode);
	const actionCamera = useStudioGraphics((settings) => settings.actionCamera);
	const latestGraphics = useRef(graphicsMode);
	useLayoutEffect(() => {
		latestGraphics.current = graphicsMode;
		board.current?.setGraphics(graphicsMode);
	}, [graphicsMode]);
	const { cameraRef, cameraScope } = state;
	const {
		theme,
		rockWalls,
		cryptFloor,
		image,
		width,
		height,
		top,
		bottom,
		cell,
		walls,
		furniture,
		water,
		surfaceEffects,
	} = state.scene;
	const failureReason = failure?.image === image ? failure.reason : undefined;
	// Realtime entrega novas referências mesmo quando os dados do cenário não mudam.
	// A pose de uma porta também não altera a geometria que sustenta o tabuleiro.
	const layoutKey = useMemo(
		() =>
			JSON.stringify({
				walls: walls.map(({ isOpen: _, ...wall }) => wall),
				cryptFloor,
				furniture,
				water,
				surfaceEffects,
			}),
		[walls, cryptFloor, furniture, water, surfaceEffects],
	);
	const layout = useMemo(
		() =>
			JSON.parse(layoutKey) as Pick<
				StudioTableScene,
				"walls" | "cryptFloor" | "furniture" | "water" | "surfaceEffects"
			>,
		[layoutKey],
	);
	const map = useMemo(
		() => ({
			...layout,
			theme,
			rockWalls,
			image,
			width,
			height,
			top,
			bottom,
			cell,
			tokens: [],
		}),
		[layout, theme, rockWalls, image, width, height, top, bottom, cell],
	);
	useEffect(() => {
		if (!host.current || !marquee.current || failureReason) return;
		const reportFailure = (reason: BoardFailure) =>
			setFailure({ image: map.image, reason });
		let mounted: ReturnType<typeof mountBoard>;
		try {
			mounted = mountBoard(
				host.current,
				{ ...map, title: latestState.current.scene.title },
				reportFailure,
				cameraPose,
				discoveryButtons.current,
				attackLabel,
				marquee.current,
				latestGraphics.current,
				(available) => {
					setAttackViewAvailable(available);
					latestState.current.onAttackViewAvailable?.(available);
				},
				latestState.current.initialFocus,
				cameraScope,
				latestState.current.arriveClose,
			);
		} catch {
			reportFailure("setup");
			return;
		}
		try {
			mounted.update(latestState.current);
		} catch {
			mounted.dispose();
			reportFailure("setup");
			return;
		}
		board.current = mounted;
		if (cameraRef) cameraRef.current = mounted.cameraControls;
		return () => {
			if (cameraRef) cameraRef.current = null;
			board.current = null;
			mounted.dispose();
			setAttackViewAvailable(false);
			latestState.current.onAttackViewAvailable?.(false);
		};
	}, [map, failureReason, cameraRef, cameraScope]);
	useLayoutEffect(() => {
		latestState.current = { ...state, showRoofs, actionCamera };
		board.current?.update(latestState.current);
	}, [state, showRoofs, actionCamera]);
	return failureReason ? (
		<div
			className={cn(
				"flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-border/70 bg-card p-5 text-center",
				state.className,
			)}
		>
			<p role="alert" className="text-sm text-muted-foreground">
				{failureMessage[failureReason]}
			</p>
			<div className="flex flex-wrap justify-center gap-2">
				<Button
					type="button"
					size="touch"
					onClick={() => setFailure(undefined)}
				>
					Tentar de novo
				</Button>
				{state.onReturnToPlan && (
					<Button
						type="button"
						size="touch"
						variant="outline"
						onClick={state.onReturnToPlan}
					>
						Voltar à planta
					</Button>
				)}
			</div>
		</div>
	) : (
		<div
			ref={host}
			className={cn(
				"relative h-[clamp(15rem,50dvh,35rem)] overflow-hidden rounded-xl border border-border/70 bg-background",
				state.className,
			)}
		>
			<div
				ref={marquee}
				hidden
				aria-hidden="true"
				className="pointer-events-none absolute z-10 rounded-sm border border-primary bg-primary/15"
			/>
			{!state.lowWalls &&
				state.scene.furniture?.some(({ kind }) => kind === "slate-roof") && (
					<Button
						type="button"
						size="touch"
						variant={showRoofs ? "secondary" : "outline"}
						aria-pressed={showRoofs}
						{...(!state.showCameraControls && stage("corner"))}
						className={cn(
							"absolute right-2 z-20 bg-background/90 backdrop-blur-md",
							state.showCameraControls ? "top-2" : "bottom-3",
						)}
						onClick={() => setShowRoofs((show) => !show)}
					>
						Telhados
					</Button>
				)}
			{state.showCameraControls && (
				<fieldset
					aria-label="Enquadramento do mapa 3D"
					data-slot="studio-camera-controls"
					className="absolute right-2 bottom-2 z-20 flex select-none rounded-xl border border-border/70 bg-background/90 p-0.5 shadow-md backdrop-blur-md"
				>
					<Button
						type="button"
						size="icon-touch"
						variant="ghost"
						aria-label="Enquadrar mapa 3D"
						title="Enquadrar mapa 3D"
						onClick={() => board.current?.cameraControls.reframe()}
					>
						<Maximize />
					</Button>
					<Button
						type="button"
						size="icon-touch"
						variant="ghost"
						aria-label="Afastar mapa 3D"
						title="Afastar mapa 3D"
						onClick={() => board.current?.cameraControls.zoomBy(1 / 1.2)}
					>
						<Minus />
					</Button>
					<Button
						type="button"
						size="icon-touch"
						variant="ghost"
						aria-label="Aproximar mapa 3D"
						title="Aproximar mapa 3D"
						onClick={() => board.current?.cameraControls.zoomBy(1.2)}
					>
						<Plus />
					</Button>
					{attackViewAvailable && (
						<Button
							type="button"
							size="icon-touch"
							variant="ghost"
							aria-label="Voltar ao enquadramento anterior"
							title="Voltar ao enquadramento anterior"
							onClick={() =>
								board.current?.cameraControls.restoreAttackView?.()
							}
						>
							<Undo2 />
						</Button>
					)}
					<VTTGraphicsMenu />
				</fieldset>
			)}
			{state.attackFeedback && state.showAttackResult !== false && (
				<VTTAttackResult
					key={state.attackFeedback.started}
					ref={attackLabel}
					feedback={state.attackFeedback}
					targetName={
						state.scene.tokens.find(
							({ id }) => id === state.attackFeedback?.targetId,
						)?.name
					}
				/>
			)}
			{state.discoveries?.map((discovery) => (
				<div
					key={discovery.id}
					ref={(element) => {
						if (element) discoveryButtons.current.set(discovery.id, element);
						else discoveryButtons.current.delete(discovery.id);
					}}
					className="invisible absolute z-10 -translate-x-1/2 -translate-y-full"
				>
					<VTTMapMarker marker={discovery} />
				</div>
			))}
		</div>
	);
}
