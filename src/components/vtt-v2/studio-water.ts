import * as THREE from "three";
import { STUDIO_WATER_SCALE } from "@/lib/vtt/studio-water";
import type { LightLevel } from "@/lib/vtt/vision";
import type { WallPoint } from "@/lib/vtt/walls";
import { waterMaterial } from "./harbor-materials";
import type { StudioTableScene } from "./studio-table-model";

type WaterTable = Pick<
	StudioTableScene,
	"width" | "height" | "top" | "bottom" | "water"
>;

export function mountStudioWater(
	scene: THREE.Scene,
	table: WaterTable,
	project: (point: WallPoint) => THREE.Vector3,
) {
	if (!table.water?.length) return null;
	const positions: number[] = [];
	for (const [left, top, right, bottom] of table.water) {
		const y1 = Math.max(table.top, (top / STUDIO_WATER_SCALE) * table.height);
		const y2 = Math.min(
			table.bottom,
			(bottom / STUDIO_WATER_SCALE) * table.height,
		);
		if (y2 <= y1) continue;
		const a = project({ x: (left / STUDIO_WATER_SCALE) * table.width, y: y1 });
		const b = project({ x: (right / STUDIO_WATER_SCALE) * table.width, y: y2 });
		const y = 0.023;
		positions.push(
			a.x,
			y,
			a.z,
			a.x,
			y,
			b.z,
			b.x,
			y,
			a.z,
			b.x,
			y,
			a.z,
			a.x,
			y,
			b.z,
			b.x,
			y,
			b.z,
		);
	}
	if (!positions.length) return null;
	const geometry = new THREE.BufferGeometry().setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
	const material = waterMaterial(true);
	const water = new THREE.Mesh(geometry, material);
	water.name = "studio-water";
	scene.add(water);
	return {
		get visible() {
			return water.visible;
		},
		tick(seconds: number) {
			material.uniforms.elapsed.value = seconds;
		},
		updateLight(level: LightLevel) {
			water.visible = level !== "dark";
			material.uniforms.strength.value = level === "dim" ? 0.58 : 1;
		},
		dispose() {
			water.removeFromParent();
			geometry.dispose();
			material.dispose();
		},
	};
}
