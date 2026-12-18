import {
	Box3,
	Matrix4,
	type Mesh,
	type Object3D,
	Ray,
	type Raycaster,
	Vector3,
} from "three";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";

export function createStudioDoorPicker(
	doors: ReadonlyMap<string, Object3D>,
	walls: readonly VTTWall[],
) {
	const targets: {
		id: string;
		door: Object3D;
		bounds: Box3;
		point: WallPoint;
	}[] = [];
	const inverse = new Matrix4();
	const relative = new Matrix4();
	const localBounds = new Box3();
	const localRay = new Ray();
	const contact = new Vector3();

	for (const wall of walls) {
		if (wall.kind !== "door") continue;
		const door = doors.get(wall.id);
		if (!door) continue;

		// Fit the volume in the leaf's own axes so it follows the hinge and cutaway.
		door.updateWorldMatrix(true, true);
		inverse.copy(door.matrixWorld).invert();
		const bounds = new Box3();
		door.traverse((object) => {
			if (!("isMesh" in object) || object.isMesh !== true || !object.visible)
				return;
			const { geometry } = object as Mesh;
			if (!geometry.boundingBox) geometry.computeBoundingBox();
			if (!geometry.boundingBox) return;
			relative.multiplyMatrices(inverse, object.matrixWorld);
			bounds.union(
				localBounds.copy(geometry.boundingBox).applyMatrix4(relative),
			);
		});
		if (bounds.isEmpty()) continue;
		targets.push({
			id: wall.id,
			door,
			bounds,
			point: { x: (wall.x1 + wall.x2) / 2, y: (wall.y1 + wall.y2) / 2 },
		});
	}

	return ({ ray, near, far }: Raycaster) => {
		let nearest: { id: string; point: WallPoint; distance: number } | undefined;
		for (const { id, door, bounds, point } of targets) {
			if (!door.visible) continue;
			door.updateWorldMatrix(true, false);
			localRay.copy(ray).applyMatrix4(inverse.copy(door.matrixWorld).invert());
			if (!localRay.intersectBox(bounds, contact)) continue;
			const distance = contact
				.applyMatrix4(door.matrixWorld)
				.distanceTo(ray.origin);
			if (
				distance >= near &&
				distance <= far &&
				(!nearest || distance < nearest.distance)
			)
				nearest = { id, point, distance };
		}
		return nearest;
	};
}
