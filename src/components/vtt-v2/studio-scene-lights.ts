import * as THREE from "three";
import { lightFootprint, type VTTLightSource } from "@/lib/vtt/light-zones";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import { glowTexture } from "./harbor-materials";

type LightBounds = { width: number; top: number; bottom: number };

export function mountStudioSceneLights(
	scene: THREE.Scene,
	project: (point: WallPoint) => THREE.Vector3,
	bounds: LightBounds,
	scale: number,
	cell: number,
) {
	const root = new THREE.Group();
	scene.add(root);
	const box = new THREE.BoxGeometry();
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
	const wick = new THREE.MeshBasicMaterial({
		color: "hsl(36, 91%, 62%)",
		toneMapped: false,
	});
	const flameMat = new THREE.MeshBasicMaterial({
		color: "hsl(21, 94%, 57%)",
		toneMapped: false,
		transparent: true,
		opacity: 0.78,
		depthWrite: false,
	});
	const coreMat = new THREE.MeshBasicMaterial({
		color: "hsl(43, 100%, 83%)",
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
			shapedMesh(box, iron, support, -0.26, 0.92, 0, 0.09, 0.43, 0.27);
			const bracket = shapedMesh(
				shaft,
				iron,
				support,
				-0.12,
				0.95,
				0,
				0.94,
				0.31,
				0.94,
			);
			bracket.rotation.z = -0.9;
		} else if (torch) {
			shapedMesh(shaft, oak, support, 0, 0.39, 0, 1.15, 0.78, 1.15);
			shapedMesh(bowl, iron, support, 0, 0.07, 0, 1, 0.5, 1);
		} else {
			shapedMesh(bowl, iron, support, 0, 0.17, 0, 1.25, 2.32, 1.25);
		}
		shapedMesh(bowl, iron, support, 0, height - 0.1, 0, 1, 1, 1);
		shapedMesh(bulb, on ? wick : oak, fire, 0, -0.02, 0, 0.09, 0.062, 0.09);

		let flame: THREE.Mesh | undefined;
		if (on) {
			if (torch) {
				flame = shapedMesh(bulb, flameMat, fire, 0, 0.16, 0, 0.13, 0.26, 0.105);
				shapedMesh(bulb, coreMat, fire, 0.01, 0.092, 0.03, 0.066, 0.14, 0.059);
			} else {
				shapedMesh(bulb, moonstone, fire, 0, 0.035, 0, 0.11, 0.15, 0.11);
			}
			const bloom = new THREE.Sprite(glowMat);
			bloom.position.y = torch ? 0.19 : 0.1;
			bloom.scale.setScalar(torch ? 0.84 : 1.02);
			fire.add(bloom);
		}
		const color = new THREE.Color(torch ? torchColor : lampColor);
		const base =
			source.level === "bright" ? 1 : source.level === "dim" ? 0.48 : 0;
		const maxRadius = Math.max(0.05, source.radius * scale);
		const material = new THREE.ShaderMaterial({
			uniforms: {
				center: { value: point },
				radius: { value: maxRadius },
				color: { value: color },
				brightness: { value: base * 0.46 },
			},
			vertexShader: `
				varying vec3 floorPoint;
				void main() {
					vec4 p = modelMatrix * vec4(position, 1.0);
					floorPoint = p.xyz;
					gl_Position = projectionMatrix * viewMatrix * p;
				}
			`,
			fragmentShader: `
				uniform vec3 center;
				uniform float radius;
				uniform vec3 color;
				uniform float brightness;
				varying vec3 floorPoint;
				void main() {
					float d = length(floorPoint.xz - center.xz) / radius;
					float falloff = pow(max(0.0, 1.0 - d), 2.15);
					gl_FragColor = vec4(color, falloff * brightness);
					#include <colorspace_fragment>
				}
			`,
			transparent: true,
			blending: THREE.AdditiveBlending,
			depthWrite: false,
			side: THREE.DoubleSide,
		});
		const floor = new THREE.Mesh(new THREE.BufferGeometry(), material);
		floor.visible = on;
		root.add(floor);
		return {
			source,
			support,
			flame,
			floor,
			height,
			color,
			base,
			point,
			maxRadius,
			phase: Array.from(source.id).reduce(
				(shift, char) => (shift * 17 + char.charCodeAt(0)) % 113,
				0,
			),
		};
	}
	const entries = new Map<string, ReturnType<typeof makeFixture>>();
	let focused: ReturnType<typeof makeFixture> | undefined;
	let animated = false;

	function remove(id: string) {
		const entry = entries.get(id);
		if (!entry) return;
		entry.support.removeFromParent();
		entry.floor.removeFromParent();
		entry.floor.geometry.dispose();
		entry.floor.material.dispose();
		entries.delete(id);
	}
	function relightFloor(
		entry: ReturnType<typeof makeFixture>,
		walls: readonly VTTWall[],
	) {
		if (!entry.base) return;
		const edge = lightFootprint(entry.source, walls, bounds).map(project);
		const positions: number[] = [];
		for (let index = 0; index < edge.length; index++) {
			const a = edge[index];
			const b = edge[(index + 1) % edge.length];
			positions.push(
				entry.point.x,
				0.105,
				entry.point.z,
				a.x,
				0.105,
				a.z,
				b.x,
				0.105,
				b.z,
			);
		}
		entry.floor.geometry.dispose();
		entry.floor.geometry = new THREE.BufferGeometry().setAttribute(
			"position",
			new THREE.Float32BufferAttribute(positions, 3),
		);
	}

	return {
		update(
			sources: readonly VTTLightSource[],
			walls: readonly VTTWall[],
			wallsChanged: boolean,
		) {
			const live = new Set(sources.map(({ id }) => id));
			for (const id of entries.keys()) if (!live.has(id)) remove(id);
			for (const source of sources) {
				const existing = entries.get(source.id);
				if (existing?.source === source) {
					if (wallsChanged) relightFloor(existing, walls);
					continue;
				}
				remove(source.id);
				const entry = makeFixture(source);
				entries.set(source.id, entry);
				relightFloor(entry, walls);
			}
			const fixtures = [...entries.values()];
			animated = fixtures.some(({ flame }) => Boolean(flame));
			// Preserve o mesmo emissor de sombras ao acender ou apagar uma fonte.
			focused = fixtures.reduce<typeof focused>(
				(strongest, entry) =>
					!strongest || entry.maxRadius > strongest.maxRadius
						? entry
						: strongest,
				undefined,
			);
			keyLight.visible = Boolean(focused?.base);
			if (focused) {
				keyLight.position
					.copy(focused.point)
					.setY((focused.height + 0.24) * cell);
				keyLight.color.copy(focused.color);
				keyLight.distance = focused.maxRadius;
				keyLight.intensity =
					focused.base * Math.min(18, 2 + focused.maxRadius * 1.65);
			}
		},
		tick(time: number) {
			if (!animated) return;
			for (const entry of entries.values()) {
				if (!entry.flame) continue;
				const phase = entry.phase;
				const heat =
					Math.sin(time * 9.1 + phase) * 0.51 +
					Math.sin(time * 17.9 + phase * 2) * 0.29 +
					Math.sin(time * 29 + phase) * 0.13;
				entry.flame.scale.y = 0.26 * (1 + heat * 0.25);
				entry.flame.scale.x = 0.13 * (1 - heat * 0.14);
				entry.floor.material.uniforms.brightness.value =
					entry.base * (0.46 + heat * 0.08);
				if (entry === focused)
					keyLight.intensity =
						entry.base *
						Math.min(18, 2 + entry.maxRadius * 1.65) *
						(1 + heat * 0.1);
			}
		},
		hit(ray: THREE.Raycaster) {
			const fixtures = [...entries.values()].map(({ support }) => support);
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
			return animated;
		},
		dispose() {
			for (const id of entries.keys()) remove(id);
			root.removeFromParent();
			keyLight.shadow.dispose();
			for (const resource of [
				box,
				bulb,
				shaft,
				bowl,
				glow,
				oak,
				iron,
				wick,
				flameMat,
				coreMat,
				glowMat,
				moonstone,
			])
				resource.dispose();
		},
	};
}
