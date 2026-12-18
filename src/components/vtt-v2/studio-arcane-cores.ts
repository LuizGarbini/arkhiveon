import * as THREE from "three";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import type { WallPoint } from "@/lib/vtt/walls";

export function mountStudioArcaneCores(
	scene: THREE.Scene,
	furniture: readonly StudioFurniture[],
	project: (point: WallPoint) => THREE.Vector3,
	worldScale: number,
) {
	const pieces = furniture.filter(
		({ kind }) => kind === "scrying-orb" || kind === "arcane-machine",
	);
	if (!pieces.length) return null;

	const geometry = new THREE.SphereGeometry(0.5, 20, 14);
	const uniforms = {
		time: { value: 0 },
		deep: { value: new THREE.Color("hsl(257, 73%, 24%)") },
		glow: { value: new THREE.Color("hsl(275, 90%, 69%)") },
		light: { value: new THREE.Color("hsl(173, 91%, 74%)") },
	};
	const material = new THREE.ShaderMaterial({
		uniforms,
		vertexShader: `
			uniform float time;
			varying vec3 surface;
			varying vec3 viewNormal;
			varying float phase;
			void main() {
				surface = normalize(position);
				phase = dot(instanceMatrix[3].xz, vec2(0.61, 0.79));
				vec3 moved = position;
				moved.y += 0.065 * sin(time * 1.6 + phase);
				viewNormal = normalize(mat3(modelViewMatrix * instanceMatrix) * normal);
				gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(moved, 1.0);
			}
		`,
		fragmentShader: `
			uniform float time;
			uniform vec3 deep;
			uniform vec3 glow;
			uniform vec3 light;
			varying vec3 surface;
			varying vec3 viewNormal;
			varying float phase;
			void main() {
				vec3 p = normalize(surface);
				float t = time * 0.82 + phase;
				float swirls = sin(p.x * 6.7 + sin(p.z * 5.0 + t) * 1.8 + p.y * 5.2 - t);
				float filament = smoothstep(0.42, 0.99, swirls) * smoothstep(-0.8, 0.46, p.y);
				float rim = pow(1.0 - abs(normalize(viewNormal).z), 2.5);
				vec3 color = mix(deep, glow, 0.18 + 0.56 * filament + 0.26 * rim);
				color = mix(color, light, smoothstep(0.86, 1.0, filament) * 0.65 + rim * 0.16);
				gl_FragColor = vec4(color, 1.0);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	const cores = new THREE.InstancedMesh(geometry, material, pieces.length);
	cores.name = "studio-arcane-cores";
	const transform = new THREE.Object3D();
	let largest = 0;
	for (const [index, item] of pieces.entries()) {
		const scale = item.size * worldScale;
		const diameter = scale * (item.kind === "scrying-orb" ? 0.39 : 0.33);
		transform.position.copy(project(item.point));
		transform.position.y +=
			scale * (item.kind === "scrying-orb" ? 0.625 : 0.622);
		transform.scale.setScalar(diameter);
		transform.updateMatrix();
		cores.setMatrixAt(index, transform.matrix);
		largest = Math.max(largest, diameter);
	}
	cores.computeBoundingSphere();
	if (cores.boundingSphere) cores.boundingSphere.radius += largest * 0.065;
	scene.add(cores);

	return {
		tick(seconds: number) {
			uniforms.time.value = seconds;
		},
		dispose() {
			cores.removeFromParent();
			cores.dispose();
			geometry.dispose();
			material.dispose();
		},
	};
}
