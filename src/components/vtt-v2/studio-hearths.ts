import * as THREE from "three";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import { mountStudioForgeEmbers } from "./studio-forge-embers";
import {
	ALTAR_CANDLES,
	DINING_CANDLES,
	TABLE_CANDLES,
} from "./studio-furniture";
import type { StudioLightMap } from "./studio-light-map";
import {
	clipStudioLightPool,
	createStudioLightPool,
	type StudioLightBounds,
} from "./studio-light-pool";
import type { StudioTorchFire } from "./studio-torch-fire";

function candlesFor(kind: StudioFurniture["kind"]) {
	switch (kind) {
		case "table":
			return TABLE_CANDLES;
		case "dining":
			return DINING_CANDLES;
		case "altar":
			return ALTAR_CANDLES;
	}
}

export function mountStudioHearths(
	scene: THREE.Scene,
	furniture: readonly StudioFurniture[],
	bounds: StudioLightBounds,
	project: (point: WallPoint) => THREE.Vector3,
	scale: number,
	fire: StudioTorchFire,
	lightMap?: StudioLightMap,
) {
	const fixtures = furniture.filter(
		({ kind }) =>
			kind === "hearth" || kind === "blacksmith-forge" || candlesFor(kind),
	);
	if (!fixtures.length) return null;
	const root = new THREE.Group();
	scene.add(root);
	const warmth = new THREE.Color("hsl(24, 95%, 61%)");
	const entries = fixtures.map(({ kind, point, size, angle }, index) => {
		const forge = kind === "blacksmith-forge";
		const candles = candlesFor(kind);
		const single = candles?.length === 1;
		const floorBrightness = single ? 0.26 : candles ? 0.34 : 0.72;
		const direction = THREE.MathUtils.degToRad(-angle);
		const forward = { x: Math.sin(direction), y: Math.cos(direction) };
		// A vela da mesa redonda fica fora do centro, entre as canecas.
		const spill = size * (single ? candles[0].z : candles ? 0 : 0.35);
		const source = {
			x: point.x + forward.x * spill,
			y: point.y + forward.y * spill,
			radius: size * (single ? 1.28 : candles ? 1.35 : forge ? 2.85 : 2.4),
		};
		const mouth = new THREE.Group();
		const mouthOffset = candles ? 0 : size * 0.12;
		const worldSize = size * scale;
		mouth.position
			.copy(
				project({
					x: point.x + forward.x * mouthOffset,
					y: point.y + forward.y * mouthOffset,
				}),
			)
			.setY(candles ? 0 : worldSize * (forge ? 0.29 : 0.185));
		mouth.rotation.y = direction;
		root.add(mouth);
		const wicks = candles
			? candles.map(({ x, z, base, height }) => ({
					x,
					z,
					y: base + height,
					height: kind === "altar" ? 0.14 : 0.105,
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
		const embers = candles
			? null
			: mountStudioForgeEmbers(
					mouth,
					worldSize,
					index + 31,
					forge ? "forge" : "hearth",
				);
		const floor = createStudioLightPool(
			project(source),
			warmth,
			source.radius * scale,
			floorBrightness,
		);
		floor.name = candles
			? "Luz das velas"
			: forge
				? "Luz da forja"
				: "Luz da lareira";
		floor.visible = !lightMap;
		root.add(floor);
		const effectBounds = new THREE.Sphere(
			project(source),
			source.radius * scale,
		);
		// O tampo escuro absorve parte da luz. O mapa ilumina também o móvel.
		const radiance = single
			? 0.74
			: kind === "dining"
				? 0.82
				: floorBrightness * 0.95;
		return {
			source,
			floor,
			floorBrightness,
			radiance,
			tongues,
			effectBounds,
			embers,
		};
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
			for (const { source, floor, radiance } of entries) {
				if (lightMap) lightMap.set(floor, source, walls, "hearth", radiance);
				else clipStudioLightPool(floor, source, walls, bounds, project);
			}
		},
		setReducedMotion(reduced: boolean) {
			for (const { embers } of entries) embers?.setReducedMotion(reduced);
		},
		tick(time: number) {
			let totalHeat = 0;
			for (const { floor, floorBrightness, tongues, embers } of visible) {
				const heat =
					tongues.reduce(
						(sum, flame) => sum + (flame?.update(time).heat ?? 0),
						0,
					) / tongues.length;
				floor.material.uniforms.brightness.value =
					floorBrightness * (1 + heat * 0.24);
				embers?.tick(time, heat);
				totalHeat += heat;
			}
			lightMap?.setHeat("hearth", totalHeat / Math.max(1, visible.length));
		},
		dispose() {
			for (const { floor, tongues, embers } of entries) {
				embers?.dispose();
				for (const flame of tongues) flame?.dispose();
				lightMap?.remove(floor);
				floor.geometry.dispose();
				floor.material.dispose();
			}
			root.removeFromParent();
		},
	};
}
