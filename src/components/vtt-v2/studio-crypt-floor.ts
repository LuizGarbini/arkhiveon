import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import type { StudioCryptFloor } from "./studio-crypt-floor-layout";
import { cutSlate, setSlateInlays } from "./studio-floor-material";
import { applyOakGrain, createOakMaps } from "./studio-oak-material";
import {
	applyStoneWeathering,
	studioStoneSurface,
} from "./studio-stone-material";

type FloorCell = StudioCryptFloor["cells"][number];

function mountStoneSlabs(
	scene: THREE.Scene,
	cells: FloorCell[],
	inlays: StudioCryptFloor["inlays"],
	cellWidth: number,
	cellDepth: number,
	project: (point: WallPoint) => THREE.Vector3,
	onMaterialReady: () => void,
) {
	const origin = project({ x: 0, y: 0 });
	const corner = project({ x: cellWidth, y: cellDepth });
	const worldWidth = corner.x - origin.x;
	const worldDepth = corner.z - origin.z;
	const stone = studioStoneSurface(onMaterialReady);
	const geometry = cutSlate();
	const material = new THREE.MeshStandardMaterial({
		map: stone.map,
		roughness: 0.94,
		roughnessMap: stone.roughnessMap,
		bumpScale: 0.028,
	});
	applyStoneWeathering(material, Math.min(worldWidth, worldDepth), "floor");
	const atlas = setSlateInlays(
		geometry,
		material,
		cells,
		inlays ?? [],
		origin,
		worldWidth,
		worldDepth,
	);
	const batch = new THREE.InstancedMesh(geometry, material, cells.length * 3);
	batch.name = "studio-crypt-floor";
	batch.receiveShadow = true;
	batch.raycast = () => {};
	const transform = new THREE.Object3D();
	const tint = new THREE.Color();
	const gap = 0.013;
	// Uma laje gasta afunda e inclina. As do mosaico ficam niveladas.
	const carved = (col: number, row: number) =>
		(inlays ?? []).some(
			(inlay) =>
				Math.hypot(inlay.col - col, inlay.row - row) < inlay.radius + 0.75,
		);
	const wear = harborRandom(cells.length * 977 + 41);
	let index = 0;
	for (const { col, row, variant, shaded } of cells) {
		const split = 0.31 + variant * 0.38;
		const level = carved(col, row);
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
			const age = wear();
			const sunk = !level && age > 0.8;
			const rust = wear();
			transform.position.y = slabHeight * (sunk ? 0.22 : 0.52);
			transform.rotation.set(
				sunk ? (rust - 0.5) * 0.05 : 0,
				0,
				sunk ? (age - 0.9) * 0.28 : 0,
			);
			transform.scale.set(
				(length - gap) * worldWidth,
				slabHeight,
				(0.5 - gap) * worldDepth,
			);
			transform.updateMatrix();
			batch.setMatrixAt(index, transform.matrix);
			tint.setHSL(
				rust > 0.66 ? 0.085 + variant * 0.03 : 0.585 + variant * 0.04,
				rust > 0.66 ? 0.13 : 0.075,
				(shaded ? 0.24 : 0.335) +
					variant * 0.13 +
					(age - 0.5) * 0.07 -
					(sunk ? 0.07 : 0),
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
			atlas?.dispose();
			stone.dispose();
		},
	};
}

function mountTimberFloor(
	scene: THREE.Scene,
	cells: readonly FloorCell[],
	cellWidth: number,
	cellDepth: number,
	project: (point: WallPoint) => THREE.Vector3,
) {
	const occupied = new Set(cells.map(({ col, row }) => `${col},${row}`));
	const boards = cells.flatMap(({ col, row, variant, shaded }) =>
		[0, 1, 2].flatMap((strip) => {
			// Keep the grain along the board and stagger end joints across the strips.
			const offset = col + strip;
			if (occupied.has(`${col},${row - 1}`) && (row + offset) % 3 !== 0)
				return [];
			let end = row + 1;
			while ((end + offset) % 3 !== 0 && occupied.has(`${col},${end}`)) end++;
			return [{ col, row, end, strip, variant, shaded }];
		}),
	);
	const origin = project({ x: 0, y: 0 });
	const size = project({ x: cellWidth, y: cellDepth }).sub(origin);
	const grain = createOakMaps();
	const material = new THREE.MeshStandardMaterial({
		map: grain.map,
		roughness: 0.84,
		bumpScale: 0.018,
	});
	applyOakGrain(material, "z");
	const geometry = new THREE.BoxGeometry();
	const batch = new THREE.InstancedMesh(geometry, material, boards.length);
	batch.name = "studio-timber-floor";
	batch.receiveShadow = true;
	batch.raycast = () => {};
	const transform = new THREE.Object3D();
	const tint = new THREE.Color();
	const plankHeight = Math.min(0.02, Math.min(size.x, size.z) * 0.018);
	const seam = 0.011;
	for (const [index, board] of boards.entries()) {
		const { col, row, end, strip, variant, shaded } = board;
		transform.position.copy(
			project({
				x: (col + (strip + 0.5) / 3) * cellWidth,
				y: ((row + end) / 2) * cellDepth,
			}),
		);
		transform.position.y = plankHeight * 0.52;
		transform.scale.set(
			size.x * (1 / 3 - seam),
			plankHeight,
			size.z * (end - row - seam),
		);
		transform.updateMatrix();
		batch.setMatrixAt(index, transform.matrix);
		const tone = (variant + strip * 0.31) % 1;
		tint.setHSL(
			0.073 + tone * 0.018,
			0.21,
			(shaded ? 0.18 : 0.235) + tone * 0.115,
		);
		batch.setColorAt(index, tint);
	}
	scene.add(batch);
	return {
		setGraphics(relief: boolean) {
			const bump = relief ? grain.bumpMap : null;
			if (material.bumpMap === bump) return;
			material.bumpMap = bump;
			material.needsUpdate = true;
		},
		dispose() {
			batch.removeFromParent();
			batch.dispose();
			material.dispose();
			geometry.dispose();
			grain.dispose();
		},
	};
}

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
	const stone = layout.cells.filter(({ wood }) => !wood);
	const timber = layout.cells.filter(({ wood }) => wood);
	const slabs = stone.length
		? mountStoneSlabs(
				scene,
				stone,
				layout.inlays,
				cellWidth,
				cellDepth,
				project,
				onMaterialReady,
			)
		: undefined;
	const planks = timber.length
		? mountTimberFloor(scene, timber, cellWidth, cellDepth, project)
		: undefined;
	return {
		setGraphics(relief: boolean) {
			slabs?.setGraphics(relief);
			planks?.setGraphics(relief);
		},
		dispose() {
			slabs?.dispose();
			planks?.dispose();
		},
	};
}
