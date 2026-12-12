import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { WallPoint } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import { glowTexture, masonryTexture } from "./harbor-materials";
import { STUDIO_DISCOVERIES } from "./studio-discovery";
import type { StudioTableScene } from "./studio-table-model";
import tavern from "./studio-tavern-layout.json";
import type { StudioTorchFire } from "./studio-torch-fire";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

export function mountTavernEnvironment(
	scene: THREE.Scene,
	table: StudioTableScene,
	project: (point: WallPoint) => THREE.Vector3,
	fire: StudioTorchFire,
) {
	const root = new THREE.Group();
	root.name = table.title;
	scene.add(root);
	const random = harborRandom(3262);
	const at = (x: number, y: number) =>
		project({ x: x * table.cell, y: y * table.cell });
	const cell = at(1, 0).distanceTo(at(0, 0));
	const woodTexture = masonryTexture("wood");
	const stoneTexture = masonryTexture("wall");
	const glow = glowTexture();
	const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.07);
	const round = new THREE.CylinderGeometry(0.5, 0.48, 1, 14);
	const bottle = new THREE.LatheGeometry(
		[
			new THREE.Vector2(0, -0.5),
			new THREE.Vector2(0.39, -0.5),
			new THREE.Vector2(0.48, -0.42),
			new THREE.Vector2(0.48, 0.09),
			new THREE.Vector2(0.42, 0.21),
			new THREE.Vector2(0.2, 0.32),
			new THREE.Vector2(0.15, 0.35),
			new THREE.Vector2(0.15, 0.46),
			new THREE.Vector2(0.2, 0.47),
			new THREE.Vector2(0.2, 0.5),
			new THREE.Vector2(0, 0.5),
		],
		10,
	);
	const barrel = new THREE.LatheGeometry(
		[
			new THREE.Vector2(0.34, -0.5),
			new THREE.Vector2(0.43, -0.42),
			new THREE.Vector2(0.5, -0.18),
			new THREE.Vector2(0.5, 0.18),
			new THREE.Vector2(0.43, 0.42),
			new THREE.Vector2(0.34, 0.5),
		],
		16,
	);
	const resources: { dispose: () => void }[] = [
		woodTexture,
		stoneTexture,
		glow,
		box,
		round,
		bottle,
		barrel,
	];

	function material(color: string, map?: THREE.Texture, metalness = 0) {
		const value = new THREE.MeshStandardMaterial({
			color,
			map: map ?? null,
			metalness,
			roughness: metalness ? 0.42 : 0.84,
			bumpMap: map ?? null,
			bumpScale: 0.022 * cell,
		});
		resources.push(value);
		return value;
	}

	const beams = material("hsl(26, 48%, 60%)", woodTexture);
	const walnut = material("hsl(28, 52%, 79%)", woodTexture);
	const plaster = material("hsl(36, 36%, 53%)");
	const masonry = material("hsl(33, 15%, 73%)", stoneTexture);
	const iron = material("hsl(221, 7%, 24%)", undefined, 0.57);
	const brass = material("hsl(39, 66%, 56%)", undefined, 0.58);
	const sage = material("hsl(166, 24%, 30%)");
	const linen = material("hsl(39, 34%, 74%)");
	const burgundy = material("hsl(350, 42%, 36%)");
	const wine = material("hsl(345, 45%, 20%)");
	const glass = material("hsl(154, 36%, 26%)");
	glass.roughness = 0.29;
	const wool = material("hsl(163, 22%, 36%)");
	const cork = material("hsl(30, 34%, 48%)");

	const fixtures: THREE.Group[] = [];

	function piece(
		parent: THREE.Group,
		geometry: THREE.BufferGeometry,
		surface: THREE.Material,
		x: number,
		y: number,
		z: number,
		width: number,
		height: number,
		depth: number,
	) {
		const item = new THREE.Mesh(geometry, surface);
		item.position.set(x * cell, y * cell, z * cell);
		item.scale.set(width * cell, height * cell, depth * cell);
		item.castShadow = true;
		item.receiveShadow = true;
		parent.add(item);
		return item;
	}

	function fixture(x: number, y: number, angle = 0) {
		const group = new THREE.Group();
		group.position.copy(at(x, y));
		group.rotation.y = angle;
		root.add(group);
		fixtures.push(group);
		return group;
	}

	const courses = tavern.rooms.flatMap(([left, top, right, bottom], index) => {
		const planks: {
			x: number;
			y: number;
			length: number;
			pitch: number;
			shade: number;
		}[] = [];
		const rows = Math.ceil((bottom - top) / 0.34);
		const pitch = (bottom - top) / rows;
		for (let row = 0; row < rows; row++) {
			for (let start = left - 0.63 * (row % 3); start < right; ) {
				const end = Math.min(right, start + 1.5 + random() * 1.1);
				const startInRoom = Math.max(start, left);
				if (end - startInRoom > 0.04)
					planks.push({
						x: (end + startInRoom) / 2,
						y: top + (row + 0.5) * pitch,
						length: end - startInRoom - 0.018,
						pitch,
						shade: 0.71 + random() * 0.27 - index * 0.042,
					});
				start = end;
			}
		}
		return planks;
	});
	const floor = new THREE.InstancedMesh(box, walnut, courses.length);
	const plank = new THREE.Object3D();
	const grainColor = new THREE.Color();
	courses.forEach(({ x, y, length, pitch, shade }, index) => {
		plank.position.copy(at(x, y)).setY(-0.047 * cell);
		plank.scale.set(length * cell, 0.1 * cell, (pitch - 0.014) * cell);
		plank.updateMatrix();
		floor.setMatrixAt(index, plank.matrix);
		floor.setColorAt(index, grainColor.setScalar(shade));
	});
	floor.receiveShadow = true;
	root.add(floor);
	resources.push(floor);

	const doors = new Map<string, THREE.Group>();
	const cutawayWalls: StudioCutawayWall[] = [];
	for (const wall of table.walls) {
		if (wall.kind === "window") continue;
		const a = project({ x: wall.x1, y: wall.y1 });
		const b = project({ x: wall.x2, y: wall.y2 });
		const length = a.distanceTo(b) / cell;
		if (length <= 0.04) continue;
		const panel = new THREE.Group();
		panel.position.copy(a).lerp(b, 0.5);
		panel.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
		const height = wall.kind === "door" ? 1.84 : 1.82;
		root.add(panel);
		cutawayWalls.push({
			center: panel.position.clone(),
			angle: panel.rotation.y,
			width: length * cell,
			height: height * cell,
			depth: 0.36 * cell,
			kind: wall.kind === "door" ? "door" : undefined,
			applyHeight: (scale) => {
				panel.scale.y = scale;
			},
		});
		if (wall.kind === "door") {
			piece(panel, box, beams, 0, 1.74, 0, length, 0.18, 0.33);
			for (const side of [-1, 1])
				piece(
					panel,
					box,
					beams,
					side * (length / 2 - 0.09),
					0.94,
					0,
					0.18,
					1.88,
					0.32,
				);
			const leaf = new THREE.Group();
			leaf.position.x = (-length / 2 + 0.19) * cell;
			panel.add(leaf);
			const opening = Math.max(0.1, length - 0.36);
			const count = Math.max(2, Math.ceil(opening / 0.25));
			for (let i = 0; i < count; i++)
				piece(
					leaf,
					box,
					walnut,
					((i + 0.5) * opening) / count,
					0.81,
					0,
					opening / count - 0.017,
					1.54,
					0.09,
				);
			for (const y of [0.34, 1.24])
				piece(
					leaf,
					box,
					iron,
					opening / 2,
					y,
					0.059,
					opening * 0.88,
					0.07,
					0.03,
				);
			piece(leaf, round, brass, opening * 0.82, 0.76, 0.074, 0.11, 0.11, 0.11);
			doors.set(wall.id, leaf);
			continue;
		}
		piece(panel, box, plaster, 0, 0.91, 0, length, 1.72, 0.22);
		piece(panel, box, masonry, 0, 0.27, 0, length, 0.52, 0.31);
		for (const y of [0.53, 1.65, 1.8])
			piece(
				panel,
				box,
				beams,
				0,
				y,
				0,
				length + 0.018,
				0.13,
				y === 1.8 ? 0.37 : 0.28,
			);
		const bays = Math.ceil(length / 2.25);
		for (let i = 0; i <= bays; i++) {
			piece(
				panel,
				box,
				beams,
				(i / bays - 0.5) * length,
				1.13,
				0,
				0.16,
				1.2,
				0.3,
			);
			if (i === bays || length / bays < 0.9) continue;
			const brace = piece(
				panel,
				box,
				beams,
				((i + 0.5) / bays - 0.5) * length,
				1.11,
				0,
				Math.hypot(length / bays, 1.08),
				0.095,
				0.25,
			);
			brace.rotation.z = (i % 2 ? 1 : -1) * Math.atan2(1.08, length / bays);
		}
	}

	const flames: {
		visual?: ReturnType<StudioTorchFire["mount"]>;
		light?: THREE.PointLight;
		intensity: number;
		halo?: THREE.SpriteMaterial;
	}[] = [];

	function flame(
		parent: THREE.Group,
		x: number,
		y: number,
		z: number,
		height: number,
		kind: "hearth" | "candle" | "tongue",
	) {
		const wick = new THREE.Group();
		wick.position.set(x * cell, y * cell, z * cell);
		parent.add(wick);
		const visual = fire.mount(wick, height * cell, random() * 64);
		if (visual) resources.push(visual);
		const flameState: (typeof flames)[number] = { visual, intensity: 0 };
		flames.push(flameState);
		if (kind === "tongue") return flameState;

		const hearth = kind === "hearth";
		const intensity = hearth ? 17 : 2.4;
		const light = new THREE.PointLight(
			hearth ? "hsl(26, 100%, 62%)" : "hsl(42, 98%, 74%)",
			intensity,
			cell * (hearth ? 7.6 : 2.45),
			2,
		);
		light.position.y = height * cell * 0.36;
		wick.add(light);
		const halo = new THREE.SpriteMaterial({
			map: glow,
			color: hearth ? "hsl(28, 100%, 64%)" : "hsl(40, 95%, 78%)",
			opacity: hearth ? 0.26 : 0.2,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			toneMapped: false,
		});
		const glowSprite = new THREE.Sprite(halo);
		glowSprite.position.copy(light.position);
		glowSprite.scale.setScalar(height * cell * 2.75);
		wick.add(glowSprite);
		resources.push(halo);
		Object.assign(flameState, { light, intensity, halo });
		return flameState;
	}

	const hearth = fixture(tavern.hearth[0], tavern.hearth[1], Math.PI / 2);
	piece(hearth, box, masonry, 0, 0.14, 0.06, 2.28, 0.26, 1.34);
	piece(hearth, box, masonry, 0, 1.1, -0.39, 2.08, 2.1, 0.53);
	for (const side of [-1, 1])
		piece(hearth, box, masonry, side * 0.82, 0.72, -0.01, 0.48, 1.39, 0.68);
	piece(hearth, box, masonry, 0, 1.42, 0.03, 2.1, 0.28, 0.71);
	piece(hearth, box, beams, 0, 1.67, 0.04, 2.16, 0.17, 0.91);
	const charcoal = material("hsl(19, 17%, 20%)", woodTexture);
	const embers = new THREE.MeshStandardMaterial({
		color: "hsl(16, 29%, 20%)",
		emissive: "hsl(18, 96%, 56%)",
		emissiveIntensity: 0.78,
		roughness: 0.87,
	});
	const coal = new THREE.IcosahedronGeometry(0.5, 0);
	const coalBed = new THREE.InstancedMesh(coal, embers, 15);
	const emberPose = new THREE.Object3D();
	const emberColor = new THREE.Color();
	const bedRandom = harborRandom(701);
	for (let i = 0; i < coalBed.count; i++) {
		emberPose.position.set(
			(bedRandom() - 0.5) * 1.1 * cell,
			0.29 * cell,
			(0.08 + bedRandom() * 0.46) * cell,
		);
		emberPose.scale.set(
			(0.14 + bedRandom() * 0.12) * cell,
			0.1 * cell,
			0.15 * cell,
		);
		emberPose.rotation.y = bedRandom() * Math.PI;
		emberPose.updateMatrix();
		coalBed.setMatrixAt(i, emberPose.matrix);
		coalBed.setColorAt(i, emberColor.setScalar(0.7 + bedRandom() * 0.4));
	}
	hearth.add(coalBed);
	resources.push(coal, embers, coalBed);
	for (let i = 0; i < 4; i++) {
		const log = piece(
			hearth,
			round,
			charcoal,
			(i - 1.5) * 0.22,
			0.31,
			0.26,
			0.17,
			0.82,
			0.17,
		);
		log.rotation.x = Math.PI / 2.45;
	}
	const hearthFire = flame(hearth, -0.18, 0.34, 0.3, 1.56, "hearth");
	flame(hearth, 0.25, 0.32, 0.43, 1.2, "tongue");
	flame(hearth, 0.04, 0.32, 0.56, 0.84, "tongue");
	const poolGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	const poolMaterial = new THREE.MeshBasicMaterial({
		map: glow,
		color: "hsl(28, 94%, 64%)",
		transparent: true,
		opacity: 0.29,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		toneMapped: false,
	});
	const pool = new THREE.Mesh(poolGeometry, poolMaterial);
	pool.position.set(0, 0.022 * cell, 1.72 * cell);
	pool.scale.set(4.4 * cell, 1, 3.65 * cell);
	hearth.add(pool);
	resources.push(poolGeometry, poolMaterial);

	function crockery(
		parent: THREE.Group,
		x: number,
		y: number,
		z: number,
		surface: THREE.Material,
	) {
		piece(parent, bottle, surface, x, y + 0.18, z, 0.18, 0.36, 0.18);
		piece(parent, round, cork, x, y + 0.37, z, 0.061, 0.038, 0.061);
	}

	tavern.tables.forEach(([x, y], index) => {
		const table = fixture(x, y, index * 0.58);
		piece(table, round, walnut, 0, 0.81, 0, 1.49, 0.16, 1.49);
		piece(table, round, beams, 0, 0.38, 0, 0.25, 0.76, 0.27);
		piece(table, round, beams, 0, 0.11, 0, 0.84, 0.18, 0.84);
		for (const side of [-1, 1]) {
			piece(table, round, walnut, side * 1.03, 0.43, 0, 0.52, 0.12, 0.52);
			piece(table, round, beams, side * 1.03, 0.21, 0, 0.2, 0.42, 0.2);
			piece(table, round, linen, side * 0.38, 0.91, -0.1, 0.22, 0.04, 0.22);
		}
		crockery(table, -0.28, 0.89, 0.28, index === 1 ? wine : glass);
		piece(table, round, brass, 0.2, 0.9, 0.04, 0.17, 0.04, 0.17);
		piece(table, round, linen, 0.2, 1.02, 0.04, 0.064, 0.24, 0.064);
		flame(table, 0.2, 1.14, 0.04, 0.44, "candle");
	});

	const counter = fixture(tavern.counter[0], tavern.counter[1]);
	piece(counter, box, beams, 0, 0.51, 0, 6.1, 1.02, 0.67);
	piece(counter, box, walnut, 0, 1.06, 0, 6.3, 0.15, 0.87);
	piece(counter, box, beams, 0, 0.11, 0.41, 6.15, 0.15, 0.095);
	piece(counter, box, brass, 0, 0.27, 0.53, 5.95, 0.045, 0.045);
	for (const x of [-2.8, 0, 2.8])
		piece(counter, box, brass, x, 0.27, 0.45, 0.065, 0.065, 0.21);
	for (let i = 0; i < 10; i++)
		piece(counter, box, walnut, (i - 4.5) * 0.59, 0.55, 0.36, 0.51, 0.78, 0.06);
	for (let i = 0; i < 7; i++)
		crockery(
			counter,
			i * 0.41 - 2.3,
			1.13,
			(i % 2) * 0.2 - 0.15,
			i % 3 ? glass : wine,
		);

	const shelves = fixture(9.5, 2.44);
	for (const y of [0.56, 1.05, 1.49]) {
		piece(shelves, box, walnut, 0, y, 0, 4.5, 0.1, 0.48);
		for (let i = 0; i < 8; i++)
			if (random() > 0.23)
				crockery(shelves, (i - 3.5) * 0.53, y + 0.05, 0, i % 3 ? glass : wine);
	}
	for (const side of [-1, 1])
		piece(shelves, box, beams, side * 2.19, 0.79, 0, 0.14, 1.64, 0.52);

	for (const [x, y] of tavern.barrels) {
		const store = fixture(x, y);
		piece(store, barrel, walnut, 0, 0.57, 0, 0.85, 1.14, 0.85);
		for (const height of [0.3, 0.79])
			piece(store, round, iron, 0, height, 0, 0.86, 0.07, 0.86);
		piece(store, round, beams, 0, 1.15, 0, 0.59, 0.035, 0.59);
	}
	const provisions = fixture(19.32, 5.15, -0.21);
	for (const [x, y] of [
		[0, 0.24],
		[-0.11, 0.71],
	]) {
		piece(provisions, box, beams, x, y, 0, 0.67, 0.47, 0.62);
		for (const side of [-1, 1])
			piece(
				provisions,
				box,
				walnut,
				x + side * 0.21,
				y,
				0.306,
				0.09,
				0.49,
				0.055,
			).rotation.z = side * 0.12;
	}
	const chest = fixture(...STUDIO_DISCOVERIES.tavern.at);
	piece(chest, box, beams, 0, 0.13, 0, 1.7, 0.25, 0.78);
	for (const z of [-0.35, 0.35])
		piece(chest, box, beams, 0, 0.46, z, 1.7, 0.42, 0.08);
	for (const x of [-0.81, 0.81])
		piece(chest, box, beams, x, 0.46, 0, 0.08, 0.42, 0.68);
	piece(chest, box, linen, -0.23, 0.27, 0.05, 0.44, 0.03, 0.25);
	const discoveryLid = new THREE.Group();
	discoveryLid.name = "tavern-discovery-lid";
	discoveryLid.position.set(0, 0.71 * cell, -0.4 * cell);
	chest.add(discoveryLid);
	piece(discoveryLid, box, walnut, 0, 0.06, 0.4, 1.75, 0.13, 0.82);
	for (const side of [-1, 1]) {
		piece(chest, box, iron, side * 0.57, 0.44, 0.4, 0.09, 0.55, 0.045);
		piece(discoveryLid, box, iron, side * 0.57, 0.13, 0.4, 0.09, 0.02, 0.81);
	}
	piece(chest, box, brass, 0, 0.57, 0.42, 0.18, 0.14, 0.05);

	const bed = fixture(tavern.bed[0], tavern.bed[1]);
	piece(bed, box, beams, 0, 0.27, 0, 1.37, 0.51, 2.16);
	piece(bed, box, linen, 0, 0.63, 0, 1.32, 0.26, 2.08);
	piece(bed, box, sage, 0, 0.77, 0.29, 1.36, 0.13, 1.45);
	piece(bed, box, linen, 0, 0.83, -0.72, 0.96, 0.17, 0.44);
	piece(bed, box, beams, 0, 0.78, -1.07, 1.48, 1.36, 0.16);
	piece(bed, box, walnut, 0, 1.45, -1.07, 1.56, 0.1, 0.23);
	piece(bed, box, beams, 0, 0.56, 1.05, 1.48, 0.72, 0.14);
	piece(bed, box, wool, 0, 0.83, -0.38, 1.39, 0.1, 0.21);
	for (const side of [-1, 1]) {
		piece(bed, box, sage, side * 0.67, 0.7, 0.29, 0.078, 0.23, 1.37);
		piece(bed, box, walnut, side * 0.66, 0.89, -1.08, 0.15, 1.41, 0.22);
		for (const offset of [0.23, 0.48])
			piece(bed, box, wool, side * offset, 0.838, 0.32, 0.042, 0.023, 1.09);
	}

	const rug = fixture(tavern.rug[0], tavern.rug[1]);
	piece(rug, box, burgundy, 0, 0.035, 0, 2.01, 0.045, 3.63);
	piece(rug, box, brass, 0, 0.057, 0, 1.78, 0.008, 3.4);
	piece(rug, box, wine, 0, 0.066, 0, 1.65, 0.009, 3.26);
	for (let i = -2; i <= 2; i++) {
		const motif = piece(
			rug,
			box,
			i % 2 ? burgundy : brass,
			0,
			0.074,
			i * 0.58,
			0.38,
			0.01,
			0.38,
		);
		motif.rotation.y = Math.PI / 4;
	}

	// A mobília fixa pode compartilhar o desenho por geometria e material.
	// Folhas de portas, paredes em corte, dobradiça do baú e chamas são móveis.
	const batches = new Map<
		string,
		{
			geometry: THREE.BufferGeometry;
			material: THREE.Material;
			matrices: THREE.Matrix4[];
		}
	>();
	for (const group of fixtures) {
		group.updateMatrix();
		for (const item of group.children.slice()) {
			if (
				!(item instanceof THREE.Mesh) ||
				item instanceof THREE.InstancedMesh ||
				Array.isArray(item.material) ||
				item.material.transparent
			)
				continue;
			const { geometry, material } = item;
			const key = `${geometry.id}:${material.id}`;
			let batch = batches.get(key);
			if (!batch) {
				batch = { geometry, material, matrices: [] };
				batches.set(key, batch);
			}
			item.updateMatrix();
			batch.matrices.push(
				new THREE.Matrix4().multiplyMatrices(group.matrix, item.matrix),
			);
			group.remove(item);
		}
	}
	for (const { geometry, material, matrices } of batches.values()) {
		const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
		mesh.name = "tavern-fixed-furniture";
		mesh.castShadow = mesh.receiveShadow = true;
		for (const [index, matrix] of matrices.entries())
			mesh.setMatrixAt(index, matrix);
		root.add(mesh);
		resources.push(mesh);
	}

	return {
		doors,
		cutawayWalls,
		poseDiscovery(progress: number) {
			discoveryLid.rotation.x = -progress * 1.24;
		},
		update(time: number) {
			for (const entry of flames) {
				const heat = entry.visual?.update(time).heat ?? 0;
				if (entry.light)
					entry.light.intensity = entry.intensity * (1 + heat * 0.14);
				if (entry.halo) entry.halo.opacity = 0.23 + heat * 0.045;
				if (entry === hearthFire) {
					embers.emissiveIntensity = 0.78 + heat * 0.22;
					poolMaterial.opacity = 0.29 + heat * 0.08;
				}
			}
		},
		dispose() {
			root.removeFromParent();
			for (const resource of resources) resource.dispose();
		},
	};
}
