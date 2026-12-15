import * as THREE from "three";
import { harborRandom } from "./harbor-layout";

export function mountStudioForgeEmbers(
	mouth: THREE.Group,
	size: number,
	seed: number,
	fixture: "forge" | "hearth" = "forge",
) {
	const random = harborRandom(seed);
	const hearth = fixture === "hearth";
	const positions: number[] = [];
	const particles: number[] = [];
	for (const { kind, count, spread, depth, y, z } of [
		{ kind: 0, count: 27, spread: 0.24, depth: 0.145, y: 0.023, z: -0.055 },
		{ kind: 1, count: 12, spread: 0.2, depth: 0.08, y: 0.04, z: 0 },
		{ kind: 2, count: 7, spread: 0.095, depth: 0.055, y: 0.59, z: -0.36 },
	]) {
		// No fogão fechado a fumaça sobe pela chaminé. Só as brasas e as
		// fagulhas baixas ficam visíveis sob a verga.
		if (hearth && kind === 2) continue;
		for (let i = 0; i < count; i++) {
			const angle = random() * 2 * Math.PI;
			const radius = Math.sqrt(random());
			positions.push(
				Math.cos(angle) * radius * spread,
				y + random() * 0.018,
				z + Math.sin(angle) * radius * depth + (hearth ? 0.048 : 0),
			);
			particles.push(kind, random(), random(), random());
		}
	}
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
	geometry.setAttribute(
		"particle",
		new THREE.Float32BufferAttribute(particles, 4),
	);
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: {
			time: { value: 0 },
			heat: { value: 0 },
			motion: { value: 1 },
			size: { value: size },
			pixelsPerUnit: { value: 1 },
			coalColor: { value: new THREE.Color("hsl(9, 94%, 39%)") },
			sparkColor: { value: new THREE.Color("hsl(40, 100%, 69%)") },
			smokeColor: { value: new THREE.Color("hsl(31, 12%, 46%)") },
		},
		vertexShader: `
			attribute vec4 particle;
			uniform float time, heat, motion, size, pixelsPerUnit;
			varying float kind, alpha, warmth, phase;

			void main() {
				kind = particle.x;
				phase = particle.w;
				vec3 point = position;
				float diameter;
				if (kind < 0.5) {
					diameter = mix(0.047, 0.103, particle.z);
					float pulse = sin(time * (1.2 + particle.z) + particle.y * 6.28318);
					warmth = clamp(0.15 + particle.w * 0.44 + motion * (pulse * 0.16 + heat * 0.17), 0.0, 0.82);
					alpha = 0.88;
				} else if (kind < 1.5) {
					float age = fract(time * mix(0.56, 1.1, particle.z) + particle.y);
					point.x += (particle.w - 0.5) * age * 0.31;
					point.y += age * (0.32 - age * 0.12);
					point.z += 0.12 * age;
					diameter = mix(0.017, 0.037, particle.z) * (1.0 - age * 0.5);
					warmth = 1.0 - age * 0.7;
					alpha = motion * smoothstep(0.0, 0.13, age) * (1.0 - age) * 0.83;
				} else {
					float age = fract(time * mix(0.19, 0.29, particle.z) + particle.y);
					point.x += age * (particle.w - 0.44) * 0.39;
					point.y += age * 0.66;
					point.z += 0.09 * age;
					diameter = mix(0.14, 0.37, age);
					warmth = 0.0;
					alpha = motion * smoothstep(0.0, 0.22, age) * (1.0 - age) * 0.21;
				}
				gl_Position = projectionMatrix * modelViewMatrix * vec4(point * size, 1.0);
				gl_PointSize = clamp(diameter * size * pixelsPerUnit, 1.0, 56.0);
			}
		`,
		fragmentShader: `
			uniform vec3 coalColor, sparkColor, smokeColor;
			varying float kind, alpha, warmth, phase;

			void main() {
				vec2 point = gl_PointCoord * 2.0 - 1.0;
				float angle = atan(point.y, point.x);
				float edge = length(point) + 0.085 * sin(angle * 3.0 + phase * 6.28318);
				float soft = 1.0 - smoothstep(kind > 1.5 ? 0.05 : 0.38, 1.0, edge);
				vec3 tint = kind > 1.5
					? smokeColor
					: mix(coalColor, sparkColor, warmth * (0.62 + 0.38 * soft));
				gl_FragColor = vec4(tint, alpha * soft * soft);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	const cloud = new THREE.Points(geometry, material);
	cloud.name = hearth
		? "Brasas e fagulhas da lareira"
		: "Brasas, fagulhas e fumaça da forja";
	// The hearth uses its light radius to cull the whole effect together.
	cloud.frustumCulled = false;
	const drawingSize = new THREE.Vector2();
	cloud.onBeforeRender = (renderer, _scene, camera) => {
		material.uniforms.pixelsPerUnit.value =
			0.5 *
			renderer.getDrawingBufferSize(drawingSize).y *
			camera.projectionMatrix.elements[5];
	};
	mouth.add(cloud);

	return {
		setVisible(visible: boolean) {
			cloud.visible = visible;
		},
		setReducedMotion(reduced: boolean) {
			material.uniforms.motion.value = reduced ? 0 : 1;
		},
		tick(time: number, heat: number) {
			material.uniforms.time.value = time;
			material.uniforms.heat.value = heat;
		},
		dispose() {
			cloud.removeFromParent();
			geometry.dispose();
			material.dispose();
		},
	};
}
