import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hitTestWall, type VTTWall, type WallPoint } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import { glowTexture } from "./harbor-materials";
import { CRYPT_SLAB_BEVEL, createCryptAshlar } from "./studio-crypt-ashlar";
import { batchCryptFixtures } from "./studio-crypt-batch";
import { mountStudioCryptBell } from "./studio-crypt-bell";
import { cryptInlay } from "./studio-crypt-inlay";
import { mountCryptReliefs } from "./studio-crypt-relief";
import { STUDIO_DISCOVERIES } from "./studio-discovery";
import {
	studioContactShadow,
	studioInteriorGrain,
} from "./studio-interior-textures";
import {
	clipStudioLightPool,
	createStudioLightPool,
} from "./studio-light-pool";
import {
	applyStoneWeathering,
	studioStoneSurface,
} from "./studio-stone-material";
import type { StudioTableScene } from "./studio-table-model";
import type { StudioTorchFire } from "./studio-torch-fire";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

export function mountCryptEnvironment(
	scene: THREE.Scene,
	table: StudioTableScene,
	project: (point: WallPoint) => THREE.Vector3,
	fire: StudioTorchFire,
	onMaterialReady?: () => void,
) {
	const environment = new THREE.Group();
	environment.name = "Cripta de Salmoura";
	scene.add(environment);

	const random = harborRandom(41406);
	const cellSize =
		project({ x: table.cell, y: 0 }).x - project({ x: 0, y: 0 }).x;
	const slate = studioStoneSurface(onMaterialReady);
	const oakGrain = studioInteriorGrain("wood");
	const halo = glowTexture();
	const resources: { dispose(): void }[] = [slate, oakGrain, halo];
	const stone = new THREE.MeshStandardMaterial({
		map: slate.map,
		bumpMap: slate.bumpMap,
		roughnessMap: slate.roughnessMap,
		bumpScale: 0.061,
		roughness: 0.93,
	});
	const floorStone = stone.clone();
	floorStone.name = "crypt-floor-slate";
	floorStone.bumpScale = 0.1;
	applyStoneWeathering(stone, cellSize, "wall");
	applyStoneWeathering(floorStone, cellSize, "floor");
	resources.push(floorStone);
	const carvedStone = new THREE.MeshStandardMaterial({
		color: "hsl(35, 10%, 49%)",
		map: slate.map,
		bumpMap: slate.bumpMap,
		roughnessMap: slate.roughnessMap,
		bumpScale: 0.04,
		roughness: 0.95,
	});
	const darkStone = new THREE.MeshStandardMaterial({
		color: "hsl(215, 6%, 30%)",
		map: slate.map,
		roughnessMap: slate.roughnessMap,
		roughness: 0.88,
	});
	const iron = new THREE.MeshStandardMaterial({
		color: "hsl(221, 12%, 25%)",
		metalness: 0.76,
		roughness: 0.55,
	});
	const brass = new THREE.MeshStandardMaterial({
		color: "hsl(33, 46%, 42%)",
		metalness: 0.71,
		roughness: 0.47,
	});
	const oak = new THREE.MeshStandardMaterial({
		color: "hsl(23, 37%, 25%)",
		map: oakGrain,
		roughness: 0.95,
	});
	const wax = new THREE.MeshStandardMaterial({
		color: "hsl(43, 48%, 75%)",
		roughness: 0.86,
	});
	const ritual = new THREE.MeshStandardMaterial({
		color: "hsl(178, 35%, 40%)",
		emissive: "hsl(176, 70%, 34%)",
		emissiveIntensity: 1.15,
		metalness: 0.57,
		roughness: 0.45,
	});
	const sockets = new THREE.MeshStandardMaterial({
		color: "hsl(223, 18%, 7%)",
		roughness: 0.9,
	});
	resources.push(
		stone,
		carvedStone,
		darkStone,
		iron,
		brass,
		oak,
		wax,
		ritual,
		sockets,
	);
	const cube = new THREE.BoxGeometry();
	const bevel = new RoundedBoxGeometry(1, 1, 1, 2, 0.085);
	const slabGeometry = createCryptAshlar(CRYPT_SLAB_BEVEL);
	const round = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
	const tapered = new THREE.CylinderGeometry(0.48, 0.29, 1, 10);
	const coal = new THREE.IcosahedronGeometry(0.55, 0);
	resources.push(cube, bevel, slabGeometry, round, tapered, coal);

	const fixedRoots = new Set<THREE.Group>();
	const fixtures: THREE.Mesh[] = [];
	function mesh(
		parent: THREE.Group,
		geometry: THREE.BufferGeometry,
		material: THREE.Material,
		x: number,
		y: number,
		z: number,
		width: number,
		height: number,
		depth: number,
		castShadow = true,
	) {
		const item = new THREE.Mesh(geometry, material);
		item.position.set(x, y, z);
		item.scale.set(width, height, depth);
		item.castShadow = castShadow;
		item.receiveShadow = castShadow;
		parent.add(item);
		if (fixedRoots.has(parent)) fixtures.push(item);
		return item;
	}

	function feature(column: number, row: number, angle = 0, fixed = true) {
		const item = new THREE.Group();
		item.position.copy(
			project({ x: column * table.cell, y: row * table.cell }),
		);
		item.rotation.y = angle;
		environment.add(item);
		if (fixed) fixedRoots.add(item);
		return item;
	}

	type Slab = {
		point: THREE.Vector3;
		size: THREE.Vector3;
		angle: number;
		color: THREE.Color;
		tilt?: number;
	};

	const wallBlocks: Slab[] = [];
	const cutawayWalls: StudioCutawayWall[] = [];
	const wallLights = new Map<string, THREE.Group[]>();
	let wallBatch: THREE.InstancedMesh | undefined;
	const wallTransform = new THREE.Object3D();
	const floorSlabs: Slab[] = [];

	function addSlab(
		target: Slab[],
		point: THREE.Vector3,
		width: number,
		height: number,
		depth: number,
		angle: number,
		hue: number,
		saturation: number,
		lightness: number,
	) {
		target.push({
			point,
			size: new THREE.Vector3(width, height, depth),
			angle,
			color: new THREE.Color(
				`hsl(${Math.round(hue)}, ${Math.round(saturation)}%, ${Math.round(lightness)}%)`,
			),
		});
	}

	function laySlabs(slabs: Slab[], castShadow: boolean) {
		if (!slabs.length) return;
		const batch = new THREE.InstancedMesh(
			slabGeometry,
			castShadow ? stone : floorStone,
			slabs.length,
		);
		const transform = new THREE.Object3D();
		slabs.forEach(({ point, size, angle, color, tilt }, index) => {
			transform.position.copy(point);
			transform.rotation.set(tilt ?? 0, angle, (tilt ?? 0) * -0.7);
			transform.scale.copy(size);
			transform.updateMatrix();
			batch.setMatrixAt(index, transform.matrix);
			batch.setColorAt(index, color);
		});
		batch.name = castShadow ? "crypt-walls" : "crypt-floor";
		batch.castShadow = castShadow;
		batch.receiveShadow = true;
		environment.add(batch);
		resources.push(batch);
		return batch;
	}

	const rooms = [
		{ left: 2, top: 5, right: 8, bottom: 11, hue: 35, warmth: 13 },
		{ left: 8, top: 7, right: 12, bottom: 9, hue: 38, warmth: 12 },
		{ left: 12, top: 3, right: 22, bottom: 13, hue: 205, warmth: 6 },
	];
	const mosaic = project({ x: 17 * table.cell, y: 8 * table.cell });
	for (const room of rooms) {
		const pitch = 0.53;
		const rows = Math.ceil((room.bottom - room.top) / pitch);
		const columns = Math.ceil((room.right - room.left) / 0.82);
		const course = ((room.bottom - room.top) * cellSize) / rows;
		const slabWidth = ((room.right - room.left) * cellSize) / columns;
		const start = project({
			x: room.left * table.cell,
			y: room.top * table.cell,
		});
		for (let row = 0; row < rows; row++) {
			const offset = row % 2 ? slabWidth * 0.44 : 0;
			for (let column = -1; column < columns; column++) {
				const left = Math.max(0, column * slabWidth + offset);
				const right = Math.min(
					columns * slabWidth,
					(column + 1) * slabWidth + offset,
				);
				if (right - left < 0.075) continue;
				// Algumas lajes cederam. Elas afundam e tombam um pouco nas juntas.
				// As do mosaico ficam firmes para sustentar as pastilhas.
				const z = start.z + (row + 0.5) * course;
				const level =
					room.right === 22 && Math.abs(z - mosaic.z) < 2.3 * cellSize;
				const sunken = !level && random() < 0.11;
				addSlab(
					floorSlabs,
					new THREE.Vector3(
						start.x + (left + right) / 2,
						sunken ? 0.002 : 0.014 + random() * 0.016,
						z,
					),
					right - left - 0.026,
					0.065,
					course - 0.028,
					0,
					room.hue + (random() - 0.5) * 19,
					room.warmth,
					(sunken ? 37 : 44) + random() * 17,
				);
				if (!level)
					floorSlabs[floorSlabs.length - 1].tilt =
						(random() - 0.5) * (sunken ? 0.05 : 0.014);
			}
		}
	}
	laySlabs(floorSlabs, false);
	const inlay = new THREE.Mesh(
		cryptInlay(floorSlabs, mosaic, cellSize),
		new THREE.MeshStandardMaterial({
			map: slate.map,
			vertexColors: true,
			roughness: 0.71,
			polygonOffset: true,
			polygonOffsetFactor: -1,
			polygonOffsetUnits: -1,
		}),
	);
	inlay.name = "crypt-inlay";
	inlay.receiveShadow = true;
	inlay.raycast = () => {};
	environment.add(inlay);
	resources.push(inlay.geometry, inlay.material);

	const doors = new Map<string, THREE.Group>();

	// Uma arcada tem quinze pedras e a folha do portão, mais de vinte peças.
	// Cada conjunto se move inteiro, então basta um desenho por material.
	function fuse(group: THREE.Group) {
		const sets = new Map<THREE.Material, THREE.BufferGeometry[]>();
		for (const item of [...group.children]) {
			if (
				!(item instanceof THREE.Mesh) ||
				!item.castShadow ||
				Array.isArray(item.material)
			)
				continue;
			item.updateMatrix();
			const part = item.geometry.index
				? item.geometry.toNonIndexed()
				: item.geometry.clone();
			part.applyMatrix4(item.matrix);
			const parts = sets.get(item.material) ?? [];
			parts.push(part);
			sets.set(item.material, parts);
			item.removeFromParent();
		}
		for (const [material, parts] of sets) {
			const merged = mergeGeometries(parts);
			for (const part of parts) part.dispose();
			resources.push(merged);
			mesh(group, merged, material, 0, 0, 0, 1, 1, 1);
		}
	}

	function archway(arch: THREE.Group, length: number) {
		const jamb = Math.min(0.24 * cellSize, length * 0.2);
		const height = 1.48 * cellSize;
		const opening = length - jamb * 2;
		for (const side of [-1, 1]) {
			const x = side * (length / 2 - jamb / 2);
			mesh(
				arch,
				bevel,
				carvedStone,
				x,
				height / 2,
				0,
				jamb,
				height,
				0.49 * cellSize,
			);
			mesh(
				arch,
				bevel,
				darkStone,
				x,
				0.12 * cellSize,
				0,
				jamb * 1.3,
				0.23 * cellSize,
				0.58 * cellSize,
			);
			mesh(
				arch,
				bevel,
				darkStone,
				x,
				height,
				0,
				jamb * 1.32,
				0.17 * cellSize,
				0.57 * cellSize,
			);
		}
		const radiusX = opening / 2 + jamb * 0.28;
		const radiusY = 0.63 * cellSize;
		const arcSegments = 9;
		for (let piece = 0; piece < arcSegments; piece++) {
			const step = Math.PI / arcSegments;
			const start = piece * step + 0.018;
			const end = (piece + 1) * step - 0.018;
			const thickness = piece === 4 ? jamb * 0.97 : jamb * 0.79;
			const profile = new THREE.Shape();
			profile.moveTo(
				Math.cos(start) * radiusX,
				height + Math.sin(start) * radiusY,
			);
			profile.lineTo(
				Math.cos(start) * (radiusX + thickness),
				height + Math.sin(start) * (radiusY + thickness),
			);
			profile.lineTo(
				Math.cos(end) * (radiusX + thickness),
				height + Math.sin(end) * (radiusY + thickness),
			);
			profile.lineTo(Math.cos(end) * radiusX, height + Math.sin(end) * radiusY);
			profile.closePath();
			const depth = 0.44 * cellSize;
			const stonework = new THREE.ExtrudeGeometry(profile, {
				depth,
				bevelThickness: 0.026 * cellSize,
				bevelSize: 0.017 * cellSize,
				bevelSegments: 1,
				steps: 1,
			});
			resources.push(stonework);
			mesh(
				arch,
				stonework,
				piece === 4 ? darkStone : carvedStone,
				0,
				0,
				-depth / 2,
				1,
				1,
				1,
			);
		}
		fuse(arch);
		return { opening, height, radiusX, radiusY };
	}

	function gate(arch: THREE.Group, length: number) {
		const { opening, height } = archway(arch, length);
		const door = new THREE.Group();
		door.position.x = -opening / 2;
		arch.add(door);
		mesh(
			door,
			bevel,
			oak,
			opening / 2,
			0.09 * cellSize,
			0,
			opening,
			0.13 * cellSize,
			0.11 * cellSize,
		);
		mesh(
			door,
			bevel,
			oak,
			opening / 2,
			height * 0.56,
			0,
			opening,
			0.11 * cellSize,
			0.095 * cellSize,
		);
		mesh(
			door,
			bevel,
			oak,
			opening / 2,
			height * 0.96,
			0,
			opening,
			0.11 * cellSize,
			0.095 * cellSize,
		);
		const bars = Math.max(4, Math.floor((opening / cellSize) * 5));
		for (let i = 0; i < bars; i++) {
			const x = opening * (0.045 + (i / (bars - 1)) * 0.91);
			mesh(
				door,
				round,
				iron,
				x,
				height * 0.52,
				0,
				0.062 * cellSize,
				height * 1.02,
				0.062 * cellSize,
			);
			mesh(
				door,
				coal,
				brass,
				x,
				height * 0.55,
				0.063 * cellSize,
				0.079 * cellSize,
				0.079 * cellSize,
				0.057 * cellSize,
			);
		}
		mesh(
			door,
			bevel,
			brass,
			opening * 0.83,
			height * 0.53,
			0.061 * cellSize,
			0.18 * cellSize,
			0.22 * cellSize,
			0.044 * cellSize,
		);
		fuse(door);
		return door;
	}

	for (const wall of table.walls) {
		if (wall.kind === "window") continue;
		const start = project({ x: wall.x1, y: wall.y1 });
		const end = project({ x: wall.x2, y: wall.y2 });
		if (
			wall.kind !== "door" &&
			Math.abs(end.x - start.x) > Math.abs(end.z - start.z)
		) {
			// Uma das paredes do canto avança meia espessura e fecha a fenda da quina.
			const corner = end
				.clone()
				.sub(start)
				.setLength(0.16 * cellSize);
			start.sub(corner);
			end.add(corner);
		}
		const length = start.distanceTo(end);
		if (length < 0.1) continue;
		const midpoint = start.clone().lerp(end, 0.5);
		const angle = -Math.atan2(end.z - start.z, end.x - start.x);
		const axis = end.clone().sub(start).normalize();
		if (wall.kind === "door") {
			const arch = new THREE.Group();
			arch.position.copy(midpoint);
			arch.rotation.y = angle;
			environment.add(arch);
			doors.set(wall.id, gate(arch, length));
			cutawayWalls.push({
				center: midpoint.clone(),
				angle,
				width: length,
				height: 2.3 * cellSize,
				depth: 0.57 * cellSize,
				kind: "door",
				applyHeight: (scale) => {
					arch.scale.y = scale;
				},
			});
			continue;
		}
		const firstBlock = wallBlocks.length;
		const rows = 5;
		const height = cellSize * 0.335;
		const count = Math.max(1, Math.round(length / (cellSize * 0.72)));
		const block = length / count;
		// A argamassa preenche as juntas por dentro sem cobrir as faces das pedras.
		addSlab(
			wallBlocks,
			midpoint.clone().setY((rows * height) / 2),
			length,
			rows * height,
			0.235 * cellSize,
			angle,
			34,
			8,
			23,
		);
		for (let level = 0; level < rows; level++) {
			const offset = level % 2 === 1 ? block * 0.46 : 0;
			for (let column = -1; column < count; column++) {
				const left = Math.max(0, column * block + offset);
				const right = Math.min(length, (column + 1) * block + offset);
				if (right - left < 0.055) continue;
				const center = start.clone().addScaledVector(axis, (left + right) / 2);
				center.y = (level + 0.5) * height;
				addSlab(
					wallBlocks,
					center,
					right - left - 0.019,
					height - 0.017,
					(0.29 + random() * 0.075) * cellSize,
					angle,
					27 + random() * 22,
					10,
					37 + random() * 18,
				);
			}
		}
		let topStart = wallBlocks.length;
		for (const top of [false, true]) {
			if (top) topStart = wallBlocks.length;
			for (let joint = 0; joint < count; joint++) {
				const point = start
					.clone()
					.addScaledVector(axis, (joint + 0.5) * block);
				point.y = top ? rows * height + 0.06 * cellSize : 0.075 * cellSize;
				addSlab(
					wallBlocks,
					point,
					block - Math.min(0.025 * cellSize, block * 0.09),
					0.145 * cellSize,
					(0.42 + random() * 0.028) * cellSize,
					angle,
					34 + random() * 9,
					10,
					(top ? 49 : 38) + random() * 7,
				);
			}
		}
		const endBlock = wallBlocks.length;
		midpoint.y = 0;
		cutawayWalls.push({
			center: midpoint,
			angle,
			width: length,
			height: rows * height + 0.14 * cellSize,
			depth: 0.43 * cellSize,
			applyHeight: (scale) => {
				if (!wallBatch) return;
				const cut = rows * height * scale;
				wallTransform.rotation.y = angle;
				for (let index = firstBlock; index < endBlock; index++) {
					const { point, size } = wallBlocks[index];
					const bottom = point.y - size.y / 2;
					const cap = index >= topStart;
					const thickness = cap
						? size.y
						: Math.max(0, Math.min(size.y, cut - bottom));
					const y = cap
						? cut + (point.y - rows * height)
						: thickness > 0
							? bottom + thickness / 2
							: -0.2 * cellSize;
					wallTransform.position.set(point.x, y, point.z);
					wallTransform.scale.set(size.x, Math.max(0.0001, thickness), size.z);
					wallTransform.updateMatrix();
					wallBatch.setMatrixAt(index, wallTransform.matrix);
				}
				wallBatch.instanceMatrix.needsUpdate = true;
				const fixtures = wallLights.get(wall.id);
				if (fixtures) {
					const offset = Math.min(0, cut - 1.4 * cellSize);
					for (const torch of fixtures) torch.position.y = offset;
				}
			},
		});
	}
	wallBatch = laySlabs(wallBlocks, true);

	const pillars: THREE.Group[] = [];
	const footprints: { item: THREE.Group; width: number; depth: number }[] = [];

	for (const [column, row] of [
		[15, 5],
		[15, 11],
		[19, 5],
		[19, 11],
	]) {
		const pillar = feature(column, row);
		pillars.push(pillar);
		footprints.push({ item: pillar, width: 1.94, depth: 1.94 });
		for (const [size, y, h] of [
			[0.88, 0.09, 0.16],
			[0.73, 0.22, 0.13],
			[0.69, 1.78, 0.2],
			[0.82, 1.94, 0.13],
		]) {
			mesh(
				pillar,
				bevel,
				carvedStone,
				0,
				y * cellSize,
				0,
				size * cellSize,
				h * cellSize,
				size * cellSize,
			);
		}
		for (let i = 0; i < 5; i++) {
			const drum = mesh(
				pillar,
				round,
				i % 2 === 0 ? carvedStone : darkStone,
				0,
				(0.39 + i * 0.28) * cellSize,
				0,
				0.55 * cellSize,
				0.272 * cellSize,
				0.55 * cellSize,
			);
			drum.rotation.y = i * 0.035;
		}
		for (let i = 0; i < 8; i++) {
			const angle = (i * Math.PI) / 4;
			mesh(
				pillar,
				round,
				carvedStone,
				Math.cos(angle) * 0.255 * cellSize,
				0.98 * cellSize,
				Math.sin(angle) * 0.255 * cellSize,
				0.061 * cellSize,
				1.42 * cellSize,
				0.061 * cellSize,
			);
		}
	}

	const watchTomb = STUDIO_DISCOVERIES.crypt.at;
	let discoverySlab: THREE.Group | undefined;
	for (const [column, row, angle] of [
		[...watchTomb, 0],
		[17.2, 4, 0],
		[14.9, 12, Math.PI],
		[17.8, 12, Math.PI],
	]) {
		const tomb = feature(column, row, angle);
		footprints.push({ item: tomb, width: 3.32, depth: 1.89 });
		mesh(
			tomb,
			bevel,
			darkStone,
			0,
			0.12 * cellSize,
			0,
			2.17 * cellSize,
			0.15 * cellSize,
			0.91 * cellSize,
		);
		mesh(
			tomb,
			bevel,
			carvedStone,
			0,
			0.34 * cellSize,
			0,
			2.03 * cellSize,
			0.34 * cellSize,
			0.8 * cellSize,
		);
		mesh(
			tomb,
			bevel,
			darkStone,
			0,
			0.45 * cellSize,
			0,
			1.82 * cellSize,
			0.066 * cellSize,
			0.82 * cellSize,
		);
		const lid = new THREE.Group();
		tomb.add(lid);
		if (column === watchTomb[0] && row === watchTomb[1]) {
			discoverySlab = lid;
			lid.name = "crypt-discovery-lid";
			mesh(
				tomb,
				bevel,
				darkStone,
				0,
				0.513 * cellSize,
				0,
				1.58 * cellSize,
				0.024 * cellSize,
				0.63 * cellSize,
			);
			const paper = mesh(
				tomb,
				bevel,
				brass,
				-0.34 * cellSize,
				0.53 * cellSize,
				-0.1 * cellSize,
				0.31 * cellSize,
				0.02 * cellSize,
				0.19 * cellSize,
			);
			paper.rotation.y = 0.16;
		} else fixedRoots.add(lid);
		mesh(
			lid,
			bevel,
			carvedStone,
			0,
			0.55 * cellSize,
			0,
			2.09 * cellSize,
			0.145 * cellSize,
			0.86 * cellSize,
		);
		mesh(
			lid,
			bevel,
			darkStone,
			0,
			0.625 * cellSize,
			0,
			1.7 * cellSize,
			0.028 * cellSize,
			0.54 * cellSize,
		);
		mesh(
			lid,
			bevel,
			carvedStone,
			-0.05 * cellSize,
			0.66 * cellSize,
			0,
			1.17 * cellSize,
			0.105 * cellSize,
			0.21 * cellSize,
		);
		mesh(
			lid,
			coal,
			carvedStone,
			-0.73 * cellSize,
			0.68 * cellSize,
			0,
			0.27 * cellSize,
			0.17 * cellSize,
			0.22 * cellSize,
		);
		mesh(
			lid,
			bevel,
			brass,
			-0.2 * cellSize,
			0.727 * cellSize,
			0,
			0.49 * cellSize,
			0.018 * cellSize,
			0.045 * cellSize,
		);
		mesh(
			lid,
			bevel,
			brass,
			-0.31 * cellSize,
			0.726 * cellSize,
			0,
			0.039 * cellSize,
			0.018 * cellSize,
			0.184 * cellSize,
		);
	}

	const altar = feature(21.25, 8, -Math.PI / 2);
	footprints.push({ item: altar, width: 2.88, depth: 1.5 });
	altar.name = "crypt-sanctuary";
	const bell = mountStudioCryptBell(altar, cellSize);
	resources.push(bell);
	mesh(
		altar,
		bevel,
		darkStone,
		0,
		0.12 * cellSize,
		0,
		2.2 * cellSize,
		0.18 * cellSize,
		1.04 * cellSize,
	);
	mesh(
		altar,
		bevel,
		carvedStone,
		0,
		0.4 * cellSize,
		0,
		1.63 * cellSize,
		0.5 * cellSize,
		0.75 * cellSize,
	);
	mesh(
		altar,
		bevel,
		carvedStone,
		0,
		0.71 * cellSize,
		0,
		2.08 * cellSize,
		0.17 * cellSize,
		0.97 * cellSize,
	);
	for (const x of [-0.6, 0, 0.6]) {
		mesh(
			altar,
			bevel,
			darkStone,
			x * cellSize,
			0.4 * cellSize,
			0.39 * cellSize,
			0.31 * cellSize,
			0.32 * cellSize,
			0.04 * cellSize,
		);
		const jewel = mesh(
			altar,
			bevel,
			ritual,
			x * cellSize,
			0.41 * cellSize,
			0.416 * cellSize,
			0.12 * cellSize,
			0.14 * cellSize,
			0.019 * cellSize,
			false,
		);
		jewel.rotation.z = Math.PI / 4;
	}
	const recess = mesh(
		altar,
		tapered,
		brass,
		0,
		0.86 * cellSize,
		0,
		0.43 * cellSize,
		0.14 * cellSize,
		0.43 * cellSize,
	);
	recess.rotation.x = Math.PI;
	mesh(
		altar,
		round,
		ritual,
		0,
		0.947 * cellSize,
		0,
		0.29 * cellSize,
		0.026 * cellSize,
		0.29 * cellSize,
		false,
	);

	const sigil = feature(19.9, 8);
	for (const radius of [0.52, 0.38]) {
		const band = new THREE.RingGeometry(
			cellSize * (radius - 0.014),
			cellSize * radius,
			32,
		).rotateX(-Math.PI / 2);
		resources.push(band);
		mesh(sigil, band, ritual, 0, 0.072 * cellSize, 0, 1, 1, 1, false);
	}
	for (let i = 0; i < 8; i++) {
		const angle = (i * Math.PI) / 4;
		const glyph = mesh(
			sigil,
			bevel,
			ritual,
			Math.cos(angle) * 0.63 * cellSize,
			0.069 * cellSize,
			Math.sin(angle) * 0.63 * cellSize,
			cellSize * 0.15,
			cellSize * 0.023,
			cellSize * 0.055,
			false,
		);
		glyph.rotation.y = -angle;
	}

	// A saída: arcada na parede oeste, degraus gastos e a noite do lado de fora.
	const threshold = { x: 2.1, y: 8 };
	const portal = feature(threshold.x, threshold.y, Math.PI / 2, false);
	portal.name = "crypt-exit";
	const vault = archway(portal, 1.96 * cellSize);
	const sky = new THREE.Shape();
	sky.moveTo(-vault.radiusX, 0.02 * cellSize);
	sky.lineTo(-vault.radiusX, vault.height);
	sky.absellipse(
		0,
		vault.height,
		vault.radiusX,
		vault.radiusY,
		Math.PI,
		0,
		true,
	);
	sky.lineTo(vault.radiusX, 0.02 * cellSize);
	const outside = new THREE.ShapeGeometry(sky, 14);
	const skyline = outside.getAttribute("position");
	const night = new THREE.Color();
	const tones: number[] = [];
	for (let index = 0; index < skyline.count; index++) {
		const rise = skyline.getY(index) / (vault.height + vault.radiusY);
		night.setHSL(0.565, 0.5, 0.5 + 0.27 * rise, THREE.SRGBColorSpace);
		tones.push(night.r, night.g, night.b);
	}
	outside.setAttribute("color", new THREE.Float32BufferAttribute(tones, 3));
	const moonlight = new THREE.MeshBasicMaterial({
		vertexColors: true,
		side: THREE.DoubleSide,
	});
	resources.push(outside, moonlight);
	mesh(portal, outside, moonlight, 0, 0, 0.13 * cellSize, 1, 1, 1, false);
	const moonlitStone = carvedStone.clone();
	moonlitStone.color.set("hsl(200, 18%, 66%)");
	moonlitStone.emissive.set("hsl(203, 52%, 20%)");
	resources.push(moonlitStone);
	for (let step = 0; step < 4; step++)
		mesh(
			portal,
			bevel,
			moonlitStone,
			0,
			(0.18 - step * 0.042) * cellSize,
			(0.28 + step * 0.29) * cellSize,
			1.6 * cellSize,
			0.19 * cellSize,
			0.27 * cellSize,
		);
	fuse(portal);
	cutawayWalls.push({
		center: portal.position.clone(),
		angle: Math.PI / 2,
		width: 1.96 * cellSize,
		height: 2.3 * cellSize,
		depth: 0.57 * cellSize,
		kind: "door",
		applyHeight: (scale) => {
			portal.scale.y = scale;
		},
	});

	type FloorLight = {
		source: WallPoint & { radius: number };
		mesh: ReturnType<typeof createStudioLightPool>;
	};
	type Flame = {
		visual?: ReturnType<StudioTorchFire["mount"]>;
		glow: THREE.SpriteMaterial;
		light?: THREE.PointLight;
		pool?: FloorLight;
		size: number;
	};
	const flames: Flame[] = [];
	const floorLights: FloorLight[] = [];
	const floorLightHeight = Math.max(0.066, 0.066 * cellSize);

	function updateWalls(walls: readonly VTTWall[]) {
		for (const { mesh, source } of floorLights) {
			clipStudioLightPool(
				mesh,
				source,
				walls,
				table,
				project,
				floorLightHeight,
			);
		}
	}

	function lightFlame(
		parent: THREE.Group,
		x: number,
		y: number,
		z: number,
		size: number,
		source?: FloorLight["source"],
	) {
		const root = new THREE.Group();
		root.position.set(x, y, z);
		parent.add(root);
		const visual = fire.mount(root, size * 2.22, random() * 64);
		if (visual) resources.push(visual);

		const spriteMaterial = new THREE.SpriteMaterial({
			map: halo,
			color: "hsl(34, 98%, 60%)",
			opacity: 0.64,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			toneMapped: false,
		});
		resources.push(spriteMaterial);
		const sprite = new THREE.Sprite(spriteMaterial);
		sprite.position.y = size * 0.46;
		sprite.scale.setScalar(size * 4.8);
		root.add(sprite);

		const light = source
			? new THREE.PointLight("hsl(30, 100%, 58%)", 9, 3.5 * cellSize, 2)
			: undefined;
		let pool: Flame["pool"];
		if (light && source) {
			light.position.set(0, size * 0.64, size * 0.08);
			root.add(light);
			const footprint = createStudioLightPool(
				project(source),
				new THREE.Color("hsl(25, 96%, 50%)"),
				(source.radius / table.cell) * cellSize,
				0.68,
			);
			footprint.name = "crypt-torch-floor-light";
			environment.add(footprint);
			pool = { source, mesh: footprint };
			floorLights.push(pool);
			resources.push(footprint.material, {
				dispose: () => footprint.geometry.dispose(),
			});
		}
		flames.push({ visual, glow: spriteMaterial, light, pool, size });
	}

	for (const { x, y, angle, bright } of [
		{ x: 4.15, y: 5.2, angle: 0, bright: true },
		{ x: 6.8, y: 10.8, angle: Math.PI, bright: false },
		{ x: 10.1, y: 7.19, angle: 0, bright: true },
		{ x: 13.3, y: 3.23, angle: 0, bright: true },
		{ x: 16.35, y: 12.81, angle: Math.PI, bright: true },
		{ x: 21.8, y: 6.1, angle: -Math.PI / 2, bright: true },
		{ x: 21.8, y: 10.2, angle: -Math.PI / 2, bright: false },
	]) {
		const torch = feature(x, y, angle, false);
		mesh(
			torch,
			bevel,
			iron,
			0,
			1.04 * cellSize,
			0,
			0.19 * cellSize,
			0.38 * cellSize,
			0.09 * cellSize,
		);
		const handle = mesh(
			torch,
			round,
			oak,
			0,
			1.17 * cellSize,
			0.17 * cellSize,
			0.09 * cellSize,
			0.51 * cellSize,
			0.09 * cellSize,
		);
		handle.rotation.x = 0.43;
		mesh(
			torch,
			tapered,
			iron,
			0,
			1.39 * cellSize,
			0.27 * cellSize,
			0.23 * cellSize,
			0.16 * cellSize,
			0.23 * cellSize,
		);
		mesh(
			torch,
			round,
			sockets,
			0,
			1.48 * cellSize,
			0.27 * cellSize,
			0.185 * cellSize,
			0.022 * cellSize,
			0.185 * cellSize,
		);
		lightFlame(
			torch,
			0,
			1.48 * cellSize,
			0.27 * cellSize,
			0.345 * cellSize,
			bright
				? {
						x: (x + Math.sin(angle) * 0.42) * table.cell,
						y: (y + Math.cos(angle) * 0.42) * table.cell,
						radius: 3.25 * table.cell,
					}
				: undefined,
		);
		const wallId = hitTestWall(
			table.walls,
			{ x: x * table.cell, y: y * table.cell },
			table.cell * 0.35,
		);
		if (wallId) {
			const fixtures = wallLights.get(wallId) ?? [];
			fixtures.push(torch);
			wallLights.set(wallId, fixtures);
		}
	}

	for (const [x, z, height] of [
		[-0.72, -0.19, 0.24],
		[-0.59, 0.14, 0.16],
		[0.63, -0.2, 0.2],
		[0.79, 0.19, 0.29],
	]) {
		const base = 0.8 * cellSize;
		mesh(
			altar,
			round,
			brass,
			x * cellSize,
			base,
			z * cellSize,
			0.19 * cellSize,
			0.032 * cellSize,
			0.19 * cellSize,
		);
		mesh(
			altar,
			round,
			wax,
			x * cellSize,
			base + height * 0.5 * cellSize,
			z * cellSize,
			0.087 * cellSize,
			height * cellSize,
			0.087 * cellSize,
		);
		lightFlame(
			altar,
			x * cellSize,
			base + height * cellSize,
			z * cellSize,
			0.095 * cellSize,
		);
	}
	const exitSource = {
		x: (threshold.x + 0.4) * table.cell,
		y: threshold.y * table.cell,
		radius: 3.1 * table.cell,
	};
	const exitPool = createStudioLightPool(
		project(exitSource),
		new THREE.Color("hsl(202, 82%, 62%)"),
		3.1 * cellSize,
		0.95,
	);
	exitPool.name = "crypt-exit-light";
	environment.add(exitPool);
	floorLights.push({ source: exitSource, mesh: exitPool });
	resources.push(exitPool.material, {
		dispose: () => exitPool.geometry.dispose(),
	});
	// O perigo também se lê no chão: o brilho do altar alcança quem chega perto.
	const ritualSource = {
		x: 19.9 * table.cell,
		y: 8 * table.cell,
		radius: 3.4 * table.cell,
	};
	const ritualPool = createStudioLightPool(
		project(ritualSource),
		new THREE.Color("hsl(172, 88%, 40%)"),
		3.4 * cellSize,
		0.62,
	);
	ritualPool.name = "crypt-ritual-light";
	environment.add(ritualPool);
	floorLights.push({ source: ritualSource, mesh: ritualPool });
	resources.push(ritualPool.material, {
		dispose: () => ritualPool.geometry.dispose(),
	});
	const accent = new THREE.PointLight(
		"hsl(174, 66%, 52%)",
		4.6,
		4.2 * cellSize,
		2,
	);
	accent.position.set(0, 1.17 * cellSize, 0);
	altar.add(accent);

	updateWalls(table.walls);
	const furniture = batchCryptFixtures(environment, fixtures, pillars);
	resources.push(furniture);
	for (const pillar of pillars) {
		cutawayWalls.push({
			kind: "pillar",
			center: pillar.position.clone(),
			angle: 0,
			// A câmera acompanha o centro da peça. Reserve a meia-largura
			// do pedestal ao redor do pilar para também liberar a seleção.
			width: 1.68 * cellSize,
			depth: 1.68 * cellSize,
			height: 2.01 * cellSize,
			applyHeight(factor) {
				furniture.setPillarHeight(pillar, factor);
			},
		});
	}
	// Sombra de contato logo acima da laje mais alta, abaixo da luz das tochas.
	const shadow = studioContactShadow("furniture");
	const contacts = new THREE.InstancedMesh(
		new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
		new THREE.MeshBasicMaterial({
			map: shadow,
			color: "hsl(224, 23%, 5%)",
			transparent: true,
			depthWrite: false,
			opacity: 0.76,
			toneMapped: false,
		}),
		footprints.length,
	);
	contacts.name = "crypt-contact";
	contacts.raycast = () => {};
	const footprint = new THREE.Object3D();
	footprints.forEach(({ item, width, depth }, index) => {
		footprint.position.copy(item.position).setY(0.064);
		footprint.rotation.y = item.rotation.y;
		footprint.scale.set(width * cellSize, 1, depth * cellSize);
		footprint.updateMatrix();
		contacts.setMatrixAt(index, footprint.matrix);
	});
	environment.add(contacts);
	resources.push(contacts, contacts.geometry, contacts.material, shadow);
	const corner = project({ x: 0, y: 0 });
	const reliefs = mountCryptReliefs(
		environment,
		cutawayWalls,
		cellSize,
		slate.map,
		{
			cell: cellSize,
			roseCenter: project({ x: 17.2 * table.cell, y: 3 * table.cell }),
			fixedSconces: Array.from(wallLights.values())
				.flat()
				.map((torch) => torch.position),
			interior(x, z) {
				const col = (x - corner.x) / cellSize;
				const row = (z - corner.z) / cellSize;
				return rooms.some(
					(room) =>
						col >= room.left &&
						col <= room.right &&
						row >= room.top &&
						row <= room.bottom,
				);
			},
		},
	);
	if (reliefs) resources.push(reliefs);

	return {
		doors,
		cutawayWalls: reliefs?.cutawayWalls ?? cutawayWalls,
		setGraphics(relief: boolean) {
			const bump = relief ? slate.bumpMap : null;
			if (floorStone.bumpMap === bump) return;
			floorStone.bumpMap = bump;
			floorStone.needsUpdate = true;
		},
		updateSconces(points: readonly WallPoint[]) {
			return reliefs?.updateSconces(points.map(project)) ?? false;
		},
		updateWalls,
		poseDiscovery(progress: number) {
			if (!discoverySlab) return;
			discoverySlab.position.z = progress * 0.64 * cellSize;
			discoverySlab.position.y =
				Math.sin(progress * Math.PI) * 0.036 * cellSize;
		},
		update(time: number, bellTime = time) {
			accent.intensity = 4.6 + bell.update(bellTime);
			for (const { visual, glow, light, pool, size } of flames) {
				const pose = visual?.update(time);
				const heat = pose?.heat ?? 0;
				glow.opacity = 0.46 + heat * 0.08;
				if (light) {
					light.intensity = 9 + heat * 1.5;
					light.position.y = size * (0.64 + heat * 0.095);
				}
				if (pool)
					pool.mesh.material.uniforms.brightness.value = 0.61 + heat * 0.13;
			}
		},
		dispose() {
			environment.removeFromParent();
			for (const resource of resources) resource.dispose();
		},
	};
}
