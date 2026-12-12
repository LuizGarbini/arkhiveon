import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";
import type { StudioCryptFloor } from "./studio-crypt-floor-layout";
import { studioStoneSurface } from "./studio-stone-material";

export function mountStudioCryptFloor(
	scene: THREE.Scene,
	layout: StudioCryptFloor,
	width: number,
	height: number,
	project: (point: WallPoint) => THREE.Vector3,
	onMaterialReady: () => void,
) {
	const cellWidth = width / layout.columns;
	const cellDepth = height / layout.rows;
	const origin = project({ x: 0, y: 0 });
	const corner = project({ x: cellWidth, y: cellDepth });
	const worldWidth = corner.x - origin.x;
	const worldDepth = corner.z - origin.z;
	const stone = studioStoneSurface(onMaterialReady);
	const geometry = new THREE.BoxGeometry();
	const material = new THREE.MeshStandardMaterial({
		map: stone.map,
		roughness: 0.94,
		roughnessMap: stone.roughnessMap,
		bumpScale: 0.028,
	});
	const batch = new THREE.InstancedMesh(
		geometry,
		material,
		layout.cells.length * 3,
	);
	batch.name = "studio-crypt-floor";
	batch.receiveShadow = true;
	batch.raycast = () => {};
	const transform = new THREE.Object3D();
	const tint = new THREE.Color();
	const gap = 0.027;
	let index = 0;
	for (const { col, row, variant, shaded } of layout.cells) {
		const split = 0.31 + variant * 0.38;
		for (const [x, z, length] of [
			[0.5, row % 2 ? 0.25 : 0.75, 1],
			[split / 2, row % 2 ? 0.75 : 0.25, split],
			[(1 + split) / 2, row % 2 ? 0.75 : 0.25, 1 - split],
		]) {
			const slabHeight = Math.min(
				0.032,
				Math.min(worldWidth, worldDepth) * (0.023 + variant * 0.011),
			);
			transform.position.copy(
				project({ x: (col + x) * cellWidth, y: (row + z) * cellDepth }),
			);
			transform.position.y = slabHeight * 0.52;
			transform.scale.set(
				(length - gap) * worldWidth,
				slabHeight,
				(0.5 - gap) * worldDepth,
			);
			transform.updateMatrix();
			batch.setMatrixAt(index, transform.matrix);
			tint.setHSL(
				0.6 + variant * 0.025,
				0.08,
				(shaded ? 0.39 : 0.49) + variant * 0.17,
			);
			batch.setColorAt(index++, tint);
		}
	}
	scene.add(batch);
	return {
		setGraphics(relief: boolean) {
			if (material.bumpMap === (relief ? stone.bumpMap : null)) return;
			material.bumpMap = relief ? stone.bumpMap : null;
			material.needsUpdate = true;
		},
		dispose() {
			batch.removeFromParent();
			batch.dispose();
			material.dispose();
			geometry.dispose();
			stone.dispose();
		},
	};
}
