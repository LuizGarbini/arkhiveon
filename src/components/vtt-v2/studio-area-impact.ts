import * as THREE from "three";
import {
	AREA_IMPACT_COLOR,
	AREA_IMPACT_MS,
	type AreaFootprint,
} from "@/lib/vtt/area-impact";
import type { WallPoint } from "@/lib/vtt/walls";

export function mountStudioAreaImpact(
	scene: THREE.Scene,
	project: (point: WallPoint) => THREE.Vector3,
	bounds: { width: number; top: number; bottom: number },
) {
	const material = new THREE.ShaderMaterial({
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		side: THREE.DoubleSide,
		toneMapped: false,
		uniforms: {
			color: { value: new THREE.Color(AREA_IMPACT_COLOR) },
			origin: { value: new THREE.Vector2() },
			radius: { value: 1 },
			progress: { value: 0 },
			fogMask: { value: null as THREE.Texture | null },
			clipFog: { value: false },
		},
		vertexShader: `
			attribute vec2 boardUv;
			varying vec2 mapUV;
			varying vec2 boardPoint;
			void main() {
				mapUV = boardUv;
				boardPoint = position.xz;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: `
			uniform vec3 color;
			uniform vec2 origin;
			uniform float radius;
			uniform float progress;
			uniform sampler2D fogMask;
			uniform bool clipFog;
			varying vec2 mapUV;
			varying vec2 boardPoint;
			void main() {
				if (any(lessThan(mapUV, vec2(0.0))) || any(greaterThan(mapUV, vec2(1.0)))) discard;
				float reveal = clipFog ? 1.0 - texture2D(fogMask, mapUV).a : 1.0;
				if (reveal < 0.01) discard;
				float distanceFromOrigin = length(boardPoint - origin) / radius;
				float wave = progress * 1.22;
				float crest = exp(-abs(distanceFromOrigin - wave) * 16.0);
				float echo = exp(-abs(distanceFromOrigin - wave + 0.17) * 23.0);
				float fade = 1.0 - smoothstep(0.51, 1.0, progress);
				float flash = 0.21 * (1.0 - progress) * (1.0 - progress);
				float intensity = (crest * 0.67 + echo * 0.29 + flash) * fade;
				gl_FragColor = vec4(mix(color, vec3(0.9, 0.79, 1.0), crest * 0.48), intensity * reveal);
				#include <colorspace_fragment>
			}
		`,
	});
	let current: { mesh: THREE.Mesh; started: number } | undefined;

	function stop() {
		current?.mesh.removeFromParent();
		current?.mesh.geometry.dispose();
		current = undefined;
	}

	return {
		setFogMask(texture: THREE.Texture | null) {
			material.uniforms.fogMask.value = texture;
			material.uniforms.clipFog.value = texture !== null;
		},
		burst(footprint: AreaFootprint, started: number) {
			stop();
			const origin = project(footprint.origin);
			const projected = footprint.points.map(project);
			const maxDistance = Math.max(
				0,
				...projected.map((point) => point.distanceTo(origin)),
			);
			if (maxDistance < 0.001) return;
			const shape = new THREE.Shape(
				projected.map(({ x, z }) => new THREE.Vector2(x, -z)),
			);
			const geometry = new THREE.ShapeGeometry(shape);
			if (!geometry.index?.count) {
				geometry.dispose();
				return;
			}
			const planeOrigin = project({ x: 0, y: bounds.top });
			const planeEnd = project({ x: bounds.width, y: bounds.bottom });
			geometry.rotateX(-Math.PI / 2);
			const vertices = geometry.getAttribute("position");
			const uv = new Float32Array(vertices.count * 2);
			for (let i = 0; i < vertices.count; i++) {
				uv[i * 2] =
					(vertices.getX(i) - planeOrigin.x) / (planeEnd.x - planeOrigin.x);
				uv[i * 2 + 1] =
					(vertices.getZ(i) - planeOrigin.z) / (planeEnd.z - planeOrigin.z);
			}
			geometry.setAttribute("boardUv", new THREE.BufferAttribute(uv, 2));
			material.uniforms.origin.value.set(origin.x, origin.z);
			material.uniforms.radius.value = maxDistance;
			material.uniforms.progress.value = 0;
			const mesh = new THREE.Mesh(geometry, material);
			mesh.name = "studio-area-impact";
			mesh.position.y = 0.16;
			mesh.raycast = () => {};
			scene.add(mesh);
			current = { mesh, started };
		},
		tick(now: number) {
			if (!current) return;
			const progress = (now - current.started) / AREA_IMPACT_MS;
			if (progress >= 1) stop();
			else material.uniforms.progress.value = Math.max(0, progress);
		},
		get animating() {
			return current !== undefined;
		},
		dispose() {
			stop();
			material.dispose();
		},
	};
}
