import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { blocksMovement } from "@/lib/vtt/walls";
import type { StudioTableScene } from "./studio-table-model";

function mountBoard(
	host: HTMLDivElement,
	table: StudioTableScene,
	fail: () => void,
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
	camera.position.set(4, 24, 17);
	controls.target.set(0, 0, 0);
	controls.minZoom = 0.85;
	controls.maxZoom = 2.4;
	controls.maxPolarAngle = Math.PI / 2.55;
	controls.update();

	const scale = 24 / Math.max(table.width, table.bottom - table.top);
	const depth = (table.bottom - table.top) * scale;
	const width = table.width * scale;
	const x = (value: number) => value * scale - width / 2;
	const z = (value: number) => (value - table.top) * scale - depth / 2;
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
	const floor = new THREE.Mesh(mapGeometry, ground);
	floor.receiveShadow = true;
	scene.add(floor);
	scene.add(
		new THREE.HemisphereLight("hsl(220, 34%, 93%)", "hsl(28, 27%, 34%)", 2),
	);
	const key = new THREE.DirectionalLight("hsl(34, 78%, 83%)", 2.2);
	key.position.set(-4, 16, 8);
	key.castShadow = true;
	key.shadow.mapSize.set(1024, 1024);
	key.shadow.camera.left = key.shadow.camera.bottom = -16;
	key.shadow.camera.right = key.shadow.camera.top = 16;
	key.shadow.camera.far = 44;
	key.shadow.normalBias = 0.02;
	renderer.shadowMap.needsUpdate = true;
	scene.add(key);

	for (const wall of table.walls) {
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
	for (const token of table.tokens) {
		const mesh = new THREE.Mesh(tokenGeometry, hero);
		mesh.position.set(x(token.point.x), 0.15, z(token.point.y));
		mesh.castShadow = true;
		scene.add(mesh);
	}
	let disposed = false;
	function paint() {
		if (!disposed) renderer.render(scene, camera);
	}
	const image = new THREE.TextureLoader().load(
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
	return () => {
		disposed = true;
		observer.disconnect();
		controls.removeEventListener("change", paint);
		controls.dispose();
		renderer.domElement.removeEventListener("webglcontextlost", fail);
		[
			mapGeometry,
			blockGeometry,
			tokenGeometry,
			ground,
			stone,
			door,
			hero,
			image,
		].forEach((asset) => {
			asset.dispose();
		});
		key.shadow.dispose();
		renderer.dispose();
		renderer.forceContextLoss();
		renderer.domElement.remove();
	};
}

export default function StudioTable3D({ scene }: { scene: StudioTableScene }) {
	const host = useRef<HTMLDivElement>(null);
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		if (!host.current || failed) return;
		try {
			return mountBoard(host.current, scene, () => setFailed(true));
		} catch {
			setFailed(true);
		}
	}, [scene, failed]);
	return failed ? (
		<output className="grid min-h-48 place-items-center rounded-xl border border-border/70 bg-card p-5 text-muted-foreground">
			Visualização 3D indisponível. Volte à planta para continuar.
		</output>
	) : (
		<div
			ref={host}
			className="h-[clamp(15rem,44dvh,32rem)] overflow-hidden rounded-xl border border-border/70 bg-background"
			role="img"
			aria-label="Mapa 3D com as paredes, portas e tokens da planta"
		/>
	);
}
