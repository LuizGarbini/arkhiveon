import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioMovePreview = {
	from: WallPoint;
	to: WallPoint;
	path?: readonly WallPoint[];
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
	const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	const trails: THREE.Mesh[] = [];

	const end = new THREE.Mesh(
		new THREE.RingGeometry(0.3 * cell, 0.37 * cell, 32).rotateX(-Math.PI / 2),
		material,
	);
	end.position.y = 0.14;
	layer.add(end);

	return {
		update(preview: StudioMovePreview | null) {
			layer.visible = Boolean(preview);
			if (!preview) return;
			const path = preview.path ?? [preview.from, preview.to];
			const finish = project(preview.to);
			let start = project(path[0]);
			for (const [index, point] of path.slice(1).entries()) {
				const next = project(point);
				let trail = trails[index];
				if (!trail) {
					trail = new THREE.Mesh(geometry, material);
					trail.position.y = 0.14;
					trails.push(trail);
					layer.add(trail);
				}
				const dx = next.x - start.x;
				const dz = next.z - start.z;
				const length = Math.hypot(dx, dz);
				const trim = index === path.length - 2 ? 0.37 * cell : 0;
				const line = Math.max(0, length - trim);
				trail.visible = line > 0;
				if (trail.visible) {
					const center = line / length / 2;
					trail.position.x = start.x + dx * center;
					trail.position.z = start.z + dz * center;
					trail.scale.set(line, 1, (preview.blocked ? 0.04 : 0.065) * cell);
					trail.rotation.y = -Math.atan2(dz, dx);
				}
				start = next;
			}
			for (const trail of trails.slice(path.length - 1)) trail.visible = false;
			end.position.x = finish.x;
			end.position.z = finish.z;
			material.color.set(
				preview.blocked ? "hsl(358, 88%, 69%)" : "hsl(179, 78%, 73%)",
			);
		},
		dispose() {
			layer.removeFromParent();
			geometry.dispose();
			end.geometry.dispose();
			material.dispose();
		},
	};
}
