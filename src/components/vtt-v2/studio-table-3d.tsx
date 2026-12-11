import {
	type RefObject,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Button } from "@/components/ui/button";
import type { StudioRulerPointer } from "@/components/vtt/use-vtt-scene-3d-ruler";
import { cn } from "@/lib/utils";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import type { ActivePing } from "@/lib/vtt/ping-queue";
import type { LightLevel } from "@/lib/vtt/vision";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import { mountStudioAreas, type StudioArea } from "./studio-areas";
import { mountStudioAtmosphere } from "./studio-atmosphere";
import { mountStudioBoardWalls } from "./studio-board-walls";
import {
	createStudioCameraPan,
	type StudioCameraMode,
	studioTacticalOffset,
} from "./studio-camera-angle";
import { mountCryptEnvironment } from "./studio-crypt-environment";
import type { StudioDiscoveryMarker } from "./studio-discovery";
import type { StudioBoardCue } from "./studio-encounter-panel";
import { mountStudioFog } from "./studio-fog";
import type { StudioFog } from "./studio-fog-mask";
import { mountStudioFurniture } from "./studio-furniture";
import {
	mountStudioMovePreview,
	type StudioMovePreview,
} from "./studio-move-preview";
import { insideCamera, mountStudioPings } from "./studio-pings";
import { mountStudioRulers, type StudioRuler } from "./studio-rulers";
import { mountStudioSceneLights } from "./studio-scene-lights";
import type { StudioTableScene } from "./studio-table-model";
import {
	mountStudioTacticalGrid,
	type StudioTacticalGrid,
} from "./studio-tactical-grid";
import { mountTavernEnvironment } from "./studio-tavern-environment";
import {
	mountStudioTokenStatus,
	studioElevationInWorld,
} from "./studio-token-status";
import { studioTokenTravel } from "./studio-token-travel";
import { mountStudioTokenVitals } from "./studio-token-vitals";
import { createStudioWallCutaway } from "./studio-wall-cutaway";

export type StudioCameraControls = {
	zoomBy: (factor: number) => void;
	reframe: () => void;
	center: (point: WallPoint) => void;
	focus: (point: WallPoint) => void;
	pointOnScreen: (point: WallPoint) => boolean;
};

type BoardState = {
	scene: StudioTableScene;
	selected: string;
	cue: StudioBoardCue | null;
	defeated?: readonly string[];
	onPoint?: (
		point: WallPoint,
		pointerType?: string,
		obscured?: boolean,
	) => void;
	onToken?: (id: string) => void;
	onHover?: (point: WallPoint | null) => void;
	onLight?: (id: string) => void;
	areas?: readonly StudioArea[];
	fog?: StudioFog | null;
	movePreview?: StudioMovePreview | null;
	lights?: readonly VTTLightSource[];
	ambientLight?: LightLevel;
	turnTokenId?: string | null;
	attackTargetId?: string;
	focusTurn?: { key: string; tokenId: string };
	className?: string;
	cameraRef?: RefObject<StudioCameraControls | null>;
	panMode?: boolean;
	cameraMode?: StudioCameraMode;
	tacticalGrid?: StudioTacticalGrid;
	pings?: readonly ActivePing[];
	rulers?: readonly StudioRuler[];
	onMeasurePointer?: StudioRulerPointer;
	discoveries?: readonly StudioDiscoveryMarker[];
	openChests?: readonly WallPoint[];
	discoveryOpen?: boolean;
};
type CameraPose = {
	position: THREE.Vector3;
	target: THREE.Vector3;
	zoom: number;
};

function mountBoard(
	host: HTMLDivElement,
	table: StudioTableScene,
	fail: () => void,
	cameraPose: { current: CameraPose | null },
	discoveryButtons: ReadonlyMap<string, HTMLDivElement>,
) {
	const renderer = new THREE.WebGLRenderer({
		antialias: true,
		powerPreference: "low-power",
	});
	renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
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
	const camera = new THREE.OrthographicCamera(-12, 12, 9, -9, 0.1, 100);
	const controls = new OrbitControls(camera, renderer.domElement);
	camera.position.set(3.5, table.theme ? 15 : 24, 17);
	camera.zoom = table.theme ? 1.12 : 1;
	controls.saveState();
	if (cameraPose.current) {
		camera.position.copy(cameraPose.current.position);
		controls.target.copy(cameraPose.current.target);
		camera.zoom = cameraPose.current.zoom;
	}
	controls.minZoom = 0.85;
	controls.maxZoom = 2.4;
	controls.maxPolarAngle = Math.PI / 2.55;
	controls.update();
	const cameraPan = createStudioCameraPan(camera.position, controls.target);
	let tactical = false;
	let orbitOffset = camera.position.clone().sub(controls.target);

	const scale = 24 / Math.max(table.width, table.bottom - table.top);
	const depth = (table.bottom - table.top) * scale;
	const width = table.width * scale;
	const x = (value: number) => value * scale - width / 2;
	const z = (value: number) => (value - table.top) * scale - depth / 2;
	const project = (point: WallPoint) =>
		new THREE.Vector3(x(point.x), 0, z(point.y));
	const tacticalGrid = mountStudioTacticalGrid(
		scene,
		table.width,
		table.bottom - table.top,
		(point) => project({ x: point.x, y: point.y + table.top }),
	);
	const studioAreas = mountStudioAreas(scene, project);
	const rulers = mountStudioRulers(
		scene,
		host,
		camera,
		project,
		table.cell * scale,
	);
	const vitals = mountStudioTokenVitals(host, () => {
		if (visible) paint();
	});
	const statuses = mountStudioTokenStatus();
	const movePreview = mountStudioMovePreview(
		scene,
		project,
		table.cell * scale,
	);
	const mapGeometry = new THREE.PlaneGeometry(width, depth);
	mapGeometry.rotateX(-Math.PI / 2);
	const tokenGeometry = new THREE.CylinderGeometry(0.28, 0.32, 0.23, 20);
	const turnGeometry = new THREE.RingGeometry(0.39, 0.44, 28);
	turnGeometry.rotateX(-Math.PI / 2);
	const turnMaterial = new THREE.MeshBasicMaterial({
		color: "hsl(43, 96%, 73%)",
		transparent: true,
		opacity: 0.88,
		depthWrite: false,
	});
	const targetMaterial = new THREE.MeshBasicMaterial({
		color: "hsl(354, 92%, 73%)",
		depthWrite: false,
	});
	const ground = new THREE.MeshStandardMaterial({
		color: "hsl(0, 0%, 91%)",
		roughness: 1,
	});
	const hero = new THREE.MeshStandardMaterial({
		color: "hsl(271, 82%, 64%)",
		emissive: "hsl(271, 58%, 23%)",
	});
	const enemy = new THREE.MeshStandardMaterial({
		color: "hsl(14, 51%, 52%)",
		roughness: 0.62,
	});
	const active = new THREE.MeshStandardMaterial({
		color: "hsl(44, 85%, 73%)",
		emissive: "hsl(34, 62%, 24%)",
		roughness: 0.65,
	});
	const crest = new THREE.CapsuleGeometry(0.13, 0.32, 3, 12);
	const floor = new THREE.Mesh(mapGeometry, ground);
	floor.receiveShadow = true;
	if (table.theme === "crypt") {
		floor.position.y = -0.07;
		ground.color.set("hsl(224, 19%, 12%)");
		renderer.toneMappingExposure = 1.08;
	}
	if (!table.theme) scene.add(floor);
	const hemisphere = new THREE.HemisphereLight(
		"hsl(220, 34%, 93%)",
		"hsl(28, 27%, 34%)",
		table.theme ? 1 : 2,
	);
	scene.add(hemisphere);
	const key = new THREE.DirectionalLight(
		table.theme === "crypt" ? "hsl(221, 61%, 83%)" : "hsl(34, 78%, 83%)",
		table.theme ? 1.15 : 2.2,
	);
	key.position.set(-4, 16, 8);
	key.castShadow = true;
	key.shadow.mapSize.set(1024, 1024);
	key.shadow.camera.left = key.shadow.camera.bottom = -16;
	key.shadow.camera.right = key.shadow.camera.top = 16;
	key.shadow.camera.far = 44;
	key.shadow.normalBias = 0.02;
	renderer.shadowMap.needsUpdate = true;
	scene.add(key);
	const baseFill = hemisphere.intensity;
	const baseKey = key.intensity;
	const sceneLights = mountStudioSceneLights(
		scene,
		project,
		table,
		scale,
		table.cell * scale,
	);

	const environment =
		table.theme === "crypt"
			? mountCryptEnvironment(scene, table, project)
			: table.theme === "tavern"
				? mountTavernEnvironment(scene, table, project)
				: null;
	const boardWalls =
		environment ??
		mountStudioBoardWalls(scene, table.walls, project, table.cell * scale);
	const cutaway = createStudioWallCutaway(boardWalls.cutawayWalls);
	const furniture = table.furniture?.length
		? mountStudioFurniture(scene, table.furniture, project, scale)
		: null;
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
			curve?: THREE.CurvePath<THREE.Vector3>;
			route?: readonly WallPoint[];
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
	const spark = new THREE.Mesh(
		new THREE.SphereGeometry(1, 16, 12),
		new THREE.MeshBasicMaterial({
			color: "hsl(38, 100%, 72%)",
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
		}),
	);
	const flash = new THREE.PointLight("hsl(30, 96%, 59%)", 0, 7);
	flash.position.y = 0.7;
	effects.add(area, rim, spark, flash);
	effects.visible = false;
	scene.add(effects);
	let disposed = false;
	let current: BoardState | undefined;
	let fog: ReturnType<typeof mountStudioFog> = null;
	let effectStarted = 0;
	let showImpact = false;
	let frame = 0;
	let visible = true;
	let lastPaint = 0;
	let discoveryPose = 0;
	let discoveryMotion: { from: number; to: number; at: number } | null = null;
	const swinging = new Map<
		THREE.Group,
		{ from: number; to: number; started: number }
	>();
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
	const atmosphere = table.theme
		? mountStudioAtmosphere(
				scene,
				table.theme,
				table.cell,
				project,
				reducedMotion,
			)
		: null;
	function updateEffect(time: number) {
		const cue = current?.cue;
		if (!cue || !showImpact) return;
		const progress = Math.min(1, (time - effectStarted) / 650);
		const radius = (cue.radius || table.cell * 0.43) * scale;
		area.scale.setScalar(radius * (0.22 + 0.78 * progress));
		rim.scale.copy(area.scale);
		area.material.opacity = (1 - progress) * 0.46;
		rim.material.opacity = 1 - progress;
		spark.visible = cue.kind === "flare";
		spark.scale.setScalar(
			Math.max(0.05, Math.sin(Math.PI * progress) * Math.min(radius, 1.5)),
		);
		spark.position.y = 0.35 + progress * 0.71;
		spark.material.opacity = (1 - progress) * 0.72;
		flash.intensity = (1 - progress) ** 3 * (cue.kind === "flare" ? 100 : 18);
		if (progress === 1) {
			showImpact = false;
			effects.visible = false;
			flash.intensity = 0;
		}
	}
	const pings = mountStudioPings(host, camera, (ping) => {
		if (ping.kind !== "highlight") return project(ping).setY(0.12);
		const group = ping.tokenId ? tokens.get(ping.tokenId) : undefined;
		if (!group?.visible) return null;
		const position = group.position.clone();
		position.y += group.scale.y * 0.9;
		return position;
	});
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
			marker.style.left = `${(point.x + 1) * 50}%`;
			marker.style.top = `${(1 - point.y) * 50}%`;
		}
	}
	function paint() {
		if (!disposed && current) {
			statuses.syncElevation();
			if (fog) fog.render(scene);
			else renderer.render(scene, camera);
			pings.paint();
			rulers.paint();
			paintDiscoveryMarkers();
		}
	}
	const towardCamera = new THREE.Vector3();
	function aimCutaway() {
		camera.getWorldDirection(towardCamera).negate();
		const targets = [...tokens.values()]
			.filter((group) => group.visible)
			.map((group) =>
				group.position.clone().setY(group.position.y + 0.15 * group.scale.y),
			);
		cutaway.aim(towardCamera, targets);
	}
	function paintCutaway() {
		aimCutaway();
		if (cutaway.tick(performance.now(), reducedMotion))
			renderer.shadowMap.needsUpdate = true;
		paint();
		requestPaint();
	}
	function focusPoint(point: WallPoint) {
		if (cameraPan.focus(project(point), performance.now(), !reducedMotion))
			paintCutaway();
		else requestPaint();
	}
	function removePortrait(id: string) {
		const portrait = portraits.get(id);
		if (!portrait) return;
		const { sprite } = portrait;
		sprite.removeFromParent();
		sprite.material.map?.dispose();
		sprite.material.dispose();
		portraits.delete(id);
	}
	function setPortrait(id: string, group: THREE.Group, url?: string) {
		if (portraits.get(id)?.url === url) return;
		removePortrait(id);
		if (!url) return;
		const sprite = new THREE.Sprite(
			new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false }),
		);
		sprite.name = "token-portrait";
		sprite.visible = false;
		sprite.position.y = 0.63;
		sprite.scale.setScalar(0.58);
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
			canvas.width = canvas.height = 128;
			const ctx = canvas.getContext("2d");
			if (ctx && size > 0) {
				ctx.beginPath();
				ctx.arc(64, 64, 63, 0, Math.PI * 2);
				ctx.clip();
				ctx.drawImage(
					image,
					(image.width - size) / 2,
					(image.height - size) / 2,
					size,
					size,
					0,
					0,
					128,
					128,
				);
				const map = new THREE.CanvasTexture(canvas);
				map.colorSpace = THREE.SRGBColorSpace;
				sprite.material.map = map;
				sprite.material.needsUpdate = true;
				sprite.visible = true;
				paint();
			}
			source.dispose();
		});
	}
	function animate(time: number) {
		frame = 0;
		if (disposed || !visible) return;
		if (cameraPan.active || vitals.impactAnimating || time - lastPaint > 31) {
			lastPaint = time;
			const moved = motion.size > 0;
			const cameraMoved = cameraPan.tick(time);
			const lidsMoved = furniture?.tick(time);
			if (moved || swinging.size || lidsMoved)
				renderer.shadowMap.needsUpdate = true;
			for (const [id, move] of motion) {
				const progress = Math.min(
					1,
					Math.max(0, (time - move.at) / move.duration),
				);
				const pose = tokens.get(id)?.position;
				if (pose) {
					const eased = THREE.MathUtils.smoothstep(progress, 0, 1);
					if (move.curve) pose.copy(move.curve.getPoint(eased));
					else pose.lerpVectors(move.start, move.end, eased);
				}
				if (progress === 1) motion.delete(id);
			}
			for (const [gate, { from, to, started }] of swinging) {
				const progress = Math.min(1, Math.max(0, (time - started) / 180));
				gate.rotation.y = THREE.MathUtils.lerp(
					from,
					to,
					THREE.MathUtils.smoothstep(progress, 0, 1),
				);
				if (progress === 1) swinging.delete(gate);
			}
			if (moved || cameraMoved) aimCutaway();
			if (cutaway.tick(time, false)) renderer.shadowMap.needsUpdate = true;
			if (discoveryMotion && environment) {
				const { from, to, at } = discoveryMotion;
				const progress = Math.min(1, (time - at) / 480);
				discoveryPose = THREE.MathUtils.lerp(
					from,
					to,
					THREE.MathUtils.smoothstep(progress, 0, 1),
				);
				environment.poseDiscovery(discoveryPose);
				renderer.shadowMap.needsUpdate = true;
				if (progress === 1) discoveryMotion = null;
			}
			environment?.update(time / 1000);
			atmosphere?.update(time / 1000, renderer.getPixelRatio());
			updateEffect(time);
			studioAreas.tick(time);
			sceneLights.tick(time / 1000);
			vitals.tick(time);
			paint();
		}
		requestPaint();
	}
	function requestPaint() {
		if (
			!reducedMotion &&
			visible &&
			(environment ||
				cameraPan.active ||
				swinging.size ||
				furniture?.animating ||
				showImpact ||
				motion.size ||
				studioAreas.animating ||
				vitals.animating ||
				sceneLights.animating ||
				cutaway.animating) &&
			!frame
		)
			frame = requestAnimationFrame(animate);
	}
	const visibility = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) requestPaint();
	});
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
					ground.needsUpdate = true;
					paint();
				},
				undefined,
				() => {
					if (!disposed) fail();
				},
			);
	function update(state: BoardState) {
		const previousFocus = current?.focusTurn;
		const nextFocus = state.focusTurn;
		if (previousFocus && !nextFocus) cameraPan.cancel();
		if (state.openChests && state.openChests !== current?.openChests) {
			const moved = furniture?.setOpenChests(
				state.openChests,
				performance.now(),
				Boolean(current?.openChests) && !reducedMotion,
			);
			if (moved) renderer.shadowMap.needsUpdate = true;
		}
		if (state.fog !== current?.fog) {
			if (state.fog) {
				fog ??= mountStudioFog(
					renderer,
					camera,
					table.width,
					table.bottom - table.top,
					width,
					depth,
					background,
				);
				if (!fog) {
					renderer.domElement.style.visibility = "hidden";
					fail();
					return;
				}
				fog.update(state.fog);
			} else {
				fog?.dispose();
				fog = null;
			}
		}
		const nextTactical = state.cameraMode === "tactical";
		atmosphere?.setTactical(nextTactical);
		tacticalGrid.update(state.tacticalGrid, nextTactical);
		const pan = state.panMode || nextTactical;
		controls.mouseButtons.LEFT = state.onMeasurePointer
			? null
			: pan
				? THREE.MOUSE.PAN
				: THREE.MOUSE.ROTATE;
		controls.touches.ONE = state.onMeasurePointer
			? null
			: pan
				? THREE.TOUCH.PAN
				: THREE.TOUCH.ROTATE;
		const previousWalls = current?.scene.walls;
		const oldCue = current?.cue;
		const discoveryTarget = state.discoveryOpen ? 1 : 0;
		if (
			environment &&
			Boolean(state.discoveryOpen) !== Boolean(current?.discoveryOpen)
		) {
			if (!current || reducedMotion) {
				discoveryPose = discoveryTarget;
				environment.poseDiscovery(discoveryPose);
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
		if (state.lights !== current?.lights || state.scene.walls !== previousWalls)
			sceneLights.update(
				state.lights ?? [],
				state.scene.walls,
				state.scene.walls !== previousWalls,
			);
		if (state.ambientLight !== current?.ambientLight) {
			const glow =
				state.ambientLight === "dark"
					? 0.19
					: state.ambientLight === "dim"
						? 0.54
						: 1;
			hemisphere.intensity = baseFill * glow;
			key.intensity = baseKey * glow;
		}
		if (state.movePreview !== current?.movePreview)
			movePreview.update(state.movePreview ?? null);
		current = state;
		studioAreas.update(state.areas ?? [], performance.now(), reducedMotion);
		if (state.scene.walls !== previousWalls) {
			for (const wall of state.scene.walls) {
				if (wall.kind !== "door") continue;
				const gate = boardWalls.doors.get(wall.id);
				if (!gate) continue;
				const angle = wall.isOpen ? Math.PI * 0.48 : 0;
				if (!previousWalls || reducedMotion) gate.rotation.y = angle;
				else if ((swinging.get(gate)?.to ?? gate.rotation.y) !== angle)
					swinging.set(gate, {
						from: gate.rotation.y,
						to: angle,
						started: performance.now(),
					});
			}
		}
		for (const [id, group] of tokens) {
			if (state.scene.tokens.some((token) => token.id === id)) continue;
			group.removeFromParent();
			removePortrait(id);
			vitals.remove(id);
			statuses.remove(id);
			tokens.delete(id);
			motion.delete(id);
		}
		for (const token of state.scene.tokens) {
			let group = tokens.get(token.id);
			const destination = project(token.point);
			destination.y = studioElevationInWorld(
				token.elevation ?? 0,
				(state.scene.elevationPxPerMeter ?? table.cell / 1.5) * scale,
			);
			if (!group) {
				group = new THREE.Group();
				const base = new THREE.Mesh(tokenGeometry, hero);
				base.name = "token-body";
				base.position.y = 0.15;
				base.castShadow = true;
				const pawn = new THREE.Mesh(crest, hero);
				pawn.name = "token-body";
				pawn.position.y = 0.51;
				pawn.castShadow = true;
				group.add(base, pawn);
				const ring = new THREE.Mesh(turnGeometry, turnMaterial);
				ring.name = "turn-ring";
				ring.position.y = 0.15;
				const targetRing = new THREE.Mesh(turnGeometry, targetMaterial);
				targetRing.name = "attack-target-ring";
				targetRing.position.y = 0.16;
				targetRing.scale.setScalar(1.28);
				targetRing.raycast = () => {};
				group.add(ring, targetRing);
				if (environment) group.scale.setScalar(1.28);
				group.userData.tokenId = token.id;
				tokens.set(token.id, group);
				group.position.copy(destination);
				scene.add(group);
			} else {
				const running = motion.get(token.id);
				const newRoute =
					token.travelPath && token.travelPath !== running?.route;
				const travel =
					!reducedMotion && newRoute
						? studioTokenTravel(
								token.travelPath,
								group.position,
								destination,
								running?.end,
								project,
								table.cell * scale,
							)
						: null;
				if (travel || !destination.equals(running?.end ?? group.position)) {
					if (reducedMotion) group.position.copy(destination);
					else
						motion.set(token.id, {
							start: group.position.clone(),
							end: destination,
							at: performance.now(),
							duration: travel?.duration ?? 160,
							curve: travel?.curve,
							route: travel ? token.travelPath : undefined,
						});
				}
			}
			group.visible = !state.defeated?.includes(token.id);
			if (token.sizeCells !== undefined) {
				group.scale.setScalar(
					Math.max(0.24, table.cell * scale * token.sizeCells),
				);
			}
			setPortrait(token.id, group, token.portrait);
			const material =
				token.id === state.selected
					? active
					: token.id === "scout" || token.portrait
						? hero
						: enemy;
			group.traverse((child) => {
				if (child.name === "turn-ring")
					child.visible = token.id === state.turnTokenId;
				else if (child.name === "attack-target-ring")
					child.visible = token.id === state.attackTargetId;
				else if (child.name === "token-body" && child instanceof THREE.Mesh)
					child.material = material;
			});
			if (token.viewerHidden) group.scale.multiplyScalar(0.82);
			statuses.updateConditions(token.id, group, token.conditions);
			if (destination.y > 0) statuses.ensureElevationGuide(token.id, group);
			vitals.update(
				token.id,
				group,
				group.visible ? token.vitals : undefined,
				reducedMotion,
				() =>
					visible &&
					!document.hidden &&
					!fog?.pointCovered({
						x: token.point.x,
						y: token.point.y - table.top,
					}),
			);
		}
		const cue = state.cue;
		if (!cue) {
			effects.visible = false;
			showImpact = false;
			flash.intensity = 0;
		} else if (cue.kind === "preview" || cue.kind === "invalid") {
			showImpact = false;
			effects.visible = true;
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
			spark.visible = false;
			flash.intensity = 0;
		} else if (cue.key !== oldCue?.key) {
			showImpact = !reducedMotion;
			effects.visible = showImpact;
			effects.position.copy(project(cue.point));
			effects.position.y = 0.12;
			area.material.color.set("hsl(23, 91%, 55%)");
			rim.material.color.set("hsl(45, 100%, 76%)");
			effectStarted = performance.now();
			updateEffect(effectStarted);
		}
		if (
			nextFocus &&
			(nextFocus.key !== previousFocus?.key ||
				nextFocus.tokenId !== previousFocus?.tokenId)
		) {
			const nextToken = state.scene.tokens.find(
				({ id }) => id === nextFocus.tokenId,
			);
			if (nextToken) focusPoint(nextToken.point);
		}

		renderer.shadowMap.needsUpdate = true;
		if (nextTactical !== tactical) {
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
			if (controls.update()) return;
		}
		paintCutaway();
	}
	const ray = new THREE.Raycaster();
	const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
	let down: { x: number; y: number } | null = null;
	let measuringPointer: number | null = null;
	function pointerDown(event: PointerEvent) {
		if (!event.isPrimary) {
			down = null;
			if (measuringPointer !== null) pointerCancel(event);
			return;
		}
		if (current?.onMeasurePointer && event.button === 0) {
			measuringPointer = event.pointerId;
			readPointer(event);
			current.onMeasurePointer("down", projectedPoint(), event);
			return;
		}
		if (!current?.panMode && event.button === 0) {
			down = { x: event.clientX, y: event.clientY };
			current?.onHover?.(null);
		}
	}
	function readPointer(event: PointerEvent) {
		const rect = renderer.domElement.getBoundingClientRect();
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
		current.onHover(projectedPoint());
	}
	function pointerLeave() {
		current?.onHover?.(null);
	}
	function pointerCancel(event: PointerEvent) {
		down = null;
		measuringPointer = null;
		current?.onMeasurePointer?.("cancel", null, event);
	}

	function pointerUp(event: PointerEvent) {
		if (current?.onMeasurePointer) {
			if (event.pointerId === measuringPointer) {
				measuringPointer = null;
				readPointer(event);
				current.onMeasurePointer("up", projectedPoint(), event);
			}
			return;
		}
		measuringPointer = null;
		const start = down;
		down = null;
		if (
			!current ||
			current.panMode ||
			!start ||
			!event.isPrimary ||
			Math.hypot(start.x - event.clientX, start.y - event.clientY) > 5
		)
			return;
		readPointer(event);
		if (!current.onLight && !current.onToken && !current.onPoint) return;
		if (current.onLight) {
			const light = sceneLights.hit(ray);
			if (light) {
				current.onLight(light);
				return;
			}
		}
		const hit = ray.intersectObjects(
			[...tokens.values()].filter((group) => group.visible),
		)[0];
		const hitId = hit?.object.parent?.userData.tokenId;
		if (
			hit &&
			typeof hitId === "string" &&
			!fog?.pointCovered({
				x: (hit.point.x + width / 2) / scale,
				y: (hit.point.z + depth / 2) / scale,
			})
		) {
			current.onToken?.(hitId);
			return;
		}
		const point = projectedPoint();
		if (point)
			current.onPoint?.(
				point,
				event.pointerType,
				fog?.pointCovered({ x: point.x, y: point.y - table.top }),
			);
	}
	renderer.domElement.addEventListener("pointerdown", pointerDown);
	renderer.domElement.addEventListener("pointerup", pointerUp);
	renderer.domElement.addEventListener("pointermove", pointerMove);
	renderer.domElement.addEventListener("pointerleave", pointerLeave);
	renderer.domElement.addEventListener("pointercancel", pointerCancel);

	function resize() {
		if (!host.clientWidth || !host.clientHeight) return;
		const ratio = host.clientWidth / host.clientHeight;
		const halfHeight = Math.max(
			5,
			(width * 0.62 + depth * 0.1) / ratio,
			depth * 0.58,
		);
		camera.left = -halfHeight * ratio;
		camera.right = halfHeight * ratio;
		camera.top = halfHeight;
		camera.bottom = -halfHeight;
		camera.updateProjectionMatrix();
		renderer.setSize(host.clientWidth, host.clientHeight, false);
		fog?.resize();
		paint();
	}
	const observer = new ResizeObserver(resize);
	observer.observe(host);
	controls.addEventListener("change", paintCutaway);
	controls.addEventListener("start", cameraPan.cancel);
	renderer.domElement.addEventListener("webglcontextlost", fail);
	resize();
	const cameraControls: StudioCameraControls = {
		zoomBy(factor) {
			cameraPan.cancel();
			const next = THREE.MathUtils.clamp(
				camera.zoom * factor,
				controls.minZoom,
				controls.maxZoom,
			);
			if (next === camera.zoom) return;
			camera.zoom = next;
			camera.updateProjectionMatrix();
			paintCutaway();
		},
		reframe() {
			cameraPan.cancel();
			controls.target.copy(controls.target0);
			camera.position.copy(controls.position0);
			if (tactical) {
				const distance = controls.position0.distanceTo(controls.target0);
				camera.position
					.copy(controls.target)
					.add(studioTacticalOffset(distance));
			}
			camera.zoom = controls.zoom0;
			camera.updateProjectionMatrix();
			if (!controls.update()) paintCutaway();
		},
		pointOnScreen(point) {
			camera.updateMatrixWorld();
			return insideCamera(project(point).project(camera));
		},
		focus: focusPoint,
		center(point) {
			cameraPan.cancel();
			const target = project(point);
			camera.position.add(target.clone().sub(controls.target));
			controls.target.copy(target);
			controls.update();
		},
	};
	return {
		update,
		cameraControls,
		dispose() {
			cameraPose.current = {
				position: tactical
					? controls.target.clone().add(orbitOffset)
					: camera.position.clone(),
				target: controls.target.clone(),
				zoom: camera.zoom,
			};
			disposed = true;
			cancelAnimationFrame(frame);
			visibility.disconnect();
			observer.disconnect();
			controls.removeEventListener("change", paintCutaway);
			controls.removeEventListener("start", cameraPan.cancel);
			controls.dispose();
			renderer.domElement.removeEventListener("webglcontextlost", fail);
			renderer.domElement.removeEventListener("pointerdown", pointerDown);
			renderer.domElement.removeEventListener("pointerup", pointerUp);
			renderer.domElement.removeEventListener("pointermove", pointerMove);
			renderer.domElement.removeEventListener("pointerleave", pointerLeave);
			renderer.domElement.removeEventListener("pointercancel", pointerCancel);
			boardWalls.dispose();
			furniture?.dispose();
			atmosphere?.dispose();
			tacticalGrid.dispose();
			studioAreas.dispose();
			pings.dispose();
			rulers.dispose();
			sceneLights.dispose();
			vitals.dispose();
			statuses.dispose();
			movePreview.dispose();
			fog?.dispose();
			for (const id of portraits.keys()) removePortrait(id);
			[
				mapGeometry,
				tokenGeometry,
				turnGeometry,
				turnMaterial,
				targetMaterial,
				ground,
				hero,
				enemy,
				active,
				crest,
				area.geometry,
				area.material,
				rim.geometry,
				rim.material,
				spark.geometry,
				spark.material,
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
	const discoveryButtons = useRef(new Map<string, HTMLDivElement>());
	const board = useRef<ReturnType<typeof mountBoard> | null>(null);
	const cameraPose = useRef<CameraPose | null>(null);
	const [failed, setFailed] = useState(false);
	const latestState = useRef(state);
	const { cameraRef } = state;
	const {
		title,
		theme,
		image,
		width,
		height,
		top,
		bottom,
		cell,
		walls,
		furniture,
	} = state.scene;
	// Uma porta muda de pose sem recriar a câmera, o piso ou o contexto WebGL.
	const layoutKey = useMemo(
		() => JSON.stringify(walls.map(({ isOpen: _, ...wall }) => wall)),
		[walls],
	);
	const layoutWalls = useMemo(
		() => JSON.parse(layoutKey) as VTTWall[],
		[layoutKey],
	);
	const map = useMemo(
		() => ({
			title,
			theme,
			image,
			width,
			height,
			top,
			bottom,
			cell,
			walls: layoutWalls,
			furniture,
			tokens: [],
		}),
		[
			title,
			theme,
			image,
			width,
			height,
			top,
			bottom,
			cell,
			layoutWalls,
			furniture,
		],
	);
	useEffect(() => {
		if (!host.current || failed) return;
		try {
			const mounted = mountBoard(
				host.current,
				map,
				() => setFailed(true),
				cameraPose,
				discoveryButtons.current,
			);
			board.current = mounted;
			mounted.update(latestState.current);
			if (cameraRef) cameraRef.current = mounted.cameraControls;
			return () => {
				if (cameraRef) cameraRef.current = null;
				board.current = null;
				mounted.dispose();
			};
		} catch {
			setFailed(true);
		}
	}, [map, failed, cameraRef]);
	useLayoutEffect(() => {
		latestState.current = state;
		board.current?.update(state);
	}, [state]);
	return failed ? (
		<output
			className={cn(
				"grid min-h-48 place-items-center rounded-xl border border-border/70 bg-card p-5 text-muted-foreground",
				state.className,
			)}
		>
			Visualização 3D indisponível. Volte à planta para continuar.
		</output>
	) : (
		<div
			ref={host}
			className={cn(
				"relative h-[clamp(15rem,50dvh,35rem)] overflow-hidden rounded-xl border border-border/70 bg-background",
				state.className,
			)}
		>
			{state.discoveries?.map((discovery) => (
				<div
					key={discovery.id}
					ref={(element) => {
						if (element) discoveryButtons.current.set(discovery.id, element);
						else discoveryButtons.current.delete(discovery.id);
					}}
					className="invisible absolute z-20 -translate-x-1/2 -translate-y-full"
				>
					<Button
						type="button"
						size="touch"
						variant="secondary"
						className="border-primary/50 bg-card/95 shadow-lg"
						onClick={discovery.onInspect}
					>
						{discovery.label}
					</Button>
				</div>
			))}
		</div>
	);
}
