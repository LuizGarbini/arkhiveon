import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioMovePreview = {
	from: WallPoint;
	to: WallPoint;
	path?: readonly WallPoint[];
	blocked: boolean;
	overflow?: { segment: number; fraction: number };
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
	material.color.set("hsl(179, 78%, 73%)");
	const warning = material.clone();
	warning.color.set("hsl(39, 99%, 66%)");
	const blocked = material.clone();
	blocked.color.set("hsl(358, 88%, 69%)");
	const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	const trails: THREE.Mesh[] = [];

	const end = new THREE.Mesh(
		new THREE.RingGeometry(0.3 * cell, 0.37 * cell, 32).rotateX(-Math.PI / 2),
		material,
	);
	end.position.y = 0.14;
	layer.add(end);

	function drawTrail(
		index: number,
		start: THREE.Vector3,
		finish: THREE.Vector3,
		style: THREE.MeshBasicMaterial,
		trim = 0,
	) {
		let trail = trails[index];
		if (!trail) {
			trail = new THREE.Mesh(geometry, style);
			trail.position.y = 0.14;
			trails.push(trail);
			layer.add(trail);
		}
		const dx = finish.x - start.x;
		const dz = finish.z - start.z;
		const length = Math.hypot(dx, dz);
		const line = Math.max(0, length - trim);
		trail.visible = line > 0;
		if (!trail.visible) return;
		trail.material = style;
		const center = line / length / 2;
		trail.position.x = start.x + dx * center;
		trail.position.z = start.z + dz * center;
		trail.scale.set(line, 1, (style === material ? 0.065 : 0.04) * cell);
		trail.rotation.y = -Math.atan2(dz, dx);
	}

	return {
		update(preview: StudioMovePreview | null) {
			layer.visible = Boolean(preview);
			if (!preview) return;
			const path = preview.path ?? [preview.from, preview.to];
			const finish = project(preview.to);
			const overflow = preview.blocked ? undefined : preview.overflow;
			let start = project(path[0]);
			let count = 0;
			for (const [index, point] of path.slice(1).entries()) {
				const next = project(point);
				const trim = index === path.length - 2 ? 0.37 * cell : 0;
				if (overflow?.segment === index && overflow.fraction > 0) {
					const split = start.clone().lerp(next, overflow.fraction);
					const tail = split.distanceTo(next);
					drawTrail(count++, start, split, material, Math.max(0, trim - tail));
					start = split;
				}
				const style = preview.blocked
					? blocked
					: overflow && index >= overflow.segment
						? warning
						: material;
				drawTrail(count++, start, next, style, trim);
				start = next;
			}
			for (const trail of trails.slice(count)) trail.visible = false;
			end.position.x = finish.x;
			end.position.z = finish.z;
			end.material = preview.blocked ? blocked : overflow ? warning : material;
		},
		dispose() {
			layer.removeFromParent();
			geometry.dispose();
			end.geometry.dispose();
			material.dispose();
			warning.dispose();
			blocked.dispose();
		},
	};
}
