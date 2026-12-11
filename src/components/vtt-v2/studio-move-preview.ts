import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioMovePreview = {
	from: WallPoint;
	to: WallPoint;
	blocked: boolean;
};

export function mountStudioMovePreview(
	scene: THREE.Scene,
	project: (point: WallPoint) => THREE.Vector3,
	cell: number,
) {
	const layer = new THREE.Group();
	layer.visible = false;
	scene.add(layer);

	const material = new THREE.MeshBasicMaterial({
		transparent: true,
		opacity: 0.94,
		depthWrite: false,
		toneMapped: false,
	});
	const trail = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
		material,
	);
	const end = new THREE.Mesh(
		new THREE.RingGeometry(0.3 * cell, 0.37 * cell, 32).rotateX(-Math.PI / 2),
		material,
	);
	end.position.y = trail.position.y = 0.14;
	layer.add(trail, end);

	return {
		update(preview: StudioMovePreview | null) {
			layer.visible = Boolean(preview);
			if (!preview) return;
			const start = project(preview.from);
			const finish = project(preview.to);
			const dx = finish.x - start.x;
			const dz = finish.z - start.z;
			const length = Math.hypot(dx, dz);
			const trailLength = Math.max(0, length - 0.37 * cell);
			trail.visible = trailLength > 0;
			if (trail.visible) {
				const portion = trailLength / length / 2;
				trail.position.x = start.x + dx * portion;
				trail.position.z = start.z + dz * portion;
				trail.scale.set(
					trailLength,
					1,
					(preview.blocked ? 0.04 : 0.065) * cell,
				);
				trail.rotation.y = -Math.atan2(dz, dx);
			}
			end.position.x = finish.x;
			end.position.z = finish.z;
			material.color.set(
				preview.blocked ? "hsl(358, 88%, 69%)" : "hsl(179, 78%, 73%)",
			);
		},
		dispose() {
			layer.removeFromParent();
			trail.geometry.dispose();
			end.geometry.dispose();
			material.dispose();
		},
	};
}
