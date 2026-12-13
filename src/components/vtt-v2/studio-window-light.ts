import * as THREE from "three";
import { type LightLevel, visionRayHit } from "@/lib/vtt/vision";
import { blockingWalls, type VTTWall, type WallPoint } from "@/lib/vtt/walls";
import type { StudioLightBounds } from "./studio-light-pool";

const samples = 8;
// Above the slab tops (0.03264) and below the tactical grid (0.04).
const projectionHeight = 0.036;
const edges = [0, 1, 2, 0, 2, 3] as const;

function windowLightRays(
	window: VTTWall,
	blockers: readonly VTTWall[],
	direction: WallPoint,
	near: number,
	far: number,
) {
	const dx = window.x2 - window.x1;
	const dy = window.y2 - window.y1;
	const width = Math.hypot(dx, dy);
	if (!width || Math.abs(dx * direction.y - dy * direction.x) < width * 0.04)
		return [];
	const first = 0.105;
	const span = 1 - first * 2;
	return Array.from({ length: samples + 1 }, (_, index) => {
		const across = index / samples;
		const x = window.x1 + dx * (first + span * across);
		const y = window.y1 + dy * (first + span * across);
		let end = far;
		for (const wall of blockers) {
			if (wall.id === window.id) continue;
			const hit = visionRayHit(x, y, direction.x, direction.y, wall);
			if (hit !== null && hit < end) end = hit;
		}
		function at(distance: number) {
			return {
				point: { x: x + direction.x * distance, y: y + direction.y * distance },
				u: across,
				v: (distance - near) / (far - near),
			};
		}
		return {
			source: at(0),
			start: at(Math.min(near, end)),
			end: at(end),
			distance: end,
		};
	});
}

function strips<T>(rays: readonly { start: T; end: T }[]) {
	return rays.slice(1).flatMap((next, index) => {
		const previous = rays[index];
		const quad = [previous.start, next.start, next.end, previous.end];
		return edges.map((corner) => quad[corner]);
	});
}

export function studioWindowLightFloor(
	window: VTTWall,
	blockers: readonly VTTWall[],
	direction: WallPoint,
	near: number,
	far: number,
) {
	return strips(windowLightRays(window, blockers, direction, near, far));
}

export function mountStudioWindowLight(
	scene: THREE.Scene,
	windows: ReadonlyMap<string, readonly [THREE.Group, THREE.Group]>,
	project: (point: WallPoint) => THREE.Vector3,
	bounds: StudioLightBounds,
	scale: number,
	cell: number,
	keyPosition: THREE.Vector3,
	builtFloor: boolean,
) {
	if (!windows.size) return null;
	const direction = new THREE.Vector2(
		-keyPosition.x,
		-keyPosition.z,
	).normalize();
	const height = THREE.MathUtils.clamp(cell || 1, 0.35, 1.55) * 1.52;
	const near = (height * 0.49 * 1.7) / scale;
	const far = (height * 0.91 * 1.7) / scale;
	const material = new THREE.ShaderMaterial({
		uniforms: {
			floorMap: { value: null as THREE.Texture | null },
			fogMask: { value: null as THREE.Texture | null },
			clipFog: { value: false },
			lightShafts: { value: true },
			clipFloor: { value: false },
			floorTransform: { value: new THREE.Matrix3() },
			color: { value: new THREE.Color() },
			strength: { value: 0 },
			opening: { value: 0 },
		},
		vertexShader: `
			attribute vec2 floorUv;
			attribute float shaft;
			varying vec2 artwork;
			varying vec2 pane;
			varying float inAir;
			void main() {
				artwork = floorUv;
				pane = uv;
				inAir = shaft;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: `
			uniform sampler2D floorMap;
			uniform bool clipFloor;
			uniform sampler2D fogMask;
			uniform bool clipFog;
			uniform bool lightShafts;
			uniform mat3 floorTransform;
			uniform vec3 color;
			uniform float strength;
			uniform float opening;
			varying vec2 artwork;
			varying vec2 pane;
			varying float inAir;
			void main() {
				if (any(lessThan(artwork, vec2(0.0))) || any(greaterThan(artwork, vec2(1.0)))) discard;
				if (clipFloor && texture2D(floorMap, (floorTransform * vec3(artwork, 1.0)).xy).a < 0.5) discard;
				bool airborne = inAir > 0.5;
				if (airborne && !lightShafts) discard;
				float reveal = 1.0;
				if (clipFog) reveal = 1.0 - texture2D(fogMask, vec2(artwork.x, 1.0 - artwork.y)).a;
				if (reveal < 0.01) discard;
				float width = opening * 0.52;
				float edge = 1.0 - smoothstep(max(0.0, width - 0.1), width, abs(pane.x - 0.5));
				float crossbar = 0.44 + 0.56 * smoothstep(0.025, 0.064, abs(pane.y - 0.48));
				float top = smoothstep(0.0, 0.16, pane.y);
				float bottom = 1.0 - smoothstep(0.78, 1.0, pane.y);
				float beam = 0.19 * smoothstep(0.0, 0.12, pane.y) * (1.0 - smoothstep(0.2, 1.0, pane.y));
				float intensity = airborne ? beam : top * bottom * crossbar;
				gl_FragColor = vec4(color, edge * intensity * strength * reveal);
				#include <colorspace_fragment>
			}
		`,
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		side: THREE.DoubleSide,
	});
	const root = new THREE.Group();
	root.name = "studio-light-through-windows";
	scene.add(root);
	const daylight = new THREE.Color("hsl(43, 92%, 78%)");
	const twilight = new THREE.Color("hsl(214, 77%, 78%)");
	let floorTexture: THREE.Texture | null = null;
	let ambient: LightLevel = "bright";
	const patches = new Map<
		string,
		THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
	>();

	function remove(patch: THREE.Mesh) {
		patch.removeFromParent();
		patch.geometry.dispose();
	}

	return {
		setFloor(texture: THREE.Texture) {
			floorTexture = texture;
			texture.updateMatrix();
			material.uniforms.floorTransform.value.copy(texture.matrix);
		},
		setFogMask(texture: THREE.Texture | null) {
			material.uniforms.fogMask.value = texture;
			material.uniforms.clipFog.value = texture !== null;
		},
		setGraphics(lightShafts: boolean) {
			material.uniforms.lightShafts.value = lightShafts;
		},
		updateWalls(walls: readonly VTTWall[]) {
			for (const patch of patches.values()) remove(patch);
			patches.clear();
			const blockers = blockingWalls(walls);
			for (const window of walls) {
				if (!windows.has(window.id)) continue;
				const rays = windowLightRays(window, blockers, direction, near, far);
				if (!rays.length) continue;
				const positions: number[] = [];
				const paneUv: number[] = [];
				const floorUv: number[] = [];
				const shaft: number[] = [];
				function append(
					point: WallPoint,
					y: number,
					u: number,
					v: number,
					inAir: boolean,
				) {
					const xyz = project(point);
					positions.push(xyz.x, y, xyz.z);
					paneUv.push(u, v);
					floorUv.push(
						point.x / bounds.width,
						1 - (point.y - bounds.top) / (bounds.bottom - bounds.top),
					);
					shaft.push(inAir ? 1 : 0);
				}
				for (const { point, u, v } of strips(rays))
					append(point, projectionHeight, u, v, false);
				const airborne = strips(
					rays.map(({ source, end, distance }) => ({
						start: { ...source, fraction: 0 },
						end: { ...end, fraction: distance / far },
					})),
				);
				for (const { point, u, fraction } of airborne) {
					const y = THREE.MathUtils.lerp(
						height * 0.69,
						projectionHeight,
						fraction,
					);
					append(point, y, u, fraction, true);
				}
				const geometry = new THREE.BufferGeometry()
					.setAttribute(
						"position",
						new THREE.Float32BufferAttribute(positions, 3),
					)
					.setAttribute("uv", new THREE.Float32BufferAttribute(paneUv, 2))
					.setAttribute("floorUv", new THREE.Float32BufferAttribute(floorUv, 2))
					.setAttribute("shaft", new THREE.Float32BufferAttribute(shaft, 1));
				const patch = new THREE.Mesh(geometry, material);
				patch.visible = false;
				patch.onBeforeRender = () => {
					const hinges = windows.get(window.id);
					if (!hinges) return;
					material.uniforms.floorMap.value = floorTexture;
					material.uniforms.clipFloor.value = Boolean(floorTexture);
					material.uniforms.color.value.copy(
						ambient === "bright" ? daylight : twilight,
					);
					material.uniforms.strength.value = ambient === "bright" ? 0.47 : 0.24;
					material.uniforms.opening.value = Math.sin(
						Math.abs(hinges[0].rotation.y),
					);
					material.uniformsNeedUpdate = true;
				};
				root.add(patch);
				patches.set(window.id, patch);
			}
		},
		updateLight(level: LightLevel) {
			ambient = level;
		},
		paint() {
			for (const [id, patch] of patches) {
				const shutter = windows.get(id)?.[0];
				patch.visible = Boolean(
					(builtFloor || floorTexture) &&
						ambient !== "dark" &&
						shutter &&
						Math.abs(shutter.rotation.y) > 0.025,
				);
			}
		},
		dispose() {
			for (const patch of patches.values()) remove(patch);
			material.dispose();
			root.removeFromParent();
		},
	};
}
