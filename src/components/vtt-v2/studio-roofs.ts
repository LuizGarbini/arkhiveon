import * as THREE from "three";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import type { WallPoint } from "@/lib/vtt/walls";
import { masonryTexture } from "./harbor-materials";

export function mountStudioRoofs(
	scene: THREE.Scene,
	placements: readonly StudioFurniture[],
	project: (point: WallPoint) => THREE.Vector3,
	scale: number,
	cell: number,
) {
	const roofs = placements.filter(({ kind }) => kind === "slate-roof");
	if (!roofs.length) return null;
	const root = new THREE.Group();
	root.name = "studio-roofs";
	scene.add(root);
	const ray = new THREE.Ray();
	const localRay = new THREE.Ray();
	const hit = new THREE.Vector3();

	const slate = masonryTexture("roof");
	const stone = masonryTexture("wall");
	const tiles = new THREE.MeshStandardMaterial({
		map: slate,
		roughness: 0.87,
		side: THREE.DoubleSide,
	});
	const mortar = new THREE.MeshStandardMaterial({
		map: stone,
		roughness: 0.98,
	});
	const gableMaterial = new THREE.MeshStandardMaterial({
		color: "hsl(34, 19%, 43%)",
		roughness: 0.93,
		side: THREE.DoubleSide,
	});
	const trim = new THREE.MeshStandardMaterial({
		color: "hsl(27, 24%, 19%)",
		roughness: 0.95,
	});
	const box = new THREE.BoxGeometry();
	const eave = cell * 1.59;

	const entries = roofs.map(({ point, size, angle, aspect }, index) => {
		const width = size * scale;
		const depth = width * (aspect ?? 1);
		const rise = THREE.MathUtils.clamp(
			width * (0.29 + (index % 3) * 0.022),
			cell,
			cell * 2.6,
		);
		const group = new THREE.Group();
		group.position.copy(project(point));
		group.rotation.y = -THREE.MathUtils.degToRad(angle);
		root.add(group);

		const addMesh = (
			geometry: THREE.BufferGeometry,
			material: THREE.Material,
		) => {
			const mesh = new THREE.Mesh(geometry, material);
			mesh.castShadow = true;
			mesh.receiveShadow = true;
			group.add(mesh);
			return mesh;
		};
		const beam = (
			x: number,
			y: number,
			z: number,
			w: number,
			h: number,
			d: number,
			material = trim,
		) => {
			const mesh = addMesh(box, material);
			mesh.position.set(x, y, z);
			mesh.scale.set(w, h, d);
		};

		const pitch = Math.atan2(rise, width / 2);
		const slope = Math.hypot(width / 2, rise);
		const surface = new THREE.PlaneGeometry(slope, depth).rotateX(-Math.PI / 2);
		const uv = surface.getAttribute("uv");
		for (let i = 0; i < uv.count; i++) {
			uv.setXY(
				i,
				(uv.getX(i) * slope) / (3 * cell),
				(uv.getY(i) * depth) / (3 * cell),
			);
		}
		for (const side of [-1, 1]) {
			const panel = addMesh(surface, tiles);
			panel.position.set((side * width) / 4, eave + rise / 2, 0);
			panel.rotation.z = -side * pitch;
			beam(
				(side * width) / 2,
				eave - cell * 0.045,
				0,
				cell * 0.14,
				cell * 0.18,
				depth,
			);
		}
		const gable = new THREE.Shape();
		gable.moveTo(-width / 2, 0);
		gable.lineTo(0, rise);
		gable.lineTo(width / 2, 0);
		gable.closePath();
		const end = new THREE.ShapeGeometry(gable);
		for (const side of [-1, 1]) {
			const face = addMesh(end, gableMaterial);
			face.position.set(
				0,
				eave - cell * 0.05,
				side * (depth / 2 - cell * 0.12),
			);
		}
		beam(0, eave + rise, 0, cell * 0.19, cell * 0.14, depth + cell * 0.13);
		const chimneyZ = depth * (index % 2 ? -0.26 : 0.24);
		beam(
			width * 0.17,
			eave + rise * 0.82,
			chimneyZ,
			cell * 0.48,
			rise * 0.87,
			cell * 0.58,
			mortar,
		);
		beam(
			width * 0.17,
			eave + rise * 1.25,
			chimneyZ,
			cell * 0.64,
			cell * 0.15,
			cell * 0.74,
			mortar,
		);
		group.updateMatrix();
		const inverse = group.matrix.clone().invert();
		const leftFront = new THREE.Vector3(-width / 2, eave, depth / 2);
		const leftBack = leftFront.clone().setZ(-depth / 2);
		const rightFront = leftFront.clone().setX(width / 2);
		const rightBack = rightFront.clone().setZ(-depth / 2);
		const ridgeFront = new THREE.Vector3(0, eave + rise, depth / 2);
		const ridgeBack = ridgeFront.clone().setZ(-depth / 2);
		// Os dois panos e as empenas definem o recorte sem depender das malhas decorativas.
		const bounds = new THREE.Box3(
			leftBack,
			rightFront.clone().setY(eave + rise),
		);
		const faces = [
			[leftFront, leftBack, ridgeBack],
			[leftFront, ridgeBack, ridgeFront],
			[rightFront, rightBack, ridgeBack],
			[rightFront, ridgeBack, ridgeFront],
			[leftFront, rightFront, ridgeFront],
			[leftBack, rightBack, ridgeBack],
		] as const;
		return { group, width, depth, rise, inverse, bounds, faces, surface, end };
	});

	return {
		setVisible(
			show: boolean,
			actors: readonly THREE.Vector3[],
			towardCamera: THREE.Vector3,
		) {
			let changed = false;
			for (const {
				group,
				width,
				depth,
				rise,
				inverse,
				bounds,
				faces,
			} of entries) {
				const visible =
					show &&
					!actors.some((position) => {
						ray.set(position, towardCamera);
						localRay.copy(ray).applyMatrix4(inverse);
						const { x, y, z } = localRay.origin;
						const underRoof =
							Math.abs(x) < width / 2 &&
							Math.abs(z) < depth / 2 &&
							y <= eave + rise * (1 - (2 * Math.abs(x)) / width);
						return (
							underRoof ||
							(localRay.intersectsBox(bounds) &&
								faces.some(
									([a, b, c]) =>
										localRay.intersectTriangle(a, b, c, false, hit) !== null,
								))
						);
					});
				changed ||= group.visible !== visible;
				group.visible = visible;
			}
			return changed;
		},
		dispose() {
			root.removeFromParent();
			for (const { surface, end } of entries) {
				surface.dispose();
				end.dispose();
			}
			for (const resource of [
				box,
				slate,
				stone,
				tiles,
				mortar,
				gableMaterial,
				trim,
			])
				resource.dispose();
		},
	};
}
