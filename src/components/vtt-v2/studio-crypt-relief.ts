import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";
import { cryptLancets, cryptRose } from "./studio-crypt-carving";
import type { StudioCryptFloor } from "./studio-crypt-floor-layout";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

type Slot = {
	panel: StudioCutawayWall;
	point: THREE.Vector3;
	angle: number;
	hidden: boolean;
	height: number;
};

export function stoneInterior(
	layout: StudioCryptFloor,
	width: number,
	height: number,
	project: (point: WallPoint) => THREE.Vector3,
) {
	const floors = new Set(
		layout.cells
			.filter((cell) => !cell.wood)
			.map(({ col, row }) => row * layout.columns + col),
	);
	const corner = project({ x: 0, y: 0 });
	const size = project({ x: width, y: height }).sub(corner);
	return (x: number, z: number) => {
		const col = Math.floor(((x - corner.x) / size.x) * layout.columns);
		const row = Math.floor(((z - corner.z) / size.z) * layout.rows);
		return (
			col >= 0 &&
			row >= 0 &&
			col < layout.columns &&
			row < layout.rows &&
			floors.has(row * layout.columns + col)
		);
	};
}

export function cryptPilasterCount(length: number, unit: number) {
	return Math.min(8, Math.floor(length / (unit * 3.4)));
}

// As pilastras ficam no centro das seções. Reserve um vão livre entre elas.
function wallBays(width: number, hasPilasters: boolean) {
	const posts = hasPilasters ? cryptPilasterCount(width, 1) : 0;
	if (!posts) {
		if (width < 2.55) return [];
		const count = Math.min(8, Math.max(1, Math.round(width / 3.25)));
		return Array.from(
			{ length: count },
			(_, i) => width * ((i + 0.5) / count - 0.5),
		);
	}
	const pitch = width / posts;
	const slots: number[] = [];
	for (let i = 0; i <= posts; i++) {
		const edge = i === 0 || i === posts;
		if (edge && pitch * 0.5 < 2.38) continue;
		slots.push((i - posts / 2 + (edge ? (i === 0 ? 0.25 : -0.25) : 0)) * pitch);
	}
	return slots;
}

function blockedBySconce(
	slot: Slot,
	points: readonly THREE.Vector3[],
	unit: number,
) {
	const dx = Math.sin(slot.angle),
		dz = Math.cos(slot.angle);
	return points.some((point) => {
		const x = point.x - slot.point.x,
			z = point.z - slot.point.z;
		const normal = x * dx + z * dz;
		return (
			Math.abs(x * dz - z * dx) < 1.08 * unit &&
			normal >= -0.2 * unit &&
			normal < 0.62 * unit
		);
	});
}

export function mountCryptReliefs(
	root: THREE.Group,
	panels: readonly StudioCutawayWall[],
	unit: number,
	stone: THREE.Texture,
	options: {
		interior: (x: number, z: number) => boolean;
		cell: number;
		fixedSconces?: readonly THREE.Vector3[];
		roseCenter?: THREE.Vector3;
	},
) {
	const slots: Slot[] = [];
	let rose: Slot | undefined;
	const fixed = options.fixedSconces ?? [];
	const crafted = !!options.roseCenter;
	for (const panel of panels) {
		if (panel.kind || slots.length >= 48) continue;
		for (const distance of wallBays(panel.width / unit, !crafted)) {
			for (const side of [1, -1]) {
				if (slots.length >= 48) break;
				const angle = panel.angle + (side < 0 ? Math.PI : 0);
				const dx = Math.sin(angle),
					dz = Math.cos(angle);
				const center = panel.center.clone();
				center.x += distance * unit * Math.cos(panel.angle);
				center.z -= distance * unit * Math.sin(panel.angle);
				// Comprove a existência de piso interno na frente e nas duas pontas do relevo.
				if (
					![-0.72, 0, 0.72].every((t) =>
						options.interior(
							center.x + dx * options.cell * 0.91 + dz * t * unit,
							center.z + dz * options.cell * 0.91 - dx * t * unit,
						),
					)
				)
					continue;
				const medallion = options.roseCenter;
				const isRose =
					!rose &&
					medallion &&
					center.distanceToSquared(medallion) < unit * unit * 0.25;
				if (isRose) center.copy(medallion);
				center.y = 0;
				const depth = (crafted ? 0.182 : 0.145) * unit;
				center.x += dx * depth;
				center.z += dz * depth;
				const slot = { panel, point: center, angle, hidden: false, height: 1 };
				if (blockedBySconce(slot, fixed, unit)) continue;
				if (isRose) rose = slot;
				else slots.push(slot);
			}
		}
	}
	if (!slots.length && !rose) return null;
	const material = new THREE.MeshStandardMaterial({
		map: stone,
		vertexColors: true,
		roughness: 0.83,
	});
	const batch = slots.length
		? new THREE.InstancedMesh(
				cryptLancets(slots.length > 18),
				material,
				slots.length,
			)
		: null;
	const transform = new THREE.Object3D();
	const ornaments = new Map<StudioCutawayWall, number[]>();
	const paint = (slot: Slot, i: number) => {
		if (!batch) return;
		transform.position.copy(slot.point);
		transform.rotation.y = slot.angle;
		// O ornamento recua para dentro da alvenaria quando a câmera corta a parede.
		const reveal = slot.hidden
			? 0
			: THREE.MathUtils.smoothstep(slot.height, 0.86, 1);
		transform.scale.set(unit, unit, Math.max(0.0001, reveal) * unit);
		transform.translateZ((reveal - 1) * 0.095 * unit);
		if (!reveal) {
			transform.position.y = 0.05 * unit;
			transform.scale.setScalar(0.0001 * unit);
		}
		transform.updateMatrix();
		batch.setMatrixAt(i, transform.matrix);
		batch.instanceMatrix.needsUpdate = true;
	};
	if (batch) {
		batch.name = "crypt-lancets";
		batch.receiveShadow = true;
		batch.raycast = () => {};
		batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		const tint = new THREE.Color();
		slots.forEach((slot, i) => {
			const group = ornaments.get(slot.panel) ?? [];
			group.push(i);
			ornaments.set(slot.panel, group);
			batch.setColorAt(
				i,
				tint.setHSL(0.095 + 0.08 * (i % 3), 0.15, 0.8 + 0.07 * (i % 3)),
			);
			paint(slot, i);
		});
		batch.computeBoundingSphere();
		root.add(batch);
	}
	const syncVisibility = () => {
		if (batch)
			batch.visible = slots.some((slot) => !slot.hidden && slot.height > 0.86);
	};
	const oculus = rose ? mountRose(root, rose, unit, material) : null;
	const cutawayWalls = panels.map((panel) => {
		const group = ornaments.get(panel);
		if (!group && rose?.panel !== panel) return panel;
		return {
			...panel,
			depth: Math.max(panel.depth, 0.63 * unit),
			applyHeight(factor: number) {
				panel.applyHeight(factor);
				if (group)
					for (const index of group) {
						slots[index].height = factor;
						paint(slots[index], index);
					}
				if (group) syncVisibility();
				if (rose && panel === rose.panel) {
					rose.height = factor;
					oculus?.update();
				}
			},
		};
	});
	return {
		cutawayWalls,
		updateSconces(points: readonly THREE.Vector3[]) {
			let changed = false;
			slots.forEach((slot, index) => {
				const hidden = blockedBySconce(slot, points, unit);
				if (slot.hidden === hidden) return;
				slot.hidden = hidden;
				paint(slot, index);
				changed = true;
			});
			if (rose) {
				const hidden = blockedBySconce(rose, points, unit);
				if (rose.hidden !== hidden) {
					rose.hidden = hidden;
					oculus?.update();
					changed = true;
				}
			}
			if (changed) syncVisibility();
			return changed;
		},
		dispose() {
			batch?.removeFromParent();
			batch?.geometry.dispose();
			batch?.dispose();
			oculus?.dispose();
			material.dispose();
		},
	};
}

function mountRose(
	root: THREE.Group,
	slot: Slot,
	unit: number,
	material: THREE.MeshStandardMaterial,
) {
	const geometry = cryptRose();
	const frame = new THREE.Mesh(geometry.frame, material);
	const glass = new THREE.Mesh(
		geometry.glass,
		new THREE.MeshBasicMaterial({
			map: material.map,
			color: new THREE.Color().setScalar(1.55),
			vertexColors: true,
			toneMapped: false,
		}),
	);
	frame.name = "crypt-rose";
	frame.position.copy(slot.point).setY(1.035 * unit);
	frame.rotation.y = slot.angle;
	frame.scale.setScalar(unit);
	frame.receiveShadow = true;
	frame.raycast = glass.raycast = () => {};
	const radiance = new THREE.PointLight(
		"hsl(181, 72%, 65%)",
		2.9 * unit * unit,
		3.6 * unit,
		2,
	);
	radiance.position
		.set(0, 0.12 * unit, 0.82 * unit)
		.applyQuaternion(frame.quaternion)
		.add(frame.position);
	frame.add(glass);
	radiance.name = "crypt-rose-light";
	root.add(frame, radiance);
	return {
		update() {
			const reveal = slot.hidden
				? 0
				: THREE.MathUtils.smoothstep(slot.height, 0.88, 1);
			frame.visible = reveal > 0;
			frame.scale.setScalar(unit * reveal);
			radiance.intensity = 2.9 * unit * unit * reveal;
		},
		dispose() {
			frame.removeFromParent();
			geometry.frame.dispose();
			geometry.glass.dispose();
			glass.material.dispose();
			radiance.removeFromParent();
			radiance.dispose();
		},
	};
}
