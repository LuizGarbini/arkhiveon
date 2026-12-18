import * as THREE from "three";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import type { StudioLightMap } from "./studio-light-map";
import {
	clipStudioLightPool,
	createStudioLightPool,
} from "./studio-light-pool";
import type { StudioTableScene } from "./studio-table-model";

type LavaTable = Pick<
	StudioTableScene,
	"width" | "height" | "top" | "bottom" | "cell" | "surfaceEffects"
>;

export function mountStudioLavaGlow(
	scene: THREE.Scene,
	table: LavaTable,
	project: (point: WallPoint) => THREE.Vector3,
	/** Com ele, a lava ilumina também paredes, móveis e miniaturas. */
	lightMap?: StudioLightMap,
) {
	const lakes = (table.surfaceEffects ?? [])
		.flatMap((effect) => {
			if (effect.kind !== "lava" || effect.intensity <= 0) return [];
			const points = effect.points.map(
				({ x, y }) => new THREE.Vector2(x * table.width, y * table.height),
			);
			const triangles = THREE.ShapeUtils.triangulateShape(points, []);
			if (!triangles.length) return [];
			const bounds = new THREE.Box2().setFromPoints(points);
			const size = bounds.getSize(new THREE.Vector2());
			return [
				{
					effect,
					points,
					triangles,
					bounds,
					size,
					area: Math.abs(THREE.ShapeUtils.area(points)),
				},
			];
		})
		.sort((a, b) => b.area - a.area)
		.slice(0, 3);
	if (!lakes.length) return null;

	const cell = project({ x: table.cell, y: 0 }).distanceTo(
		project({ x: 0, y: 0 }),
	);
	const tint = new THREE.Color("hsl(24, 94%, 58%)");
	const emitters = lakes.flatMap(
		({ effect, points, triangles, bounds, size }) => {
			const longest = Math.max(size.x, size.y);
			const radius = Math.min(table.cell * 8, longest * 0.5 + table.cell * 2.4);
			const brightness = (effect.intensity / 100) * 1.25;
			const center = bounds.getCenter(new THREE.Vector2());
			const direction =
				size.x >= size.y ? new THREE.Vector2(1, 0) : new THREE.Vector2(0, 1);
			const offsets = longest > table.cell * 5 ? [-0.25, 0.25] : [0];
			const anchors = triangles.map(([a, b, c]) =>
				points[a].clone().add(points[b]).add(points[c]).divideScalar(3),
			);
			return offsets.map((offset, index) => {
				const ideal = center
					.clone()
					.addScaledVector(direction, longest * offset);
				const { x, y } = anchors.reduce((best, anchor) =>
					anchor.distanceToSquared(ideal) < best.distanceToSquared(ideal)
						? anchor
						: best,
				);
				const source = { x, y, radius };
				const mesh = createStudioLightPool(
					project(source),
					tint,
					(radius / table.cell) * cell,
					brightness,
				);
				mesh.name = `studio-lava-glow-${effect.id}-${index}`;
				mesh.renderOrder = -1;
				scene.add(mesh);
				return {
					mesh,
					source,
					brightness,
					phase: index * 2.3 + x * 0.01,
					speed: effect.speed / 100,
				};
			});
		},
	);
	let view: THREE.Frustum | undefined;
	let active = emitters.filter(({ speed }) => speed > 0);

	function syncView() {
		active = [];
		for (const emitter of emitters) {
			const seen = !view || view.intersectsObject(emitter.mesh);
			emitter.mesh.visible = seen && !lightMap;
			if (seen && emitter.speed > 0) active.push(emitter);
		}
	}

	return {
		updateWalls(walls: readonly VTTWall[]) {
			for (const { mesh, source, brightness } of emitters)
				if (lightMap)
					lightMap.set(mesh, source, walls, "hearth", brightness * 0.72);
				else clipStudioLightPool(mesh, source, walls, table, project, 0.027);
			syncView();
		},
		setView(frustum: THREE.Frustum) {
			view = frustum;
			syncView();
		},
		get animating() {
			return active.length > 0;
		},
		tick(seconds: number) {
			for (const { mesh, phase, speed, brightness } of active) {
				const cycle = seconds * speed;
				mesh.material.uniforms.brightness.value =
					brightness *
					(0.93 +
						0.06 * Math.sin(cycle * 1.7 + phase) +
						0.025 * Math.sin(cycle * 4.1 - phase));
			}
		},
		dispose() {
			for (const { mesh } of emitters) {
				mesh.removeFromParent();
				mesh.geometry.dispose();
				mesh.material.dispose();
			}
		},
	};
}
