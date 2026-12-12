import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";
import { studioMistEdge } from "./studio-mist-edge";
import type { StudioTableScene } from "./studio-table-model";
import { makeStudioWeather } from "./studio-weather";

const vertexShader = `
	uniform float cell;
	varying vec2 place;
	#ifndef LAVA
		varying vec2 mistUv;
	#endif
	void main() {
		place = position.xz / cell;
		#ifndef LAVA
			mistUv = uv;
		#endif
		gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
	}
`;

const fragmentShader = `
	uniform float time;
	uniform float strength;
	uniform vec3 baseTint;
	uniform vec3 hotTint;
	varying vec2 place;
	#ifndef LAVA
		uniform sampler2D mistEdge;
		varying vec2 mistUv;
	#endif

	float hash(vec2 p) {
		return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
	}

	float noise(vec2 p) {
		vec2 i = floor(p);
		vec2 f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		return mix(
			mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
			mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y
		);
	}

	void main() {
		#ifdef LAVA
			vec2 p = place * vec2(1.85, 1.3) - vec2(time * 0.13, time * 0.43);
			float warp = noise(p * 0.61);
			float seam = noise(vec2(p.x + warp * 1.65, p.y * 0.43));
			float crust = noise(p * 4.3);
			float heat = 1.0 - smoothstep(0.014, 0.195, abs(seam - 0.55 + crust * 0.09));
			float core = pow(heat, 5.0);
			vec3 tint = mix(baseTint * (0.32 + crust * 0.52), hotTint, heat);
			gl_FragColor = vec4(tint * (0.70 + core * 0.64), strength * (0.79 + core * 0.21));
		#else
			vec2 p = place * vec2(0.65, 1.35) - vec2(time * 0.23, time * 0.075);
			float swell = noise(p * 0.67);
			float mist = noise(p * vec2(0.85, 1.2) + vec2(swell * 1.3, time * 0.08));
			float density = smoothstep(0.37, 0.91, mist * 0.67 + swell * 0.33);
			float edge = texture2D(mistEdge, mistUv).r;
			gl_FragColor = vec4(baseTint, edge * density * strength * 0.43);
		#endif
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`;

export function mountStudioSurfaceEffects(
	scene: THREE.Scene,
	table: Pick<StudioTableScene, "width" | "height" | "cell" | "surfaceEffects">,
	project: (point: WallPoint) => THREE.Vector3,
	pixelRatio = 1,
) {
	if (!table.surfaceEffects?.length) return null;
	const cell = project({ x: table.cell, y: 0 }).distanceTo(
		project({ x: 0, y: 0 }),
	);
	const patches: {
		mesh:
			| THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
			| NonNullable<ReturnType<typeof makeStudioWeather>>;
		speed: number;
		edge?: THREE.DataTexture;
	}[] = [];
	for (const effect of table.surfaceEffects) {
		const strength = THREE.MathUtils.clamp(effect.intensity / 100, 0, 1);
		if (strength === 0) continue;
		const contour = effect.points.map(({ x, y }) => {
			const world = project({ x: x * table.width, y: y * table.height });
			return new THREE.Vector2(world.x, -world.z);
		});
		const triangles = THREE.ShapeUtils.triangulateShape(contour, []);
		if (!triangles.length) continue;
		const speed = effect.speed / 100;
		if (effect.kind !== "lava" && effect.kind !== "mist") {
			const weather = makeStudioWeather(
				effect.id,
				effect.kind,
				contour,
				triangles,
				strength,
				cell,
				pixelRatio,
			);
			if (weather) {
				scene.add(weather);
				patches.push({ mesh: weather, speed });
			}
			continue;
		}
		const lava = effect.kind === "lava";
		const mist = lava ? null : studioMistEdge(contour, cell);
		if (!lava && !mist) continue;
		const height = lava ? 0.032 : cell * 0.14;
		const geometry = new THREE.BufferGeometry()
			.setAttribute(
				"position",
				new THREE.Float32BufferAttribute(
					contour.flatMap(({ x, y }) => [x, height, -y]),
					3,
				),
			)
			.setIndex(triangles.flat());
		if (mist)
			geometry.setAttribute("uv", new THREE.Float32BufferAttribute(mist.uv, 2));
		geometry.computeBoundingSphere();
		const material = new THREE.ShaderMaterial({
			defines: lava ? { LAVA: 1 } : {},
			vertexShader,
			fragmentShader,
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide,
			uniforms: {
				cell: { value: cell },
				time: { value: 0 },
				strength: { value: strength },
				...(mist && { mistEdge: { value: mist.texture } }),
				baseTint: {
					value: new THREE.Color(
						lava ? "hsl(12, 75%, 26%)" : "hsl(213, 29%, 71%)",
					),
				},
				hotTint: { value: new THREE.Color("hsl(29, 97%, 59%)") },
			},
		});
		const mesh = new THREE.Mesh(geometry, material);
		mesh.name = `studio-effect-${effect.id}`;
		mesh.renderOrder = lava ? 0 : 2;
		scene.add(mesh);
		patches.push({ mesh, speed, edge: mist?.texture });
	}
	if (!patches.length) return null;
	let active = patches.filter(({ speed }) => speed > 0);
	return {
		setPixelRatio(ratio: number) {
			for (const { mesh } of patches) {
				const uniform = mesh.material.uniforms.pixelRatio;
				if (uniform) uniform.value = ratio;
			}
		},
		setView(view: THREE.Frustum) {
			active = patches.filter(
				({ mesh, speed }) => speed > 0 && view.intersectsObject(mesh),
			);
		},
		get animating() {
			return active.length > 0;
		},
		tick(seconds: number) {
			for (const { mesh, speed } of active)
				mesh.material.uniforms.time.value = seconds * speed;
		},
		dispose() {
			for (const { mesh, edge } of patches) {
				edge?.dispose();
				mesh.removeFromParent();
				mesh.geometry.dispose();
				mesh.material.dispose();
			}
		},
	};
}
