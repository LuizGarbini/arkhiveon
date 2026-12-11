import * as THREE from "three";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import {
	clipStudioLightPool,
	createStudioLightPool,
	type StudioLightBounds,
} from "./studio-light-pool";
import type { StudioTorchFire } from "./studio-torch-fire";

export function mountStudioHearths(
	scene: THREE.Scene,
	furniture: readonly StudioFurniture[],
	bounds: StudioLightBounds,
	project: (point: WallPoint) => THREE.Vector3,
	scale: number,
	fire: StudioTorchFire,
) {
	const fixtures = furniture.filter(
		({ kind }) => kind === "hearth" || kind === "blacksmith-forge",
	);
	if (!fixtures.length) return null;
	const root = new THREE.Group();
	scene.add(root);
	const warmth = new THREE.Color("hsl(24, 95%, 61%)");
	const entries = fixtures.map(({ kind, point, size, angle }, index) => {
		const forge = kind === "blacksmith-forge";
		const direction = THREE.MathUtils.degToRad(-angle);
		const forward = { x: Math.sin(direction), y: Math.cos(direction) };
		const source = {
			x: point.x + forward.x * size * 0.35,
			y: point.y + forward.y * size * 0.35,
			radius: size * (forge ? 2.85 : 2.4),
		};
		const mouth = new THREE.Group();
		mouth.position
			.copy(
				project({
					x: point.x + forward.x * size * 0.12,
					y: point.y + forward.y * size * 0.12,
				}),
			)
			.setY(size * scale * (forge ? 0.29 : 0.185));
		mouth.rotation.y = direction;
		root.add(mouth);
		const tongues = [-0.115, 0.11].map((offset, side) => {
			const wick = new THREE.Group();
			wick.position.x = offset * size * scale;
			mouth.add(wick);
			return fire.mount(
				wick,
				(side === 0 ? 0.68 : 0.55) * size * scale * (forge ? 0.83 : 1),
				index * 19 + side * 11,
			);
		});
		const floor = createStudioLightPool(
			project(source),
			warmth,
			source.radius * scale,
			0.72,
		);
		floor.name = forge ? "Luz da forja" : "Luz da lareira";
		root.add(floor);
		const effectBounds = new THREE.Sphere(
			project(source),
			source.radius * scale,
		);
		return { source, floor, tongues, effectBounds };
	});
	let visible = entries;

	return {
		setView(frustum: THREE.Frustum) {
			visible = entries.filter(({ effectBounds }) =>
				frustum.intersectsSphere(effectBounds),
			);
		},
		get animating() {
			return visible.length > 0;
		},
		updateWalls(walls: readonly VTTWall[]) {
			for (const { source, floor } of entries)
				clipStudioLightPool(floor, source, walls, bounds, project);
		},
		tick(time: number) {
			for (const { floor, tongues } of visible) {
				const heat =
					tongues.reduce(
						(sum, flame) => sum + (flame?.update(time).heat ?? 0),
						0,
					) / tongues.length;
				floor.material.uniforms.brightness.value = 0.72 + heat * 0.17;
			}
		},
		dispose() {
			for (const { floor, tongues } of entries) {
				for (const flame of tongues) flame?.dispose();
				floor.geometry.dispose();
				floor.material.dispose();
			}
			root.removeFromParent();
		},
	};
}
