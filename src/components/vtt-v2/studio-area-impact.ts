import * as THREE from "three";
import {
	AREA_EFFECTS,
	AREA_IMPACT_COLOR,
	type AreaEffect,
	type AreaFootprint,
} from "@/lib/vtt/area-impact";
import type { WallPoint } from "@/lib/vtt/walls";
import { createArcaneMotes } from "./studio-arcane-motes";
import { ELEMENTAL_WAVE } from "./studio-elemental-wave";
import { LIVE_FOG_CUTOFF } from "./studio-fog-mask";

export function mountStudioAreaImpact(
	scene: THREE.Scene,
	project: (point: WallPoint) => THREE.Vector3,
	bounds: { width: number; top: number; bottom: number },
	cellSize: number,
) {
	const uniforms = {
		color: { value: new THREE.Color(AREA_IMPACT_COLOR) },
		origin: { value: new THREE.Vector2() },
		radius: { value: 1 },
		progress: { value: 0 },
		element: { value: 0 },
		waveSpeed: { value: AREA_EFFECTS.arcane.speed as number },
		cellSize: { value: cellSize },
		fogMask: { value: null as THREE.Texture | null },
		clipFog: { value: false },
	};
	const material = new THREE.ShaderMaterial({
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		side: THREE.DoubleSide,
		toneMapped: false,
		uniforms,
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
			${ELEMENTAL_WAVE}
			uniform sampler2D fogMask;
			uniform bool clipFog;
			varying vec2 mapUV;
			varying vec2 boardPoint;
			void main() {
				if (any(lessThan(mapUV, vec2(0.0))) || any(greaterThan(mapUV, vec2(1.0)))) discard;
				float reveal = clipFog ? 1.0 - texture2D(fogMask, mapUV).a : 1.0;
				if (1.0 - reveal >= ${LIVE_FOG_CUTOFF}) discard;
				vec2 local = (boardPoint - origin) / radius;
				gl_FragColor = elementalWave(local);
				gl_FragColor.a *= reveal;
				#include <colorspace_fragment>
			}
		`,
	});
	let current:
		| {
				mesh: THREE.Mesh;
				motes: ReturnType<typeof createArcaneMotes>;
				started: number;
				duration: number;
		  }
		| undefined;

	function stop() {
		if (!current) return;
		current.mesh.removeFromParent();
		current.mesh.geometry.dispose();
		current.motes.geometry.dispose();
		current.motes.material.dispose();
		current = undefined;
	}

	return {
		setFogMask(texture: THREE.Texture | null) {
			uniforms.fogMask.value = texture;
			uniforms.clipFog.value = texture !== null;
		},
		burst(
			footprint: AreaFootprint,
			started: number,
			effect: AreaEffect = "arcane",
		) {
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
			uniforms.origin.value.set(origin.x, origin.z);
			uniforms.radius.value = maxDistance;
			uniforms.progress.value = 0;
			const style = AREA_EFFECTS[effect];
			uniforms.color.value.set(style.color);
			uniforms.element.value = style.shader;
			uniforms.waveSpeed.value = style.speed;
			const mesh = new THREE.Mesh(geometry, material);
			mesh.name = "studio-area-impact";
			mesh.position.y = 0.16;
			mesh.raycast = () => {};
			const motes = createArcaneMotes(geometry, uniforms, cellSize);
			mesh.add(motes);
			scene.add(mesh);
			current = { mesh, motes, started, duration: style.duration };
		},
		tick(now: number) {
			if (!current) return;
			const progress = (now - current.started) / current.duration;
			if (progress >= 1) stop();
			else uniforms.progress.value = Math.max(0, progress);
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
