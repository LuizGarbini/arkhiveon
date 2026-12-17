import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";
import { studioMistEdge } from "./studio-mist-edge";
import type { StudioTableScene } from "./studio-table-model";
import { makeStudioWeather } from "./studio-weather";

const vertexShader = `
	uniform float cell;
	varying vec2 place;
	varying vec2 mistUv;
	void main() {
		place = position.xz / cell;
		mistUv = uv;
		gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
	}
`;

const fragmentShader = `
	uniform float time;
	uniform float strength;
	uniform vec3 baseTint;
	uniform vec3 hotTint;
	varying vec2 place;
	uniform sampler2D mistEdge;
	varying vec2 mistUv;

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
			// Placas de crosta que derivam devagar. A lava viva aparece nas juntas e
			// nas fendas, e esfria em rocha escura perto da margem.
			float shore = texture2D(mistEdge, mistUv).r;
			vec2 flow = place * 0.72 - vec2(time * 0.035, time * 0.07);
			vec2 bend = vec2(noise(flow * 1.7), noise(flow * 1.7 + 9.2)) - 0.5;
			vec2 q = flow + bend * 0.95;
			vec2 i = floor(q);
			vec2 f = fract(q);
			float first = 8.0;
			float second = 8.0;
			float plate = 0.0;
			for (int y = -1; y <= 1; y++)
				for (int x = -1; x <= 1; x++) {
					vec2 cell = vec2(float(x), float(y));
					float seed = hash(i + cell);
					vec2 point = cell + 0.5 + 0.36 * sin(time * 0.16 + 6.2831 * vec2(seed, fract(seed * 5.71)));
					float gap = length(point - f);
					if (gap < first) { second = first; first = gap; plate = seed; }
					else second = min(second, gap);
				}
			float grit = noise(place * 5.1 + bend) * 0.6 + noise(place * 13.0) * 0.4;
			float pulse = 0.5 + 0.5 * sin(time * 0.7 + plate * 6.2831);
			float joint = second - first + (grit - 0.5) * 0.16;
			float open = mix(0.07, 0.22, smoothstep(0.35, 0.85, noise(flow * 0.9 + 3.1)));
			float vein = 1.0 - smoothstep(open * 0.25, open, joint);
			float glow = 1.0 - smoothstep(open, open + 0.42, joint);
			float crackle = 1.0 - smoothstep(0.0, 0.045, abs(noise(place * 2.7 + bend * 2.0) - 0.5));
			float heat = clamp(vein + crackle * 0.4 * (0.35 + pulse * 0.4) * (1.0 - vein), 0.0, 1.0);
			float cooled = 1.0 - smoothstep(0.05, 0.85, shore + (grit - 0.5) * 0.5);
			heat *= 1.0 - cooled * 0.86;
			vec3 crust = mix(vec3(0.012, 0.008, 0.008), vec3(0.06, 0.034, 0.03), grit) * (0.75 + plate * 0.6);
			vec3 tint = crust + baseTint * glow * (0.55 + 0.3 * pulse) * (1.0 - cooled * 0.8);
			tint = mix(tint, hotTint * 0.82, heat);
			tint = mix(tint, vec3(1.0, 0.66, 0.22) * 1.15, pow(heat, 5.0) * (0.45 + 0.3 * pulse));
			float rim = smoothstep(0.02, 0.3, shore + (grit - 0.5) * 0.26);
			gl_FragColor = vec4(tint, rim * mix(0.86, 1.0, strength));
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
		const mist = studioMistEdge(contour, cell);
		if (!mist) continue;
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
				mistEdge: { value: mist.texture },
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
		patches.push({ mesh, speed, edge: mist.texture });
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
