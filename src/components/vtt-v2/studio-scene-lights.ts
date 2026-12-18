import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import { blockingWalls, type VTTWall, type WallPoint } from "@/lib/vtt/walls";
import { glowTexture } from "./harbor-materials";
import type { StudioLightMap } from "./studio-light-map";
import {
	clipStudioLightPool,
	createStudioLightPool,
	type StudioLightBounds,
} from "./studio-light-pool";
import type { StudioTorchFire } from "./studio-torch-fire";

function createSconceGeometry() {
	const wrought = new THREE.Color("hsl(220, 13%, 27%)");
	const rim = new THREE.Color("hsl(34, 38%, 44%)");
	const fastener = new THREE.Color("hsl(32, 22%, 55%)");
	const pieces: THREE.BufferGeometry[] = [];

	function add(geometry: THREE.BufferGeometry, color: THREE.Color) {
		const mesh = geometry.index ? geometry.toNonIndexed() : geometry;
		if (mesh !== geometry) geometry.dispose();
		const vertices = mesh.getAttribute("position").count;
		const colors = new Float32Array(vertices * 3);
		for (let index = 0; index < vertices; index++)
			color.toArray(colors, index * 3);
		mesh.setAttribute("color", new THREE.BufferAttribute(colors, 3));
		pieces.push(mesh);
	}

	const backing = new THREE.Shape();
	backing.moveTo(-0.1, 0.14);
	backing.lineTo(0, 0.28);
	backing.lineTo(0.1, 0.14);
	backing.lineTo(0.1, -0.14);
	backing.lineTo(0, -0.28);
	backing.lineTo(-0.1, -0.14);
	backing.closePath();
	add(
		new THREE.ExtrudeGeometry(backing, {
			depth: 0.04,
			bevelEnabled: true,
			bevelSegments: 1,
			bevelThickness: 0.009,
			bevelSize: 0.009,
		})
			.rotateY(Math.PI / 2)
			.translate(-0.29, 0.93, 0),
		wrought,
	);

	const arm = new THREE.CatmullRomCurve3([
		new THREE.Vector3(-0.25, 0.83, 0),
		new THREE.Vector3(-0.15, 0.82, 0),
		new THREE.Vector3(-0.04, 0.87, 0),
		new THREE.Vector3(0, 1.02, 0),
	]);
	add(new THREE.TubeGeometry(arm, 9, 0.039, 6, false), wrought);
	for (const y of [0.75, 1.11]) {
		add(
			new THREE.SphereGeometry(0.028, 8, 5)
				.scale(0.62, 1, 1)
				.translate(-0.236, y, 0),
			fastener,
		);
	}
	// Perfil aberto da bacia. A borda recebe o reflexo acima do corpo de ferro.
	const cup = [
		new THREE.Vector2(0.035, 1.015),
		new THREE.Vector2(0.115, 1.045),
		new THREE.Vector2(0.19, 1.15),
		new THREE.Vector2(0.157, 1.15),
		new THREE.Vector2(0.09, 1.08),
		new THREE.Vector2(0.01, 1.07),
	];
	add(new THREE.LatheGeometry(cup, 12), wrought);
	add(
		new THREE.TorusGeometry(0.174, 0.015, 5, 12)
			.rotateX(Math.PI / 2)
			.translate(0, 1.15, 0),
		rim,
	);
	const geometry = mergeGeometries(pieces);
	for (const part of pieces) part.dispose();
	return geometry;
}

export function mountStudioSceneLights(
	scene: THREE.Scene,
	project: (point: WallPoint) => THREE.Vector3,
	bounds: StudioLightBounds,
	scale: number,
	cell: number,
	fires: StudioTorchFire,
	wallMount?: (
		point: THREE.Vector3,
		reach: number,
	) => (() => number) | undefined,
	lightMap?: StudioLightMap,
) {
	const root = new THREE.Group();
	scene.add(root);
	const sconceGeometry = createSconceGeometry();
	const sconceIron = new THREE.MeshStandardMaterial({
		vertexColors: true,
		metalness: 0.46,
		roughness: 0.62,
	});
	const bulb = new THREE.IcosahedronGeometry(1, 1);
	const shaft = new THREE.CylinderGeometry(0.055, 0.085, 1, 9);
	const bowl = new THREE.CylinderGeometry(0.19, 0.11, 0.16, 12);
	const glow = glowTexture();
	const torchColor = "hsl(29, 100%, 65%)";
	const lampColor = "hsl(48, 94%, 78%)";
	const oak = new THREE.MeshStandardMaterial({ color: "hsl(23, 34%, 22%)" });
	const iron = new THREE.MeshStandardMaterial({
		color: "hsl(218, 10%, 30%)",
		metalness: 0.58,
		roughness: 0.52,
	});
	lightMap?.bind(sconceIron);
	lightMap?.bind(iron);
	lightMap?.bind(oak);
	const wick = new THREE.MeshBasicMaterial({
		color: "hsl(36, 91%, 62%)",
		toneMapped: false,
	});
	const glowMat = new THREE.SpriteMaterial({
		map: glow,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		transparent: true,
		opacity: 0.56,
	});
	const moonstone = new THREE.MeshBasicMaterial({
		color: lampColor,
		toneMapped: false,
	});
	const keyLight = new THREE.PointLight(torchColor, 0, 0, 2);
	keyLight.castShadow = true;
	keyLight.visible = false;
	keyLight.shadow.mapSize.set(256, 256);
	keyLight.shadow.normalBias = 0.033;
	keyLight.shadow.bias = -0.003;
	root.add(keyLight);

	function shapedMesh(
		geometry: THREE.BufferGeometry,
		material: THREE.Material,
		parent: THREE.Group,
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		d: number,
	) {
		const mesh = new THREE.Mesh(geometry, material);
		mesh.position.set(x, y, z);
		mesh.scale.set(w, h, d);
		parent.add(mesh);
		return mesh;
	}

	function makeFixture(source: VTTLightSource) {
		const on = source.level !== "dark";
		const torch = source.source !== "steady";
		const wall = source.source === "sconce";
		const point = project(source);
		const support = new THREE.Group();
		support.userData.lightSourceId = source.id;
		support.position.copy(point);
		support.scale.setScalar(cell);
		root.add(support);

		const fire = new THREE.Group();
		const height = wall ? 1.18 : torch ? 0.86 : 0.44;
		fire.position.y = height;
		support.add(fire);
		if (wall) {
			support.rotation.y = -(source.mountAngle ?? 0);
			const fixture = new THREE.Mesh(sconceGeometry, sconceIron);
			fixture.name = "sconce-fixture";
			support.add(fixture);
		} else if (torch) {
			shapedMesh(shaft, oak, support, 0, 0.39, 0, 1.15, 0.78, 1.15);
			shapedMesh(bowl, iron, support, 0, 0.07, 0, 1, 0.5, 1);
		} else {
			shapedMesh(bowl, iron, support, 0, 0.17, 0, 1.25, 2.32, 1.25);
		}
		if (!wall) shapedMesh(bowl, iron, support, 0, height - 0.1, 0, 1, 1, 1);
		shapedMesh(bulb, on ? wick : oak, fire, 0, -0.02, 0, 0.09, 0.062, 0.09);

		const phase = Array.from(source.id).reduce(
			(shift, char) => (shift * 17 + char.charCodeAt(0)) % 113,
			0,
		);
		const flame = on && torch ? fires.mount(fire, 0.88, phase) : undefined;
		if (on) {
			if (!torch)
				shapedMesh(bulb, moonstone, fire, 0, 0.035, 0, 0.11, 0.15, 0.11);
			const bloom = new THREE.Sprite(glowMat);
			bloom.position.y = torch ? 0.19 : 0.1;
			bloom.scale.setScalar(torch ? 0.78 : 1.02);
			fire.add(bloom);
		}
		const color = new THREE.Color(torch ? torchColor : lampColor);
		const base =
			source.level === "bright" ? 1 : source.level === "dim" ? 0.48 : 0;
		const maxRadius = Math.max(0.05, source.radius * scale);
		const floor = createStudioLightPool(point, color, maxRadius, base * 0.46);
		floor.visible = on;
		root.add(floor);
		return {
			source,
			floorDirty: true,
			support,
			flame,
			floor,
			height,
			wallHeight: wall ? wallMount?.(point, cell * 0.62) : undefined,
			color,
			base,
			maxRadius,
			effectBounds: new THREE.Sphere(point, Math.max(maxRadius, cell * 2.25)),
		};
	}
	const entries = new Map<string, ReturnType<typeof makeFixture>>();
	type Fixture = ReturnType<typeof makeFixture>;
	let focused: Fixture | undefined;
	let view: THREE.Frustum | undefined;
	const cameraFocus = new THREE.Vector3();
	let hasCameraFocus = false;
	let animated: Fixture[] = [];
	let blockers: readonly VTTWall[] = [];

	function blockerChanges(walls: readonly VTTWall[]) {
		const previous = new Map(blockers.map((wall) => [wall.id, wall]));
		const changed: VTTWall[] = [];
		blockers = blockingWalls(walls);
		for (const wall of blockers) {
			const before = previous.get(wall.id);
			previous.delete(wall.id);
			if (
				before &&
				before.x1 === wall.x1 &&
				before.y1 === wall.y1 &&
				before.x2 === wall.x2 &&
				before.y2 === wall.y2
			)
				continue;
			if (before) changed.push(before);
			changed.push(wall);
		}
		changed.push(...previous.values());
		return changed;
	}

	let focusWeight = 1;
	function keyIntensity(entry: Fixture) {
		return (
			entry.base *
			(lightMap
				? Math.min(18, cell * cell * 6.5) * focusWeight
				: Math.min(18, 2 + entry.maxRadius * 1.65))
		);
	}

	function syncVisibleLights() {
		animated = [];
		let strongest: Fixture | undefined;
		let bestScore = 0;
		let first = 0;
		let second = 0;
		for (const entry of entries.values()) {
			const visible = !view || view.intersectsSphere(entry.effectBounds);
			entry.support.visible = visible;
			const lit = visible && entry.base > 0;
			entry.floor.visible = lit && !lightMap;
			if (!lit) continue;
			if (entry.floorDirty) {
				if (lightMap)
					lightMap.set(
						entry.floor,
						entry.source,
						blockers,
						entry.source.source === "steady" ? "steady" : "fire",
						entry.base * 0.9,
					);
				else
					clipStudioLightPool(
						entry.floor,
						entry.source,
						blockers,
						bounds,
						project,
					);
				entry.floorDirty = false;
			}
			if (entry.flame) animated.push(entry);
			const distance = hasCameraFocus
				? Math.hypot(
						cameraFocus.x - entry.support.position.x,
						cameraFocus.z - entry.support.position.z,
					)
				: 0;
			// Keep one shadow-casting source and avoid switching back and forth
			// when the camera rests near the boundary between two pools.
			const raw =
				(entry.maxRadius * entry.base) /
				(1 + distance / Math.max(cell, entry.maxRadius * 0.5));
			second = Math.max(second, Math.min(first, raw));
			first = Math.max(first, raw);
			const score = raw * (entry === focused ? 1.12 : 1);
			if (score > bestScore) {
				strongest = entry;
				bestScore = score;
			}
		}
		if (lightMap && strongest) {
			// A luz difusa permanece estável. Atenue a sombra antes de trocar de fonte.
			focusWeight = THREE.MathUtils.smoothstep(
				(first - second) / first,
				0.12,
				0.45,
			);
			keyLight.intensity = keyIntensity(strongest);
		}
		if (strongest === focused) return false;
		focused = strongest;
		keyLight.visible = Boolean(focused);
		if (focused) {
			keyLight.color.copy(focused.color);
			keyLight.distance = focused.maxRadius;
			keyLight.intensity = keyIntensity(focused);
			syncMounts();
		}
		return true;
	}

	function remove(id: string) {
		const entry = entries.get(id);
		if (!entry) return;
		lightMap?.remove(entry.floor);
		entry.flame?.dispose();
		entry.support.removeFromParent();
		entry.floor.removeFromParent();
		entry.floor.geometry.dispose();
		entry.floor.material.dispose();
		entries.delete(id);
	}

	function syncMounts() {
		for (const entry of entries.values()) {
			if (!entry.wallHeight) continue;
			const bracketHeight = Math.min(cell * 0.92, entry.wallHeight());
			entry.support.position.y =
				Math.max(cell * 0.22, bracketHeight) - cell * 0.92;
		}
		if (focused) {
			keyLight.position.copy(focused.support.position);
			keyLight.position.y += (focused.height + 0.24) * cell;
		}
	}

	return {
		syncMounts,
		setView(frustum: THREE.Frustum, focus?: THREE.Vector3) {
			view = frustum;
			hasCameraFocus = focus !== undefined;
			if (focus) cameraFocus.copy(focus);
			return syncVisibleLights();
		},
		update(
			sources: readonly VTTLightSource[],
			walls: readonly VTTWall[],
			wallsChanged: boolean,
		) {
			const changed = wallsChanged ? blockerChanges(walls) : [];
			const live = new Set(sources.map(({ id }) => id));
			for (const id of entries.keys()) if (!live.has(id)) remove(id);
			for (const source of sources) {
				const existing = entries.get(source.id);
				const before = existing?.source;
				if (
					!existing ||
					!before ||
					before.x !== source.x ||
					before.y !== source.y ||
					before.level !== source.level ||
					before.mountAngle !== source.mountAngle ||
					before.radius !== source.radius ||
					before.source !== source.source
				) {
					remove(source.id);
					entries.set(source.id, makeFixture(source));
					continue;
				}

				// Only blocker changes within the footprint can affect these rays.
				const { x, y, radius } = source;
				existing.floorDirty ||= changed.some(
					(wall) =>
						Math.max(wall.x1, wall.x2) >= x - radius &&
						Math.min(wall.x1, wall.x2) <= x + radius &&
						Math.max(wall.y1, wall.y2) >= y - radius &&
						Math.min(wall.y1, wall.y2) <= y + radius,
				);
				if (existing.floorDirty) lightMap?.remove(existing.floor);
			}
			syncVisibleLights();
			syncMounts();
		},
		tick(time: number) {
			let totalHeat = 0;
			for (const entry of animated) {
				if (!entry.flame) continue;
				const { heat } = entry.flame.update(time);
				entry.floor.material.uniforms.brightness.value =
					entry.base * (0.46 + heat * 0.08);
				totalHeat += heat;
				if (entry === focused)
					keyLight.intensity = keyIntensity(entry) * (1 + heat * 0.1);
			}
			lightMap?.setHeat("fire", totalHeat / Math.max(1, animated.length));
		},
		hit(ray: THREE.Raycaster) {
			const fixtures = [...entries.values()].flatMap(({ support }) =>
				support.visible ? [support] : [],
			);
			const intersections = ray.intersectObjects(fixtures);
			for (const intersection of intersections) {
				for (
					let node: THREE.Object3D | null = intersection.object;
					node && node !== root;
					node = node.parent
				) {
					if (typeof node.userData.lightSourceId === "string")
						return node.userData.lightSourceId;
				}
			}
			return null;
		},
		get animating() {
			return animated.length > 0;
		},
		dispose() {
			for (const id of entries.keys()) remove(id);
			animated = [];
			root.removeFromParent();
			keyLight.shadow.dispose();
			for (const resource of [
				sconceGeometry,
				sconceIron,
				bulb,
				shaft,
				bowl,
				glow,
				oak,
				iron,
				wick,
				glowMat,
				moonstone,
			])
				resource.dispose();
		},
	};
}
