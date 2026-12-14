import * as THREE from "three";
import type { StudioAimStatus } from "./studio-aim-status";

const statusId = {
	normal: 0,
	long: 1,
	outside: 2,
	blocked: 3,
	unknown: 4,
} as const satisfies Record<StudioAimStatus, number>;

function markerGeometry(capacity: number) {
	const geometry = new THREE.InstancedBufferGeometry();
	geometry.setIndex([0, 1, 2, 0, 2, 3]);
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(
			[-0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5],
			3,
		),
	);
	geometry.setAttribute(
		"aimPlacement",
		new THREE.InstancedBufferAttribute(
			new Float32Array(capacity * 4),
			4,
		).setUsage(THREE.DynamicDrawUsage),
	);
	geometry.setAttribute(
		"aimStatus",
		new THREE.InstancedBufferAttribute(new Uint8Array(capacity), 1).setUsage(
			THREE.DynamicDrawUsage,
		),
	);
	geometry.instanceCount = 0;
	return geometry;
}

export function mountStudioAimMarkers(scene: THREE.Scene, cell: number) {
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		toneMapped: false,
		uniforms: {
			inks: {
				value: [
					new THREE.Color("hsl(160, 87%, 71%)"),
					new THREE.Color("hsl(42, 96%, 66%)"),
					new THREE.Color("hsl(216, 14%, 73%)"),
					new THREE.Color("hsl(355, 94%, 71%)"),
					new THREE.Color("hsl(209, 90%, 84%)"),
				],
			},
		},
		vertexShader: `
			attribute vec4 aimPlacement;
			attribute float aimStatus;
			uniform vec3 inks[5];
			varying vec2 localPoint;
			varying float mark;
			varying vec3 tint;
			void main() {
				localPoint = position.xz;
				mark = aimStatus;
				tint = inks[int(aimStatus)];
				vec3 center = aimPlacement.xyz + position * aimPlacement.w;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(center, 1.0);
			}
		`,
		fragmentShader: `
			varying vec2 localPoint;
			varying float mark;
			varying vec3 tint;
			void main() {
				// O aro cabe entre a base (0,319) e a seleção (0,388).
				vec2 p = abs(localPoint);
				float radius = length(p);
				float pixel = clamp(fwidth(radius), 0.001, 0.09);
				float halfWidth = clamp(pixel * 0.65, 0.017, 0.028);
				float ring = abs(radius - 0.356) - halfWidth;
				float major = max(p.x, p.y);
				float minor = min(p.x, p.y);
				float seam = min(minor, (major - minor) * 0.7071);
				float d;
				if (mark < 0.5) {
					// Quatro pontas voltadas para a miniatura.
					float point = max(minor * 1.8 + 0.337 - major, major - 0.444);
					d = min(max(ring, 0.055 - minor), point);
				} else if (mark < 1.5) {
					d = max(ring, 0.045 - seam);
				} else if (mark < 2.5) {
					d = length(vec2(radius - 0.356, seam)) - 0.029;
				} else if (mark < 3.5) {
					// Duas cruzes interrompem o traço nos alvos bloqueados.
					vec2 q = abs(p - vec2(0.394, 0.0));
					float crossMark = max(abs(q.x - q.y) * 0.7071 - halfWidth, max(q.x, q.y) - 0.063);
					d = min(max(ring, 0.095 - p.y), crossMark);
				} else {
					d = max(ring, 0.104 - minor);
				}
				float line = 1.0 - smoothstep(-pixel * 0.5, pixel * 0.5, d);
				float shadow = 1.0 - smoothstep(0.0, 0.018 + pixel * 0.65, d);
				gl_FragColor = vec4(tint * line, line * 0.94 + (1.0 - line) * shadow * 0.55);
				#include <colorspace_fragment>
			}
		`,
	});
	const mesh = new THREE.Mesh(markerGeometry(8), material);
	mesh.name = "studio-aim-markers";
	mesh.visible = false;
	// As posições vêm de aimPlacement, fora dos limites do quadrado unitário.
	mesh.frustumCulled = false;
	mesh.raycast = () => {};
	scene.add(mesh);

	return {
		update(
			statuses: ReadonlyMap<string, StudioAimStatus> | undefined,
			tokens: ReadonlyMap<string, THREE.Group>,
			selectedTargetId?: string,
		) {
			mesh.visible = false;
			mesh.geometry.instanceCount = 0;
			if (!statuses?.size) return;
			const capacity = mesh.geometry.attributes.aimStatus.count;
			if (statuses.size > capacity) {
				mesh.geometry.dispose();
				mesh.geometry = markerGeometry(Math.max(capacity * 2, statuses.size));
			}
			const { aimPlacement, aimStatus } = mesh.geometry.attributes;
			let count = 0;
			for (const [id, status] of statuses) {
				const token = tokens.get(id);
				if (!token?.visible || id === selectedTargetId) continue;
				const { x, y, z } = token.position;
				const size = token.scale.x;
				const height =
					Math.max(0.074, size * 0.044) + Math.min(cell * 0.004, 0.01);
				aimPlacement.setXYZW(count, x, y + height, z, size);
				aimStatus.setX(count, statusId[status]);
				count++;
			}
			if (!count) return;
			aimPlacement.needsUpdate = true;
			aimStatus.needsUpdate = true;
			mesh.geometry.instanceCount = count;
			mesh.visible = true;
		},
		dispose() {
			mesh.removeFromParent();
			mesh.geometry.dispose();
			material.dispose();
		},
	};
}
