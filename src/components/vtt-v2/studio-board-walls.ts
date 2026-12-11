import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import {
	studioContactShadow,
	studioInteriorGrain,
} from "./studio-interior-textures";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

const courses = 4;
const maxStonesPerCourse = 36;

type WallSegment = {
	start: THREE.Vector3;
	axis: THREE.Vector3;
	center: THREE.Vector3;
	angle: number;
	length: number;
};

function segmentsOf(
	walls: readonly VTTWall[],
	project: (point: WallPoint) => THREE.Vector3,
) {
	return walls.flatMap((wall) => {
		const start = project({ x: wall.x1, y: wall.y1 });
		const end = project({ x: wall.x2, y: wall.y2 });
		const axis = end.clone().sub(start);
		const length = axis.length();
		if (!Number.isFinite(length) || length < 0.001) return [];
		const angle = -Math.atan2(axis.z, axis.x);
		const center = start.clone().lerp(end, 0.5);
		return [{ wall, start, axis: axis.normalize(), center, angle, length }];
	});
}

export function mountStudioBoardWalls(
	scene: THREE.Scene,
	walls: readonly VTTWall[],
	project: (point: WallPoint) => THREE.Vector3,
	cellSize: number,
) {
	const root = new THREE.Group();
	scene.add(root);
	const box = new THREE.BoxGeometry();
	const stoneGrain = studioInteriorGrain("stone");
	const woodGrain = studioInteriorGrain("wood");
	const mortar = new THREE.MeshStandardMaterial({
		color: "hsl(225, 10%, 23%)",
		roughness: 1,
	});
	const stone = new THREE.MeshStandardMaterial({
		map: stoneGrain,
		bumpMap: stoneGrain,
		bumpScale: 0.032,
		roughness: 0.94,
	});
	const oak = new THREE.MeshStandardMaterial({
		color: "hsl(28, 39%, 43%)",
		map: woodGrain,
		bumpMap: woodGrain,
		bumpScale: 0.023,
		roughness: 0.87,
	});
	const frame = new THREE.MeshStandardMaterial({
		color: "hsl(28, 27%, 27%)",
		map: woodGrain,
		roughness: 0.91,
	});
	const iron = new THREE.MeshStandardMaterial({
		color: "hsl(37, 32%, 34%)",
		metalness: 0.6,
		roughness: 0.46,
	});
	const unit = THREE.MathUtils.clamp(cellSize || 1, 0.35, 1.55);
	const wallHeight = unit * 1.52;
	const wallDepth = unit * 0.25;
	const cutawayWalls: StudioCutawayWall[] = [];
	const doors = new Map<string, THREE.Group>();
	const stones: Array<{
		point: THREE.Vector3;
		length: number;
		bottom: number;
		top: number;
		cap: boolean;
		course: number;
	}> = [];
	const foundations: WallSegment[] = [];
	const transform = new THREE.Object3D();
	const scratch = new THREE.Color();
	let masonry: THREE.InstancedMesh | undefined;
	let bevel: RoundedBoxGeometry | undefined;
	let foundation:
		| THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
		| undefined;

	function installPanel(wall: WallSegment) {
		const backing = new THREE.Mesh(box, mortar);
		backing.castShadow = backing.receiveShadow = true;
		backing.position.copy(wall.center).setY(wallHeight / 2);
		backing.rotation.y = wall.angle;
		backing.scale.set(wall.length + unit * 0.015, wallHeight, wallDepth * 0.83);
		root.add(backing);
		foundations.push(wall);

		const first = stones.length;
		const count = THREE.MathUtils.clamp(
			Math.ceil(wall.length / (unit * 0.75)),
			1,
			maxStonesPerCourse,
		);
		const stoneWidth = wall.length / count;
		const rowHeight = wallHeight / courses;
		const gap = Math.min(unit * 0.023, stoneWidth * 0.12);
		for (let row = 0; row < courses; row++) {
			const shift = row % 2 === 0 ? 0 : stoneWidth / 2;
			for (let col = -1; col < count; col++) {
				const left = Math.max(0, col * stoneWidth + shift);
				const right = Math.min(wall.length, (col + 1) * stoneWidth + shift);
				if (right - left <= gap) continue;
				stones.push({
					point: wall.start
						.clone()
						.addScaledVector(wall.axis, (left + right) / 2),
					length: right - left - gap,
					bottom: row * rowHeight + gap / 2,
					top: (row + 1) * rowHeight - gap / 2,
					cap: false,
					course: row,
				});
			}
		}
		for (let index = 0; index < count; index++)
			stones.push({
				point: wall.start
					.clone()
					.addScaledVector(wall.axis, (index + 0.5) * stoneWidth),
				length: stoneWidth - gap * 0.38,
				bottom: wallHeight,
				top: wallHeight + unit * 0.11,
				cap: true,
				course: courses,
			});
		const end = stones.length;
		cutawayWalls.push({
			center: wall.center,
			angle: wall.angle,
			width: wall.length,
			height: wallHeight + unit * 0.11,
			depth: wallDepth * 1.2,
			applyHeight(factor) {
				const cut = wallHeight * factor;
				backing.scale.y = cut;
				backing.position.y = cut / 2;
				if (!masonry) return;
				transform.rotation.y = wall.angle;
				for (let i = first; i < end; i++) {
					const { point, length, bottom, top, cap } = stones[i];
					const y = cap ? cut : Math.min(cut, bottom);
					const height = cap
						? top - bottom
						: Math.max(0, Math.min(top, cut) - y);
					transform.position
						.copy(point)
						.setY(height > 0 ? y + height / 2 : -unit);
					transform.scale.set(
						length,
						Math.max(0.0001, height),
						wallDepth * (cap ? 1.2 : 1),
					);
					transform.updateMatrix();
					masonry.setMatrixAt(i, transform.matrix);
				}
				masonry.instanceMatrix.needsUpdate = true;
			},
		});
	}

	function installDoor(wall: WallSegment, id: string) {
		const entrance = new THREE.Group();
		entrance.position.copy(wall.center);
		entrance.rotation.y = wall.angle;
		root.add(entrance);
		const width = wall.length;
		const height = wallHeight;
		const jamb = Math.min(width * 0.12, unit * 0.18);
		function piece(
			parent: THREE.Group,
			material: THREE.Material,
			x: number,
			y: number,
			z: number,
			sx: number,
			sy: number,
			sz: number,
		) {
			const mesh = new THREE.Mesh(box, material);
			mesh.scale.set(sx, sy, sz);
			mesh.position.set(x, y, z);
			mesh.castShadow = mesh.receiveShadow = true;
			parent.add(mesh);
		}
		const inset = width - 2 * jamb;
		const leafHeight = height - jamb * 1.2;
		const gate = new THREE.Group();
		gate.position.x = -inset / 2;
		entrance.add(gate);
		doors.set(id, gate);
		for (const side of [-1, 1]) {
			piece(
				entrance,
				frame,
				(side * (width - jamb)) / 2,
				height / 2,
				0,
				jamb,
				height,
				wallDepth,
			);
		}
		piece(entrance, frame, 0, height - jamb / 2, 0, width, jamb, wallDepth);
		piece(
			gate,
			oak,
			inset / 2,
			leafHeight / 2,
			0,
			inset,
			leafHeight,
			wallDepth * 0.48,
		);
		for (const row of [0.24, 0.76]) {
			piece(
				gate,
				iron,
				inset / 2,
				leafHeight * row,
				0,
				inset * 0.96,
				unit * 0.055,
				wallDepth * 0.56,
			);
		}
		piece(
			gate,
			iron,
			inset * 0.83,
			leafHeight * 0.52,
			wallDepth * 0.16,
			unit * 0.08,
			unit * 0.085,
			wallDepth * 0.52,
		);
		cutawayWalls.push({
			center: wall.center,
			angle: wall.angle,
			width,
			height,
			depth: wallDepth,
			kind: "door",
			applyHeight: (factor) => {
				entrance.scale.y = factor;
			},
		});
	}

	for (const segment of segmentsOf(walls, project)) {
		if (segment.wall.kind === "door") {
			installDoor(segment, segment.wall.id);
		} else {
			installPanel(segment);
		}
	}
	if (stones.length) {
		// High-detail edges on modest scenes. Large maps retain the same material on boxes.
		if (stones.length <= 1_600)
			bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.09);
		masonry = new THREE.InstancedMesh(bevel ?? box, stone, stones.length);
		masonry.name = "studio-masonry";
		masonry.castShadow = masonry.receiveShadow = true;
		masonry.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		// The full-height masonry bounds also contain the cutaway poses.
		const weathering = harborRandom(67143);
		stones.forEach(({ cap, course }, i) => {
			const lightness =
				(cap ? 0.54 : 0.41 + course * 0.014) + weathering() * 0.115;
			const cool = weathering() > 0.5;
			masonry?.setColorAt(
				i,
				scratch.setHSL(
					cool ? 0.59 : 0.095,
					course === 0 ? 0.095 : 0.074,
					lightness,
					THREE.SRGBColorSpace,
				),
			);
		});
		root.add(masonry);
	}
	if (foundations.length) {
		foundation = new THREE.InstancedMesh(
			new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
			new THREE.MeshBasicMaterial({
				color: "hsl(224, 18%, 8%)",
				map: studioContactShadow("wall"),
				transparent: true,
				opacity: 0.53,
				depthWrite: false,
				toneMapped: false,
			}),
			foundations.length,
		);
		foundation.name = "studio-wall-contact";
		foundations.forEach(({ center, angle, length }, index) => {
			transform.position.copy(center).setY(0.012);
			transform.rotation.y = angle;
			transform.scale.set(length + unit * 0.14, 1, wallDepth * 3.9);
			transform.updateMatrix();
			foundation?.setMatrixAt(index, transform.matrix);
		});
		root.add(foundation);
	}
	for (const panel of cutawayWalls) panel.applyHeight(1);
	masonry?.computeBoundingSphere();
	if (masonry?.boundingSphere) masonry.boundingSphere.radius += unit;
	return {
		cutawayWalls,
		doors,
		dispose() {
			root.removeFromParent();
			masonry?.dispose();
			box.dispose();
			bevel?.dispose();
			stoneGrain.dispose();
			woodGrain.dispose();
			if (foundation) {
				foundation.geometry.dispose();
				foundation.material.map?.dispose();
				foundation.material.dispose();
				foundation.dispose();
			}
			for (const material of [mortar, stone, oak, frame, iron])
				material.dispose();
		},
	};
}
