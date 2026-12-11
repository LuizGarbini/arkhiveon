import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioArea = {
	id: string;
	points: readonly WallPoint[];
	color: string;
	preview: boolean;
};

export function mountStudioAreas(
	scene: THREE.Scene,
	project: (point: WallPoint) => THREE.Vector3,
) {
	const areaLayer = new THREE.Group();
	scene.add(areaLayer);
	const burst = new THREE.PointLight("white", 0, 5, 2);
	scene.add(burst);
	const objects = new Map<
		string,
		{
			source: StudioArea;
			mesh: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>;
			outline: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
		}
	>();
	let pulse: { at: number; id: string } | null = null;
	let initialized = false;

	function remove(id: string) {
		const entry = objects.get(id);
		if (!entry) return;
		entry.mesh.removeFromParent();
		entry.mesh.geometry.dispose();
		entry.mesh.material.dispose();
		entry.outline.removeFromParent();
		entry.outline.geometry.dispose();
		entry.outline.material.dispose();
		objects.delete(id);
	}
	function update(
		areas: readonly StudioArea[],
		now: number,
		reducedMotion: boolean,
	) {
		const activeIds = new Set(areas.map(({ id }) => id));
		for (const id of objects.keys()) {
			if (!activeIds.has(id)) remove(id);
		}
		for (const area of areas) {
			const existing = objects.get(area.id);
			if (existing?.source === area) continue;
			remove(area.id);
			if (area.points.length < 3) continue;
			const coordinates = area.points.map(project);
			const points = coordinates.map(({ x, z }) => new THREE.Vector2(x, -z));
			const meshGeometry = new THREE.ShapeGeometry(new THREE.Shape(points));
			meshGeometry.rotateX(-Math.PI / 2);
			const color = new THREE.Color(area.color);
			const mesh = new THREE.Mesh(
				meshGeometry,
				new THREE.MeshBasicMaterial({
					color,
					transparent: true,
					opacity: area.preview ? 0.16 : 0.24,
					depthWrite: false,
					side: THREE.DoubleSide,
					toneMapped: false,
				}),
			);
			mesh.position.y = 0.14;
			const outline = new THREE.LineLoop(
				new THREE.BufferGeometry().setFromPoints(coordinates),
				new THREE.LineBasicMaterial({
					color,
					transparent: true,
					opacity: area.preview ? 0.62 : 0.93,
				}),
			);
			outline.position.y = 0.15;
			areaLayer.add(mesh, outline);
			objects.set(area.id, { source: area, mesh, outline });
			if (initialized && !existing && !area.preview && !reducedMotion) {
				const center = new THREE.Vector3();
				for (const coordinate of coordinates) center.add(coordinate);
				center.multiplyScalar(1 / coordinates.length);
				burst.position.copy(center);
				burst.position.y = 0.95;
				burst.color.copy(color);
				pulse = { at: now, id: area.id };
			}
		}
		initialized = true;
	}

	function tick(now: number) {
		if (!pulse) return;
		const entry = objects.get(pulse.id);
		const progress = Math.min(1, Math.max(0, (now - pulse.at) / 480));
		if (entry) entry.mesh.material.opacity = 0.24 + (1 - progress) * 0.31;
		burst.intensity = (1 - progress) ** 3 * 30;
		if (progress === 1) pulse = null;
	}

	return {
		update,
		tick,
		get animating() {
			return pulse !== null;
		},
		dispose() {
			for (const id of objects.keys()) remove(id);
			areaLayer.removeFromParent();
			burst.removeFromParent();
		},
	};
}
