import * as THREE from "three";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import { mountStudioForgeEmbers } from "./studio-forge-embers";
import { DINING_CANDLES } from "./studio-furniture";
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
		({ kind }) =>
			kind === "hearth" || kind === "blacksmith-forge" || kind === "dining",
	);
	if (!fixtures.length) return null;
	const root = new THREE.Group();
	scene.add(root);
	const warmth = new THREE.Color("hsl(24, 95%, 61%)");
	const entries = fixtures.map(({ kind, point, size, angle }, index) => {
		const forge = kind === "blacksmith-forge";
		const dining = kind === "dining";
		const floorBrightness = dining ? 0.34 : 0.72;
		const direction = THREE.MathUtils.degToRad(-angle);
		const forward = { x: Math.sin(direction), y: Math.cos(direction) };
		const spill = dining ? 0 : size * 0.35;
		const source = {
			x: point.x + forward.x * spill,
			y: point.y + forward.y * spill,
			radius: size * (dining ? 1.35 : forge ? 2.85 : 2.4),
		};
		const mouth = new THREE.Group();
		const mouthOffset = dining ? 0 : size * 0.12;
		const worldSize = size * scale;
		mouth.position
			.copy(
				project({
					x: point.x + forward.x * mouthOffset,
					y: point.y + forward.y * mouthOffset,
				}),
			)
			.setY(dining ? 0 : worldSize * (forge ? 0.29 : 0.185));
		mouth.rotation.y = direction;
		root.add(mouth);
		const wicks = dining
			? DINING_CANDLES.map(({ x, z, base, height }) => ({
					x,
					z,
					y: base + height,
					height: 0.105,
				}))
			: [-0.115, 0.11].map((x, side) => ({
					x,
					z: 0,
					y: 0,
					height: (side === 0 ? 0.68 : 0.55) * (forge ? 0.83 : 1),
				}));
		const tongues = wicks.map(({ x, y, z, height }, side) => {
			const wick = new THREE.Group();
			wick.position.set(x * worldSize, y * worldSize, z * worldSize);
			mouth.add(wick);
			return fire.mount(wick, height * worldSize, index * 19 + side * 11);
		});
		const embers = forge
			? mountStudioForgeEmbers(mouth, worldSize, index + 31)
			: null;
		const floor = createStudioLightPool(
			project(source),
			warmth,
			source.radius * scale,
			floorBrightness,
		);
		floor.name = dining
			? "Luz das velas"
			: forge
				? "Luz da forja"
				: "Luz da lareira";
		root.add(floor);
		const effectBounds = new THREE.Sphere(
			project(source),
			source.radius * scale,
		);
		return { source, floor, floorBrightness, tongues, effectBounds, embers };
	});
	let visible = entries;

	return {
		setView(frustum: THREE.Frustum) {
			visible = entries.filter(({ effectBounds, embers }) => {
				const inView = frustum.intersectsSphere(effectBounds);
				embers?.setVisible(inView);
				return inView;
			});
		},
		get animating() {
			return visible.length > 0;
		},
		updateWalls(walls: readonly VTTWall[]) {
			for (const { source, floor } of entries)
				clipStudioLightPool(floor, source, walls, bounds, project);
		},
		setReducedMotion(reduced: boolean) {
			for (const { embers } of entries) embers?.setReducedMotion(reduced);
		},
		tick(time: number) {
			for (const { floor, floorBrightness, tongues, embers } of visible) {
				const heat =
					tongues.reduce(
						(sum, flame) => sum + (flame?.update(time).heat ?? 0),
						0,
					) / tongues.length;
				floor.material.uniforms.brightness.value =
					floorBrightness * (1 + heat * 0.24);
				embers?.tick(time, heat);
			}
		},
		dispose() {
			for (const { floor, tongues, embers } of entries) {
				embers?.dispose();
				for (const flame of tongues) flame?.dispose();
				floor.geometry.dispose();
				floor.material.dispose();
			}
			root.removeFromParent();
		},
	};
}
