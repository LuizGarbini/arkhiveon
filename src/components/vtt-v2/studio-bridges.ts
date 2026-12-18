import * as THREE from "three";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import type { WallPoint } from "@/lib/vtt/walls";
import { masonryTexture } from "./harbor-materials";

type Size = readonly [width: number, height: number, depth: number];

export function mountStudioBridges(
	scene: THREE.Scene,
	placements: readonly StudioFurniture[],
	project: (point: WallPoint) => THREE.Vector3,
	scale: number,
	cell: number,
) {
	const bridges = placements.filter(({ kind }) => kind === "stone-bridge");
	if (!bridges.length) return null;
	const root = new THREE.Group();
	root.name = "studio-bridges";
	scene.add(root);
	const box = new THREE.BoxGeometry();
	const texture = masonryTexture("wall");
	const masonry = new THREE.MeshStandardMaterial({
		map: texture,
		roughness: 0.96,
	});
	const coping = new THREE.MeshStandardMaterial({
		color: "hsl(36, 13%, 51%)",
		roughness: 0.92,
	});
	const stones: THREE.Matrix4[] = [];
	const caps: THREE.Matrix4[] = [];
	const anchor = new THREE.Object3D();
	const shape = new THREE.Object3D();

	for (const { point, size, aspect, angle } of bridges) {
		const length = size * scale;
		const depth = length * (aspect ?? 1);
		const rail = Math.min(cell * 0.22, depth * 0.12);
		const divisions = Math.max(
			1,
			Math.min(32, Math.ceil(length / (cell * 0.75))),
		);
		const segment = length / divisions;
		anchor.position.copy(project(point));
		anchor.rotation.y = -THREE.MathUtils.degToRad(angle);
		anchor.updateMatrix();

		function block(
			batch: THREE.Matrix4[],
			x: number,
			y: number,
			z: number,
			dimensions: Size,
		) {
			shape.position.set(x, y, z);
			shape.scale.set(...dimensions);
			shape.updateMatrix();
			batch.push(
				new THREE.Matrix4().multiplyMatrices(anchor.matrix, shape.matrix),
			);
		}

		for (const side of [-1, 1]) {
			const edge = (side * (depth - rail)) / 2;
			block(stones, 0, cell * 0.075, edge, [length, cell * 0.15, rail * 1.16]);
			for (let index = 0; index < divisions; index++) {
				const x = (index + 0.5) * segment - length / 2;
				block(stones, x, cell * 0.24, edge, [
					segment * 0.98,
					cell * 0.21,
					rail,
				]);
				block(caps, x, cell * 0.39, edge, [
					segment * 0.97,
					cell * 0.12,
					rail * 1.23,
				]);
			}
			const posts = Math.max(
				1,
				Math.min(12, Math.round(length / (cell * 2.3))),
			);
			for (let index = 0; index <= posts; index++) {
				const x = (index / posts - 0.5) * (length - rail * 2);
				block(stones, x, cell * 0.29, edge, [
					cell * 0.43,
					cell * 0.58,
					rail * 1.72,
				]);
				block(caps, x, cell * 0.61, edge, [cell * 0.49, cell * 0.12, rail * 2]);
			}
		}
	}

	function batch(matrix: readonly THREE.Matrix4[], material: THREE.Material) {
		const mesh = new THREE.InstancedMesh(box, material, matrix.length);
		for (const [index, transform] of matrix.entries())
			mesh.setMatrixAt(index, transform);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		root.add(mesh);
		return mesh;
	}
	const stoneMesh = batch(stones, masonry);
	const capMesh = batch(caps, coping);
	const color = new THREE.Color();
	for (let index = 0; index < stoneMesh.count; index++) {
		const shade = 0.76 + (index % 7) * 0.046;
		stoneMesh.setColorAt(index, color.setRGB(shade, shade, shade));
	}

	return {
		dispose() {
			root.removeFromParent();
			stoneMesh.dispose();
			capMesh.dispose();
			for (const resource of [box, texture, masonry, coping])
				resource.dispose();
		},
	};
}
