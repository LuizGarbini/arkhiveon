import * as THREE from "three";
import type { StudioAttackFeedback } from "./studio-attack-aim";

export function mountStudioAttackProjectile(scene: THREE.Scene, cell: number) {
	const geometry = new THREE.ConeGeometry(1, 1, 8);
	const material = new THREE.MeshBasicMaterial({
		toneMapped: false,
		transparent: true,
		depthWrite: false,
		opacity: 0.88,
	});
	const trail = new THREE.Mesh(geometry, material);
	trail.name = "studio-attack-projectile";
	trail.visible = false;
	trail.raycast = () => {};
	scene.add(trail);

	const origin = new THREE.Vector3();
	const destination = new THREE.Vector3();
	const targetOffset = new THREE.Vector3();
	const head = new THREE.Vector3();
	const tail = new THREE.Vector3();
	const up = new THREE.Vector3(0, 1, 0);
	const direction = new THREE.Vector3();
	let height = 0;

	function pointAt(output: THREE.Vector3, progress: number) {
		output.lerpVectors(origin, destination, progress);
		output.y += 4 * height * progress * (1 - progress);
	}

	return {
		launch(
			attacker: THREE.Object3D,
			target: THREE.Object3D,
			outcome: StudioAttackFeedback["outcome"],
		) {
			origin.copy(attacker.position).y += attacker.scale.y * 0.55;
			destination.copy(target.position).y += target.scale.y * 0.52;
			const distance = origin.distanceTo(destination);
			direction.subVectors(destination, origin).setY(0).normalize();
			const offset = Math.min(cell * 0.28, distance * 0.22);
			origin.addScaledVector(direction, offset);
			if (outcome === "miss") {
				const lateral = target.scale.x * 0.65 + cell * 0.18;
				destination.x += direction.z * lateral;
				destination.z -= direction.x * lateral;
			} else if (outcome === "targeted") {
				// O disparo público aponta a direção sem afirmar que acertou.
				destination.addScaledVector(
					direction,
					-Math.min(target.scale.x * 0.65, distance * 0.35),
				);
			}
			targetOffset.subVectors(destination, target.position);
			height = THREE.MathUtils.clamp(distance * 0.07, 0, cell * 0.65);
			material.color.set(
				outcome === "critical" ? "hsl(278, 94%, 79%)" : "hsl(43, 95%, 78%)",
			);
			return THREE.MathUtils.clamp(102 + (distance / cell) * 14, 120, 220);
		},
		paint(
			progress: number,
			target: THREE.Object3D,
			covered: (point: THREE.Vector3) => boolean,
		) {
			destination.copy(target.position).add(targetOffset);
			pointAt(head, progress);
			pointAt(tail, Math.max(0, progress - 0.27));
			trail.position.lerpVectors(tail, head, 0.5);
			direction.subVectors(head, tail);
			const length = direction.length();
			trail.visible =
				length > 0.001 &&
				!covered(head) &&
				!covered(tail) &&
				!covered(trail.position);
			if (!trail.visible) return;
			trail.quaternion.setFromUnitVectors(up, direction.normalize());
			trail.scale.set(cell * 0.062, length, cell * 0.062);
		},
		hide() {
			trail.visible = false;
		},
		dispose() {
			trail.removeFromParent();
			geometry.dispose();
			material.dispose();
		},
	};
}
