import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { hitTestWall, type WallPoint } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import { glowTexture } from "./harbor-materials";
import { STUDIO_DISCOVERIES } from "./studio-discovery";
import type { StudioTableScene } from "./studio-table-model";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

function stoneGrain() {
	const canvas = document.createElement("canvas");
	const size = 192;
	canvas.width = canvas.height = size;
	const context = canvas.getContext("2d");
	if (context) {
		const random = harborRandom(9547);
		const pixels = context.createImageData(size, size);
		for (let row = 0; row < size; row++) {
			for (let column = 0; column < size; column++) {
				const band =
					Math.sin(column * 0.1 + Math.sin(row * 0.17) * 1.9) * 12 +
					Math.sin(row * 0.06 + column * 0.035) * 14;
				const value = 181 + band + (random() - 0.5) * 47;
				pixels.data.set(
					[value + 5, value + 2, value, 255],
					(row * size + column) * 4,
				);
			}
		}
		context.putImageData(pixels, 0, 0);
		for (let i = 0; i < 28; i++) {
			const x = random() * size;
			const y = random() * size;
			context.strokeStyle = "rgba(28, 24, 21, 0.14)";
			context.beginPath();
			context.moveTo(x, y);
			context.lineTo(x + random() * 21, y + (random() - 0.5) * 16);
			context.lineTo(x + random() * 30, y + random() * 16);
			context.stroke();
		}
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

export function mountCryptEnvironment(
	scene: THREE.Scene,
	table: StudioTableScene,
	project: (point: WallPoint) => THREE.Vector3,
) {
	const environment = new THREE.Group();
	environment.name = "Cripta de Salmoura";
	scene.add(environment);

	const random = harborRandom(41406);
	const cellSize =
		project({ x: table.cell, y: 0 }).x - project({ x: 0, y: 0 }).x;
	const grain = stoneGrain();
	const halo = glowTexture();
	const resources: { dispose(): void }[] = [grain, halo];
	const stone = new THREE.MeshStandardMaterial({
		map: grain,
		bumpMap: grain,
		bumpScale: 0.047,
		roughness: 0.93,
	});
	const carvedStone = new THREE.MeshStandardMaterial({
		color: "hsl(35, 10%, 49%)",
		map: grain,
		bumpMap: grain,
		bumpScale: 0.04,
		roughness: 0.95,
	});
	const darkStone = new THREE.MeshStandardMaterial({
		color: "hsl(225, 11%, 26%)",
		map: grain,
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
		map: grain,
		roughness: 0.95,
	});
	const wax = new THREE.MeshStandardMaterial({
		color: "hsl(43, 48%, 75%)",
		roughness: 0.86,
	});
	const blaze = new THREE.MeshBasicMaterial({
		color: "hsl(28, 100%, 54%)",
		transparent: true,
		opacity: 0.77,
		depthWrite: false,
		toneMapped: false,
	});
	const heart = new THREE.MeshBasicMaterial({
		color: "hsl(44, 100%, 80%)",
		toneMapped: false,
	});
	const ritual = new THREE.MeshStandardMaterial({
		color: "hsl(178, 35%, 40%)",
		emissive: "hsl(176, 70%, 34%)",
		emissiveIntensity: 0.62,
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
		blaze,
		heart,
		ritual,
		sockets,
	);
	const cube = new THREE.BoxGeometry();
	const bevel = new RoundedBoxGeometry(1, 1, 1, 2, 0.085);
	const slabGeometry = new RoundedBoxGeometry(1, 1, 1, 1, 0.06);
	const round = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
	const tapered = new THREE.CylinderGeometry(0.48, 0.29, 1, 10);
	const coal = new THREE.IcosahedronGeometry(0.55, 0);
	const fireShape = new THREE.SphereGeometry(1, 10, 8).translate(0, 0.88, 0);
	const poolShape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	resources.push(
		cube,
		bevel,
		slabGeometry,
		round,
		tapered,
		coal,
		fireShape,
		poolShape,
	);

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
		return item;
	}

	function feature(column: number, row: number, angle = 0) {
		const item = new THREE.Group();
		item.position.copy(
			project({ x: column * table.cell, y: row * table.cell }),
		);
		item.rotation.y = angle;
		environment.add(item);
		return item;
	}

	type Slab = {
		point: THREE.Vector3;
		size: THREE.Vector3;
		angle: number;
		color: THREE.Color;
	};

	const wallBlocks: Slab[] = [];
	const cutawayWalls: StudioCutawayWall[] = [];
	const wallLights = new Map<
		string,
		{ torch: THREE.Group; pool?: THREE.Mesh }[]
	>();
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
		const batch = new THREE.InstancedMesh(slabGeometry, stone, slabs.length);
		const transform = new THREE.Object3D();
		slabs.forEach(({ point, size, angle, color }, index) => {
			transform.position.copy(point);
			transform.rotation.y = angle;
			transform.scale.copy(size);
			transform.updateMatrix();
			batch.setMatrixAt(index, transform.matrix);
			batch.setColorAt(index, color);
		});
		batch.castShadow = castShadow;
		batch.receiveShadow = true;
		environment.add(batch);
		resources.push(batch);
		return batch;
	}

	const rooms = [
		{ left: 2, top: 5, right: 8, bottom: 11, hue: 35, warmth: 16 },
		{ left: 8, top: 7, right: 12, bottom: 9, hue: 38, warmth: 12 },
		{ left: 12, top: 3, right: 22, bottom: 13, hue: 219, warmth: 9 },
	];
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
				addSlab(
					floorSlabs,
					new THREE.Vector3(
						start.x + (left + right) / 2,
						0.014 + random() * 0.016,
						start.z + (row + 0.5) * course,
					),
					right - left - 0.026,
					0.065,
					course - 0.028,
					0,
					room.hue + (random() - 0.5) * 19,
					room.warmth,
					39 + random() * 14,
				);
			}
		}
	}
	laySlabs(floorSlabs, false);

	const doors = new Map<string, THREE.Group>();

	function gate(arch: THREE.Group, length: number) {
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
		return door;
	}

	for (const wall of table.walls) {
		const start = project({ x: wall.x1, y: wall.y1 });
		const end = project({ x: wall.x2, y: wall.y2 });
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
		for (const level of [0, rows]) {
			const top = level === rows;
			midpoint.y = level * height + (top ? 0.06 : 0.075) * cellSize;
			addSlab(
				wallBlocks,
				midpoint.clone(),
				length,
				0.145 * cellSize,
				0.43 * cellSize,
				angle,
				34,
				10,
				top ? 51 : 40,
			);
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
					const cap = index === endBlock - 1;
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
					for (const { torch, pool } of fixtures) {
						torch.position.y = offset;
						if (pool) pool.position.y = 0.058 * cellSize - offset;
					}
				}
			},
		});
	}
	wallBatch = laySlabs(wallBlocks, true);

	for (const [column, row] of [
		[15, 5],
		[15, 11],
		[19, 5],
		[19, 11],
	]) {
		const pillar = feature(column, row);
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
		}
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

	const altar = feature(21.25, 8, Math.PI / 2);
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

	for (let step = 0; step < 4; step++) {
		const stair = feature(2.38 + step * 0.29, 8);
		mesh(
			stair,
			bevel,
			carvedStone,
			0,
			(0.18 - step * 0.042) * cellSize,
			0,
			0.34 * cellSize,
			0.19 * cellSize,
			1.83 * cellSize,
		);
	}

	type Flame = {
		root: THREE.Group;
		wisp: THREE.Mesh;
		core: THREE.Mesh;
		light?: THREE.PointLight;
		pool?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
		phase: number;
		size: number;
	};
	const flames: Flame[] = [];

	function lightFlame(
		parent: THREE.Group,
		x: number,
		y: number,
		z: number,
		size: number,
		bright = false,
	) {
		const root = new THREE.Group();
		root.position.set(x, y, z);
		parent.add(root);
		const wisp = mesh(
			root,
			fireShape,
			blaze,
			0,
			0,
			0,
			size * 0.32,
			size * 0.68,
			size * 0.33,
			false,
		);
		const core = mesh(
			root,
			fireShape,
			heart,
			0,
			0,
			0.02 * size,
			size * 0.19,
			size * 0.43,
			size * 0.21,
			false,
		);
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

		const light = bright
			? new THREE.PointLight("hsl(34, 100%, 60%)", 9, 5.6 * cellSize, 2)
			: undefined;
		let pool: Flame["pool"];
		if (light) {
			light.position.set(0, size * 0.64, size * 0.08);
			root.add(light);
			const floorGlow = new THREE.MeshBasicMaterial({
				map: halo,
				color: "hsl(29, 94%, 57%)",
				opacity: 0.7,
				transparent: true,
				depthWrite: false,
				blending: THREE.AdditiveBlending,
				toneMapped: false,
			});
			resources.push(floorGlow);
			pool = new THREE.Mesh(poolShape, floorGlow);
			pool.position.set(x, 0.058 * cellSize, z + 0.37 * cellSize);
			pool.scale.set(4 * cellSize, 1, 3.8 * cellSize);
			parent.add(pool);
		}
		flames.push({ root, wisp, core, light, pool, phase: random() * 20, size });
		return pool;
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
		const torch = feature(x, y, angle);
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
		const pool = lightFlame(
			torch,
			0,
			1.48 * cellSize,
			0.27 * cellSize,
			0.345 * cellSize,
			bright,
		);
		const wallId = hitTestWall(
			table.walls,
			{ x: x * table.cell, y: y * table.cell },
			table.cell * 0.35,
		);
		if (wallId) {
			const fixtures = wallLights.get(wallId) ?? [];
			fixtures.push({ torch, pool });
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
	const accent = new THREE.PointLight(
		"hsl(174, 66%, 52%)",
		4.6,
		4.2 * cellSize,
		2,
	);
	accent.position.set(0, 1.17 * cellSize, 0);
	altar.add(accent);

	return {
		doors,
		cutawayWalls,
		poseDiscovery(progress: number) {
			if (!discoverySlab) return;
			discoverySlab.position.z = progress * 0.64 * cellSize;
			discoverySlab.position.y =
				Math.sin(progress * Math.PI) * 0.036 * cellSize;
		},
		update(time: number) {
			for (const { root, wisp, core, light, pool, phase, size } of flames) {
				const pulse =
					Math.sin(time * 9.7 + phase) * 0.57 +
					Math.sin(time * 17.5 + phase * 3) * 0.27 +
					Math.sin(time * 28.3 + phase * 5) * 0.16;
				wisp.scale.y = size * (0.66 + pulse * 0.11);
				wisp.scale.x = size * (0.32 - pulse * 0.045);
				wisp.rotation.z =
					Math.sin(time * 7.7 + phase) * 0.089 +
					Math.sin(time * 13.8 + phase) * 0.036;
				core.scale.y = size * (0.45 + pulse * 0.055);
				core.rotation.x = Math.sin(time * 11 + phase) * 0.09;
				root.rotation.y = time * 0.21 + phase;
				if (light) light.intensity = 9 + pulse * 1.6;
				if (pool) pool.material.opacity = 0.62 + pulse * 0.09;
			}
		},
		dispose() {
			environment.removeFromParent();
			for (const resource of resources) resource.dispose();
		},
	};
}
