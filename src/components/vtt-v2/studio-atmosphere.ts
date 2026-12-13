import * as THREE from "three";
import type { StudioAuthoredEnvironment } from "@/lib/vtt/studio-environment";
import type { WallPoint } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import tavern from "./studio-tavern-layout.json";

const cryptRooms = [
	[2.16, 5.16, 7.84, 10.84],
	[8.12, 7.18, 11.88, 8.82],
	[12.16, 3.16, 21.84, 12.84],
] as const;

type Project = (point: WallPoint) => THREE.Vector3;

function mountGroundMist(group: THREE.Group, cell: number, at: Project) {
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: {
			time: { value: 0 },
			cell: { value: cell },
			tint: { value: new THREE.Color("hsl(173, 30%, 62%)") },
		},
		vertexShader: `
			uniform float cell;
			varying vec2 mistUV;
			varying vec2 mistPlace;

			void main() {
				mistUV = uv;
				mistPlace = (modelMatrix * vec4(position, 1.0)).xz / cell;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: `
			uniform float time;
			uniform vec3 tint;
			varying vec2 mistUV;
			varying vec2 mistPlace;

			float hash(vec2 p) {
				return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
			}

			float noise(vec2 p) {
				vec2 cell = floor(p);
				vec2 f = fract(p);
				f = f * f * (3.0 - 2.0 * f);
				return mix(
					mix(hash(cell), hash(cell + vec2(1, 0)), f.x),
					mix(hash(cell + vec2(0, 1)), hash(cell + 1.0), f.x), f.y
				);
			}

			void main() {
				vec2 edge = smoothstep(vec2(0.0), vec2(0.14, 0.24), min(mistUV, 1.0 - mistUV));
				vec2 p = mistPlace * vec2(0.39, 0.86);
				vec2 wind = vec2(time * 0.13, time * 0.034);
				float shape = noise(p * 0.55 - wind);
				float strands = noise((p + vec2(shape * 0.72, shape * 0.2) - wind) * 1.9);
				float density = smoothstep(0.41, 0.83, shape * 0.72 + strands * 0.28);
				gl_FragColor = vec4(tint, edge.x * edge.y * density * 0.27);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	const patches = cryptRooms.map(([left, top, right, bottom]) => {
		const geometry = new THREE.PlaneGeometry(
			(right - left) * cell,
			(bottom - top) * cell,
		);
		const mesh = new THREE.Mesh(geometry, material);
		mesh.rotation.x = -Math.PI / 2;
		mesh.position
			.copy(at({ x: (left + right) / 2, y: (top + bottom) / 2 }))
			.setY(cell * 0.11);
		mesh.name = "Névoa baixa da cripta";
		group.add(mesh);
		return mesh;
	});
	return {
		update(seconds: number) {
			material.uniforms.time.value = seconds;
		},
		dispose() {
			for (const patch of patches) patch.geometry.dispose();
			material.dispose();
		},
	};
}

function mountMotes(
	group: THREE.Group,
	theme: StudioAuthoredEnvironment,
	cell: number,
	at: Project,
) {
	const crypt = theme === "crypt";
	const random = harborRandom(crypt ? 2919 : 8423);
	const centers: number[] = [];
	const motion: number[] = [];
	const colors: number[] = [];
	const color = new THREE.Color();
	const count = crypt ? 48 : 42;
	const [hearthX, hearthY] = tavern.hearth;

	for (let i = 0; i < count; i++) {
		const ember = !crypt && i < 28;
		let origin: THREE.Vector3;
		if (crypt) {
			const [left, top, right, bottom] = cryptRooms[i % cryptRooms.length];
			origin = at({
				x: THREE.MathUtils.lerp(left + 0.34, right - 0.34, random()),
				y: THREE.MathUtils.lerp(top + 0.34, bottom - 0.34, random()),
			}).setY((0.22 + random() * 0.66) * cell);
		} else if (ember) {
			origin = at({
				x: hearthX + 0.34 + random() * 0.32,
				y: hearthY + (random() - 0.5) * 0.74,
			}).setY((0.46 + random() * 0.28) * cell);
		} else {
			origin = at({ x: 3.4 + random() * 4.3, y: 3.6 + random() * 3.7 }).setY(
				(0.53 + random() * 0.96) * cell,
			);
		}

		centers.push(origin.x, origin.y, origin.z);
		motion.push(
			random(),
			ember ? 0.24 + random() * 0.24 : 0.09 + random() * 0.12,
			random(),
			ember ? 1 : 0,
		);
		color.setHSL(
			(crypt ? 165 + random() * 22 : ember ? 24 + random() * 21 : 42) / 360,
			ember ? 0.94 : 0.44,
			ember ? 0.58 + random() * 0.19 : 0.66,
			THREE.SRGBColorSpace,
		);
		colors.push(color.r, color.g, color.b);
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(centers, 3),
	);
	geometry.setAttribute("aMotion", new THREE.Float32BufferAttribute(motion, 4));
	geometry.setAttribute("aTint", new THREE.Float32BufferAttribute(colors, 3));
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		uniforms: {
			time: { value: 0 },
			cell: { value: cell },
			pixelRatio: { value: 1 },
		},
		vertexShader: `
			attribute vec4 aMotion;
			attribute vec3 aTint;
			uniform float time;
			uniform float cell;
			uniform float pixelRatio;
			varying float moteAlpha;
			varying vec3 moteTint;

			void main() {
				float age = fract(time * aMotion.y + aMotion.x);
				float phase = age * 6.28318 + aMotion.z * 6.28318;
				vec3 center = position;
				float ember = aMotion.w;
				center.x += cell * (0.14 * sin(phase) + ember * age * 0.45);
				center.z += cell * 0.16 * cos(phase * 0.8 + aMotion.x * 3.0);
				center.y += cell * mix(0.1 * sin(phase), age * (0.85 + aMotion.z * 0.44), ember);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(center, 1.0);
				gl_PointSize = pixelRatio * (2.6 + aMotion.z * 3.6 + ember * 1.2) * (0.9 - 0.26 * age);
				moteAlpha = smoothstep(0.0, 0.17, age) * (1.0 - smoothstep(0.46, 1.0, age)) * mix(0.38, 0.85, ember);
				moteTint = aTint;
			}
		`,
		fragmentShader: `
			varying float moteAlpha;
			varying vec3 moteTint;

			void main() {
				float edge = length(gl_PointCoord - 0.5) * 2.0;
				float glow = 1.0 - smoothstep(0.01, 0.97, edge);
				gl_FragColor = vec4(moteTint, glow * glow * moteAlpha);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	const points = new THREE.Points(geometry, material);
	points.frustumCulled = false;
	points.name = crypt ? "Partículas da cripta" : "Brasas e poeira da estalagem";
	group.add(points);

	return {
		visible(show: boolean) {
			points.visible = show;
		},
		update(seconds: number, pixelRatio: number) {
			material.uniforms.time.value = seconds;
			material.uniforms.pixelRatio.value = pixelRatio;
		},
		dispose() {
			geometry.dispose();
			material.dispose();
		},
	};
}

export function mountStudioAtmosphere(
	scene: THREE.Scene,
	theme: StudioAuthoredEnvironment,
	cell: number,
	project: Project,
	reducedMotion: boolean,
) {
	const group = new THREE.Group();
	scene.add(group);
	const at: Project = ({ x, y }) => project({ x: x * cell, y: y * cell });
	const scale = at({ x: 1, y: 0 }).distanceTo(at({ x: 0, y: 0 }));
	const mist = theme === "crypt" ? mountGroundMist(group, scale, at) : null;
	const motes = mountMotes(group, theme, scale, at);
	motes.visible(!reducedMotion);
	return {
		setTactical(tactical: boolean) {
			group.visible = !tactical;
		},
		setReducedMotion(reduced: boolean) {
			motes.visible(!reduced);
		},
		update(time: number, pixelRatio: number) {
			if (!group.visible) return;
			mist?.update(time);
			motes.update(time, pixelRatio);
		},
		dispose() {
			mist?.dispose();
			motes.dispose();
			group.removeFromParent();
		},
	};
}
