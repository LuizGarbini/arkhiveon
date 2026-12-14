import * as THREE from "three";
import type { TableAttackProjectile } from "@/lib/vtt/roll-store";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioAttackAim = {
	previewFrom?: WallPoint;
	attackerId: string;
	targetId: string;
	obstructed: boolean;
};

export type StudioAttackOutcome = "hit" | "miss" | "critical";

export type StudioAttackFeedback = {
	attackerId: string;
	targetId: string;
	outcome: StudioAttackOutcome | "targeted";
	projectile?: TableAttackProjectile;
	started: number;
};

export function mountStudioAttackAim(scene: THREE.Scene, cell: number) {
	const geometry = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: {
			color: { value: new THREE.Color() },
			segments: { value: 0 },
		},
		vertexShader: `
			varying float along;
			void main() {
				along = uv.y;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: `
			uniform vec3 color;
			uniform float segments;
			varying float along;
			void main() {
				if (segments > 0.0 && fract(along * segments) > 0.57) discard;
				float opacity = smoothstep(0.0, 0.13, min(along, 1.0 - along));
				gl_FragColor = vec4(color, opacity * 0.92);
				#include <colorspace_fragment>
			}
		`,
	});
	const trace = new THREE.Mesh(geometry, material);
	trace.name = "studio-attack-aim";
	trace.visible = false;
	scene.add(trace);

	const start = new THREE.Vector3();
	const end = new THREE.Vector3();
	const direction = new THREE.Vector3();
	const up = new THREE.Vector3(0, 1, 0);
	const clear = new THREE.Color("hsl(44, 94%, 70%)");
	const blocked = new THREE.Color("hsl(353, 87%, 70%)");
	const radius = Math.max(0.01, cell * 0.022);

	return {
		update(
			attacker: THREE.Object3D | undefined,
			target: THREE.Object3D | undefined,
			obstructed: boolean,
			preview?: THREE.Vector3,
		) {
			trace.visible = false;
			if (!attacker?.visible || !target?.visible) return;
			start.copy(attacker.position);
			if (preview) {
				start.x = preview.x;
				start.z = preview.z;
			}
			start.y += Math.max(0.13, attacker.scale.y * 0.28);
			end.copy(target.position).y += Math.max(0.13, target.scale.y * 0.28);
			direction.subVectors(end, start);
			const length = direction.length();
			if (length < cell * 0.2 || length < 0.001) return;
			trace.visible = true;
			trace.position.lerpVectors(start, end, 0.5);
			trace.quaternion.setFromUnitVectors(up, direction.normalize());
			trace.scale.set(radius, length, radius);
			material.uniforms.color.value.copy(obstructed ? blocked : clear);
			material.uniforms.segments.value =
				obstructed || preview
					? Math.max(2, Math.round(length / Math.max(0.12, cell * 0.42)))
					: 0;
		},
		dispose() {
			trace.removeFromParent();
			geometry.dispose();
			material.dispose();
		},
	};
}
