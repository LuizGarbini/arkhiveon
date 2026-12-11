import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { blocksMovement, type WallPoint } from "@/lib/vtt/walls";
import { mountCryptEnvironment } from "./studio-crypt-environment";
import type { StudioBoardCue } from "./studio-encounter-panel";
import type { StudioTableScene } from "./studio-table-model";

type BoardState = {
	scene: StudioTableScene;
	selected: string;
	cue: StudioBoardCue | null;
	defeated?: readonly string[];
	onPoint: (point: WallPoint) => void;
	onToken: (id: string) => void;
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
) {
	const renderer = new THREE.WebGLRenderer({
		antialias: true,
		powerPreference: "low-power",
	});
	renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.autoUpdate = false;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.13;
	renderer.domElement.className = "block size-full touch-none";
	host.append(renderer.domElement);

	const scene = new THREE.Scene();
	scene.background = new THREE.Color("hsl(225, 19%, 10%)");
	const camera = new THREE.OrthographicCamera(-12, 12, 9, -9, 0.1, 100);
	const controls = new OrbitControls(camera, renderer.domElement);
	camera.position.set(3.5, table.theme === "crypt" ? 15 : 24, 17);
	if (table.theme === "crypt") camera.zoom = 1.12;
	if (cameraPose.current) {
		camera.position.copy(cameraPose.current.position);
		controls.target.copy(cameraPose.current.target);
		camera.zoom = cameraPose.current.zoom;
	}
	controls.minZoom = 0.85;
	controls.maxZoom = 2.4;
	controls.maxPolarAngle = Math.PI / 2.55;
	controls.update();

	const scale = 24 / Math.max(table.width, table.bottom - table.top);
	const depth = (table.bottom - table.top) * scale;
	const width = table.width * scale;
	const x = (value: number) => value * scale - width / 2;
	const z = (value: number) => (value - table.top) * scale - depth / 2;
	const project = (point: WallPoint) =>
		new THREE.Vector3(x(point.x), 0, z(point.y));
	const mapGeometry = new THREE.PlaneGeometry(width, depth);
	mapGeometry.rotateX(-Math.PI / 2);
	const blockGeometry = new THREE.BoxGeometry();
	const tokenGeometry = new THREE.CylinderGeometry(0.28, 0.32, 0.23, 20);
	const ground = new THREE.MeshStandardMaterial({
		color: "hsl(0, 0%, 91%)",
		roughness: 1,
	});
	const stone = new THREE.MeshStandardMaterial({
		color: "hsl(30, 11%, 31%)",
		roughness: 1,
	});
	const door = new THREE.MeshStandardMaterial({
		color: "hsl(31, 36%, 51%)",
		roughness: 0.92,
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
	scene.add(
		new THREE.HemisphereLight(
			"hsl(220, 34%, 93%)",
			"hsl(28, 27%, 34%)",
			table.theme === "crypt" ? 1 : 2,
		),
	);
	const key = new THREE.DirectionalLight(
		table.theme === "crypt" ? "hsl(221, 61%, 83%)" : "hsl(34, 78%, 83%)",
		table.theme === "crypt" ? 1.15 : 2.2,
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

	const crypt =
		table.theme === "crypt"
			? mountCryptEnvironment(scene, table, project)
			: null;
	for (const wall of crypt ? [] : table.walls) {
		if (!blocksMovement(wall)) continue;
		const dx = x(wall.x2) - x(wall.x1);
		const dz = z(wall.y2) - z(wall.y1);
		const isDoor = wall.kind === "door";
		const wallHeight = isDoor ? 0.82 : 1.13;
		const block = new THREE.Mesh(blockGeometry, isDoor ? door : stone);
		block.scale.set(
			Math.hypot(dx, dz) + (isDoor ? 0 : 0.035),
			wallHeight,
			isDoor ? 0.09 : 0.15,
		);
		block.rotation.y = -Math.atan2(dz, dx);
		block.position.set(
			x((wall.x1 + wall.x2) / 2),
			wallHeight / 2,
			z((wall.y1 + wall.y2) / 2),
		);
		block.castShadow = true;
		block.receiveShadow = true;
		scene.add(block);
	}
	const tokens = new Map<string, THREE.Group>();
	const motion = new Map<
		string,
		{ start: THREE.Vector3; end: THREE.Vector3; at: number }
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
	let effectStarted = 0;
	let showImpact = false;
	let frame = 0;
	let visible = true;
	let lastPaint = 0;
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
	function paint() {
		if (!disposed) renderer.render(scene, camera);
	}
	function animate(time: number) {
		frame = 0;
		if (disposed || !visible) return;
		if (time - lastPaint > 31) {
			lastPaint = time;
			if (motion.size) renderer.shadowMap.needsUpdate = true;
			for (const [id, move] of motion) {
				const progress = Math.min(1, Math.max(0, (time - move.at) / 160));
				tokens
					.get(id)
					?.position.lerpVectors(
						move.start,
						move.end,
						THREE.MathUtils.smoothstep(progress, 0, 1),
					);
				if (progress === 1) motion.delete(id);
			}
			crypt?.update(time / 1000);
			updateEffect(time);
			paint();
		}
		requestPaint();
	}
	function requestPaint() {
		if (
			!reducedMotion &&
			visible &&
			(crypt || showImpact || motion.size) &&
			!frame
		)
			frame = requestAnimationFrame(animate);
	}
	const visibility = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) requestPaint();
	});
	visibility.observe(host);
	crypt?.update(0);
	const image = crypt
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
		const oldCue = current?.cue;
		current = state;
		for (const [id, group] of tokens) {
			if (state.scene.tokens.some((token) => token.id === id)) continue;
			group.removeFromParent();
			tokens.delete(id);
			motion.delete(id);
		}
		for (const token of state.scene.tokens) {
			let group = tokens.get(token.id);
			const destination = project(token.point);
			if (!group) {
				group = new THREE.Group();
				const base = new THREE.Mesh(tokenGeometry, hero);
				base.position.y = 0.15;
				base.castShadow = true;
				const pawn = new THREE.Mesh(crest, hero);
				pawn.position.y = 0.51;
				pawn.castShadow = true;
				group.add(base, pawn);
				if (crypt) group.scale.setScalar(1.28);
				group.userData.tokenId = token.id;
				tokens.set(token.id, group);
				group.position.copy(destination);
				scene.add(group);
			} else if (
				!destination.equals(motion.get(token.id)?.end ?? group.position)
			) {
				if (reducedMotion) group.position.copy(destination);
				else
					motion.set(token.id, {
						start: group.position.clone(),
						end: destination,
						at: performance.now(),
					});
			}
			group.visible = !state.defeated?.includes(token.id);
			const material =
				token.id === state.selected
					? active
					: token.id === "scout"
						? hero
						: enemy;
			group.traverse((child) => {
				if (child instanceof THREE.Mesh) child.material = material;
			});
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
		renderer.shadowMap.needsUpdate = true;
		paint();
		requestPaint();
	}
	const ray = new THREE.Raycaster();
	const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
	let down: { x: number; y: number } | null = null;
	function pointerDown(event: PointerEvent) {
		if (event.isPrimary && event.button === 0)
			down = { x: event.clientX, y: event.clientY };
	}
	function pointerUp(event: PointerEvent) {
		const start = down;
		down = null;
		if (
			!current ||
			!start ||
			!event.isPrimary ||
			Math.hypot(start.x - event.clientX, start.y - event.clientY) > 5
		)
			return;
		const rect = renderer.domElement.getBoundingClientRect();
		ray.setFromCamera(
			new THREE.Vector2(
				((event.clientX - rect.left) / rect.width) * 2 - 1,
				1 - ((event.clientY - rect.top) / rect.height) * 2,
			),
			camera,
		);
		const hit = ray.intersectObjects(
			[...tokens.values()].filter((group) => group.visible),
		)[0];
		const hitId = hit?.object.parent?.userData.tokenId;
		if (typeof hitId === "string") {
			current.onToken(hitId);
			return;
		}
		const point = ray.ray.intersectPlane(groundPlane, new THREE.Vector3());
		if (point)
			current.onPoint({
				x: (point.x + width / 2) / scale,
				y: (point.z + depth / 2) / scale + table.top,
			});
	}
	renderer.domElement.addEventListener("pointerdown", pointerDown);
	renderer.domElement.addEventListener("pointerup", pointerUp);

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
		paint();
	}
	const observer = new ResizeObserver(resize);
	observer.observe(host);
	controls.addEventListener("change", paint);
	renderer.domElement.addEventListener("webglcontextlost", fail);
	resize();
	return {
		update,
		dispose() {
			cameraPose.current = {
				position: camera.position.clone(),
				target: controls.target.clone(),
				zoom: camera.zoom,
			};
			disposed = true;
			cancelAnimationFrame(frame);
			visibility.disconnect();
			observer.disconnect();
			controls.removeEventListener("change", paint);
			controls.dispose();
			renderer.domElement.removeEventListener("webglcontextlost", fail);
			renderer.domElement.removeEventListener("pointerdown", pointerDown);
			renderer.domElement.removeEventListener("pointerup", pointerUp);
			crypt?.dispose();
			[
				mapGeometry,
				blockGeometry,
				tokenGeometry,
				ground,
				stone,
				door,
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
	const board = useRef<ReturnType<typeof mountBoard> | null>(null);
	const cameraPose = useRef<CameraPose | null>(null);
	const [failed, setFailed] = useState(false);
	const { title, theme, image, width, height, top, bottom, cell, walls } =
		state.scene;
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
			walls,
			tokens: [],
		}),
		[title, theme, image, width, height, top, bottom, cell, walls],
	);
	useEffect(() => {
		if (!host.current || failed) return;
		try {
			const mounted = mountBoard(
				host.current,
				map,
				() => setFailed(true),
				cameraPose,
			);
			board.current = mounted;
			return () => {
				board.current = null;
				mounted.dispose();
			};
		} catch {
			setFailed(true);
		}
	}, [map, failed]);
	useEffect(() => {
		board.current?.update(state);
	}, [state]);
	return failed ? (
		<output className="grid min-h-48 place-items-center rounded-xl border border-border/70 bg-card p-5 text-muted-foreground">
			Visualização 3D indisponível. Volte à planta para continuar.
		</output>
	) : (
		<div
			ref={host}
			className="h-[clamp(15rem,50dvh,35rem)] overflow-hidden rounded-xl border border-border/70 bg-background"
			role="img"
			aria-label="Mapa 3D com as paredes, portas e tokens da planta"
		/>
	);
}
