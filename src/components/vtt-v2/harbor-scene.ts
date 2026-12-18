import * as THREE from "three";
import { HARBOR_WIDTH, type HarborLayout } from "./harbor-layout";
import { glowTexture, masonryTexture, waterMaterial } from "./harbor-materials";

const stoneColor = "hsl(216, 14%, 49%)";
const windowColor = "hsl(35, 100%, 61%)";

type ShoreVertex = readonly [number, number, number];

function terrainStrip(rows: readonly (readonly [ShoreVertex, ShoreVertex])[]) {
	const position = rows.flat(2);
	const uv = rows.flatMap((row) =>
		row.flatMap(([x, y, z]) => [x / 18 + y / 4, z / 37]),
	);
	const indices = rows.slice(1).flatMap((_, row) => {
		const start = row * 2;
		return [start, start + 2, start + 1, start + 1, start + 2, start + 3];
	});
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(position, 3),
	);
	geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

export function createHarborScene(layout: HarborLayout) {
	const scene = new THREE.Scene();
	const background = new THREE.Color("hsl(220, 33%, 9%)");
	scene.background = background;
	scene.fog = new THREE.Fog(background, 48, 88);

	const streetMap = masonryTexture("street");
	streetMap.repeat.set(3, 6);
	const wallMap = masonryTexture("wall");
	const roofMap = masonryTexture("roof");
	const woodMap = masonryTexture("wood");
	const halo = glowTexture();
	const water = waterMaterial();
	const material = (color: string, map?: THREE.Texture) =>
		new THREE.MeshStandardMaterial({ color, map, roughness: 0.92 });
	const masonry = material("hsl(214, 22%, 68%)", wallMap);
	const paving = material("hsl(215, 18%, 66%)", streetMap);
	const grayStone = material(stoneColor);
	const walkway = material("hsl(34, 21%, 73%)", streetMap);
	const leaves = material("hsl(126, 24%, 31%)");
	const leafGeometry = new THREE.IcosahedronGeometry(1, 1);
	const lintel = material("hsl(34, 12%, 51%)");
	const timber = material("hsl(26, 37%, 40%)", woodMap);
	const planks = material("hsl(29, 33%, 52%)", woodMap);
	const roof = material("hsl(220, 29%, 72%)", roofMap);
	const greenRoof = material("hsl(174, 22%, 63%)", roofMap);
	const darkMetal = material("hsl(220, 25%, 16%)");
	const plaster = [
		material("hsl(35, 21%, 53%)"),
		material("hsl(38, 15%, 63%)", wallMap),
		material("hsl(25, 20%, 49%)"),
	];
	const fabric = [material("hsl(17, 43%, 40%)"), material("hsl(39, 49%, 65%)")];
	const glass = new THREE.MeshBasicMaterial({ color: windowColor });
	const glow = new THREE.SpriteMaterial({
		map: halo,
		depthWrite: false,
		transparent: true,
		blending: THREE.AdditiveBlending,
	});
	const geometry = new THREE.BoxGeometry();
	const pole = new THREE.CylinderGeometry(1, 1.12, 1, 8);
	const boatShape = new THREE.Shape();
	boatShape.moveTo(0, -1.65);
	boatShape.quadraticCurveTo(1.2, -0.64, 0.56, 1.1);
	boatShape.quadraticCurveTo(0, 1.54, -0.56, 1.1);
	boatShape.quadraticCurveTo(-1.2, -0.64, 0, -1.65);
	const hull = new THREE.ExtrudeGeometry(boatShape, {
		depth: 0.16,
		bevelEnabled: true,
		bevelSize: 0.07,
		bevelThickness: 0.06,
		bevelSegments: 1,
		curveSegments: 7,
	});
	hull.rotateX(-Math.PI / 2);

	function box(
		parent: THREE.Object3D,
		skin: THREE.Material,
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		d: number,
	) {
		const mesh = new THREE.Mesh(geometry, skin);
		mesh.position.set(x, y, z);
		mesh.scale.set(w, h, d);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		parent.add(mesh);
		return mesh;
	}

	function post(
		x: number,
		y: number,
		z: number,
		radius: number,
		height: number,
	) {
		const mesh = new THREE.Mesh(pole, timber);
		mesh.position.set(x, y, z);
		mesh.scale.set(radius, height, radius);
		mesh.castShadow = true;
		scene.add(mesh);
	}

	function planter(x: number, z: number) {
		box(scene, lintel, x, 0.15, z, 0.64, 0.3, 0.66);
		const shrub = new THREE.Mesh(leafGeometry, leaves);
		shrub.position.set(x, 0.48, z);
		shrub.scale.set(0.47, 0.48, 0.47);
		shrub.castShadow = true;
		scene.add(shrub);
	}

	function barrel(x: number, z: number) {
		const barrelBody = new THREE.Mesh(pole, planks);
		barrelBody.position.set(x, 0.26, z);
		barrelBody.scale.set(0.26, 0.48, 0.26);
		barrelBody.castShadow = true;
		scene.add(barrelBody);
		for (const y of [0.11, 0.43]) {
			const band = new THREE.Mesh(pole, darkMetal);
			band.position.set(x, y, z);
			band.scale.set(0.275, 0.045, 0.275);
			scene.add(band);
		}
	}

	function lantern(x: number, z: number) {
		post(x, 1.01, z, 0.061, 1.96);
		box(scene, glass, x, 2, z, 0.17, 0.27, 0.17);
		box(scene, darkMetal, x, 2.17, z, 0.27, 0.075, 0.27);
		const flare = new THREE.Sprite(glow);
		flare.position.set(x, 2, z);
		flare.scale.set(3.6, 3.6, 1);
		scene.add(flare);
		const light = new THREE.PointLight(windowColor, 13, 6.5, 2);
		light.position.set(x, 1.87, z);
		scene.add(light);
		return light;
	}

	const moon = new THREE.DirectionalLight("hsl(215, 72%, 78%)", 2);
	moon.position.set(-14, 22, -8);
	moon.castShadow = true;
	moon.shadow.mapSize.set(1024, 1024);
	moon.shadow.camera.left = moon.shadow.camera.bottom = -25;
	moon.shadow.camera.right = moon.shadow.camera.top = 25;
	moon.shadow.camera.far = 62;
	moon.shadow.normalBias = 0.035;
	scene.add(
		moon,
		new THREE.HemisphereLight("hsl(214, 79%, 74%)", "hsl(28, 23%, 36%)", 1.75),
	);

	const { channel } = layout;
	const canal = new THREE.Mesh(
		terrainStrip(
			channel.map(({ left, right, z }) => [
				[left - 0.04, -0.61, z],
				[right + 0.04, -0.61, z],
			]),
		),
		water,
	);
	scene.add(canal);

	const { left, right, z, depth, center } = layout.bridge;
	for (const side of [-1, 1]) {
		const outer = (side * HARBOR_WIDTH) / 2;
		const edgeOf = (row: (typeof channel)[number]) =>
			side === -1 ? row.left : row.right;
		const quays = channel.map((row) => ({ x: edgeOf(row), z: row.z }));
		const ground = new THREE.Mesh(
			terrainStrip(
				quays.map(({ x, z }) =>
					side === -1
						? [
								[outer, -0.035, z],
								[x, -0.035, z],
							]
						: [
								[x, -0.035, z],
								[outer, -0.035, z],
							],
				),
			),
			paving,
		);
		ground.receiveShadow = true;
		scene.add(ground);
		const pavingRibbon = new THREE.Mesh(
			terrainStrip(
				quays.map(({ x, z }) =>
					side === -1
						? [
								[x - 1.36, -0.026, z],
								[x - 0.2, -0.026, z],
							]
						: [
								[x + 0.2, -0.026, z],
								[x + 1.36, -0.026, z],
							],
				),
			),
			walkway,
		);
		pavingRibbon.receiveShadow = true;
		scene.add(pavingRibbon);

		const quay = new THREE.Mesh(
			terrainStrip(
				quays.map(({ x, z }) =>
					side === -1
						? [
								[x, -0.035, z],
								[x, -0.83, z],
							]
						: [
								[x, -0.83, z],
								[x, -0.035, z],
							],
				),
			),
			masonry,
		);
		quay.receiveShadow = true;
		scene.add(quay);

		for (let index = 1; index < quays.length; index++) {
			const a = quays[index - 1];
			const b = quays[index];
			const stone = box(
				scene,
				lintel,
				(a.x + b.x) / 2 + side * 0.09,
				0.015,
				(a.z + b.z) / 2,
				0.4,
				0.13,
				Math.hypot(b.x - a.x, b.z - a.z) - 0.02,
			);
			stone.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
		}
		for (const boat of layout.boats.filter(({ x, z }) => {
			const row = channel[Math.round((z - channel[0].z) * 2)];
			return Math.sign(x - (row.left + row.right) / 2) === side;
		})) {
			const dockZ = boat.z + 0.74;
			const edge = edgeOf(channel[Math.round((dockZ - channel[0].z) * 2)]);
			post(edge - side * 0.24, -0.19, dockZ, 0.17, 1.15);
			for (let step = 0; step < 3; step++) {
				box(
					scene,
					masonry,
					edge + side * (0.06 - step * 0.22),
					-0.13 - step * 0.14,
					dockZ,
					0.3,
					0.14,
					0.94,
				);
			}
		}
	}

	const span = right - left;
	const bridgeMidpoint = (left + right) / 2;
	box(scene, masonry, bridgeMidpoint, -0.08, z, span, 0.56, depth);
	for (let x = left + 0.25; x < right - 0.23; x += 0.45) {
		for (let row = 0; row < 8; row++) {
			const skin = (Math.round(x * 10) + row) % 4 === 0 ? lintel : grayStone;
			box(scene, skin, x, 0.224, z + (row - 3.5) * 0.47, 0.439, 0.05, 0.456);
		}
	}
	for (const side of [-1, 1]) {
		const rail = z + side * (depth / 2 - 0.19);
		box(scene, masonry, bridgeMidpoint, 0.4, rail, span, 0.37, 0.33);
		box(scene, lintel, bridgeMidpoint, 0.63, rail, span, 0.13, 0.41);
		for (const x of [
			left + 0.23,
			(left + center) / 2,
			center,
			(right + center) / 2,
			right - 0.23,
		]) {
			box(scene, grayStone, x, 0.57, rail, 0.52, 0.77, 0.53);
			box(scene, lintel, x, 0.99, rail, 0.64, 0.13, 0.64);
		}
	}

	const lights: THREE.PointLight[] = [];
	for (const house of layout.houses) {
		const { x, z, width, depth, height, side, facade } = house;
		const front = x - (side * width) / 2;
		box(scene, masonry, x, height / 2, z, width, height, depth);
		box(
			scene,
			plaster[facade],
			front,
			height * 0.7,
			z,
			0.09,
			height * 0.55,
			depth,
		);
		for (const offset of [-depth * 0.46, 0, depth * 0.46]) {
			box(
				scene,
				timber,
				front - side * 0.07,
				height * 0.66,
				z + offset,
				0.15,
				height * 0.67,
				0.13,
			);
		}
		for (const y of [height * 0.4, height * 0.97]) {
			box(scene, timber, front - side * 0.09, y, z, 0.18, 0.14, depth);
		}
		const roofRise = 1.27;
		const overhang = width / 2 + 0.4;
		const pitch = Math.atan2(roofRise, overhang);
		const length = Math.hypot(overhang, roofRise);
		for (const slope of [-1, 1]) {
			const panel = box(
				scene,
				facade === 2 ? greenRoof : roof,
				x + (slope * overhang) / 2,
				height + roofRise / 2,
				z,
				length,
				0.15,
				depth + 0.55,
			);
			panel.rotation.z = -slope * pitch;
		}
		const gableShape = new THREE.Shape();
		gableShape.moveTo(-overhang, 0);
		gableShape.lineTo(0, roofRise);
		gableShape.lineTo(overhang, 0);
		gableShape.closePath();
		const gable = new THREE.Mesh(
			new THREE.ExtrudeGeometry(gableShape, { depth, bevelEnabled: false }),
			plaster[facade],
		);
		gable.position.set(x, height - 0.02, z - depth / 2);
		gable.castShadow = true;
		gable.receiveShadow = true;
		scene.add(gable);
		box(scene, lintel, x, height + roofRise, z, 0.16, 0.15, depth + 0.55);
		box(
			scene,
			masonry,
			x + 0.76,
			height + 1.18,
			z + depth * 0.32,
			0.55,
			1.48,
			0.58,
		);
		box(
			scene,
			darkMetal,
			x + 0.76,
			height + 1.95,
			z + depth * 0.32,
			0.7,
			0.16,
			0.67,
		);
		box(scene, timber, front - side * 0.12, 0.68, z, 0.17, 1.36, 0.71);
		box(scene, lintel, front - side * 0.25, 0.07, z, 0.48, 0.12, 0.93);
		for (const offset of [-depth * 0.24, depth * 0.24]) {
			const windowX = front - side * 0.14;
			const windowY = height * 0.7;
			const windowZ = z + offset;
			box(scene, glass, windowX, windowY, windowZ, 0.1, 0.49, 0.45);
			box(
				scene,
				timber,
				windowX - side * 0.06,
				windowY,
				windowZ,
				0.07,
				0.51,
				0.06,
			);
			box(
				scene,
				timber,
				windowX - side * 0.06,
				windowY,
				windowZ,
				0.07,
				0.06,
				0.49,
			);
			box(scene, lintel, windowX, windowY - 0.29, windowZ, 0.3, 0.09, 0.58);
		}
		if (facade === 1) {
			for (let index = 0; index < 7; index++) {
				const awning = box(
					scene,
					fabric[index % 2],
					front - side * 0.67,
					1.98,
					z - 0.82 + index * 0.25,
					1.27,
					0.07,
					0.25,
				);
				awning.rotation.z = side * 0.17;
			}
			box(scene, planks, front - side * 0.63, 0.42, z, 0.78, 0.84, 1.38);
		}
		box(
			scene,
			planks,
			front - side * 0.43,
			0.24,
			z + depth * 0.4,
			0.45,
			0.48,
			0.47,
		);
		planter(front - side * 0.28, z - depth * 0.44);
		barrel(front - side * 0.62, z + depth * 0.29);
		barrel(front - side * 0.37, z + depth * 0.62);
		lights.push(lantern(front - side * 1.13, z + depth * 0.38));
	}
	for (const side of [-1, 1]) {
		lights.push(lantern((side === -1 ? left : right) + side * 0.54, z - 1.53));
	}

	const boats = layout.boats.map(({ x, z, rotation }) => {
		const boat = new THREE.Group();
		const base = new THREE.Mesh(hull, timber);
		base.castShadow = true;
		boat.add(base);
		for (const offset of [-0.54, 0.06, 0.64]) {
			box(boat, planks, 0, 0.22, offset, 0.93, 0.095, 0.19);
		}
		box(boat, planks, 0, 0.22, -0.93, 0.49, 0.27, 0.39);
		boat.position.set(x, -0.55, z);
		boat.rotation.y = rotation;
		scene.add(boat);
		return boat;
	});

	// As fachadas, pedras e postes quadrados são estáticos e compartilham a mesma geometria.
	const blocksByMaterial = new Map<THREE.Material, THREE.Mesh[]>();
	for (const object of scene.children) {
		if (
			!(object instanceof THREE.Mesh) ||
			object.geometry !== geometry ||
			Array.isArray(object.material)
		)
			continue;
		const blocks = blocksByMaterial.get(object.material) ?? [];
		blocks.push(object);
		blocksByMaterial.set(object.material, blocks);
	}
	for (const [skin, blocks] of blocksByMaterial) {
		const batch = new THREE.InstancedMesh(geometry, skin, blocks.length);
		batch.castShadow = true;
		batch.receiveShadow = true;
		blocks.forEach((block, index) => {
			block.updateMatrix();
			batch.setMatrixAt(index, block.matrix);
		});
		scene.remove(...blocks);
		scene.add(batch);
	}

	function animate(seconds: number) {
		water.uniforms.elapsed.value = seconds;
		lights.forEach((light, index) => {
			light.intensity =
				13 +
				Math.sin(seconds * 4 + index * 1.6) * 0.62 +
				Math.sin(seconds * 7.3 + index) * 0.31;
		});
		boats.forEach((boat, index) => {
			boat.position.y = -0.55 + Math.sin(seconds * 1.3 + index) * 0.045;
			boat.rotation.z = Math.sin(seconds * 1.05 + index) * 0.022;
		});
	}

	function dispose() {
		const geometries = new Set<THREE.BufferGeometry>([leafGeometry]);
		scene.traverse((object) => {
			if (object instanceof THREE.Mesh) geometries.add(object.geometry);
			if (object instanceof THREE.InstancedMesh) object.dispose();
		});
		geometries.forEach((item) => {
			item.dispose();
		});
		[
			masonry,
			paving,
			walkway,
			grayStone,
			leaves,
			lintel,
			timber,
			planks,
			roof,
			greenRoof,
			darkMetal,
			glass,
			glow,
			water,
			...plaster,
			...fabric,
		].forEach((item) => {
			item.dispose();
		});
		[streetMap, wallMap, roofMap, woodMap, halo].forEach((item) => {
			item.dispose();
		});
		moon.shadow.dispose();
		scene.clear();
	}

	return { scene, animate, dispose };
}
