import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type {
	StudioFurniture,
	StudioFurnitureKind,
} from "@/lib/vtt/studio-furniture";
import type { WallPoint } from "@/lib/vtt/walls";
import {
	studioContactShadow,
	studioInteriorGrain,
} from "./studio-interior-textures";

type Form = "slab" | "drum" | "rock";
type Finish =
	| "stone"
	| "carved"
	| "oak"
	| "wood"
	| "iron"
	| "brass"
	| "cloth"
	| "linen"
	| "moss"
	| "blue-stone"
	| "marble";
type Part = {
	form: Form;
	finish: Finish;
	at: readonly [number, number, number];
	size: readonly [number, number, number];
	roll: number;
};

function piece(
	finish: Finish,
	x: number,
	y: number,
	z: number,
	width: number,
	height: number,
	depth: number,
	form: Form = "slab",
	roll = 0,
): Part {
	return { form, finish, at: [x, y, z], size: [width, height, depth], roll };
}

const palette: Record<Finish, string> = {
	stone: "hsl(32, 12%, 36%)",
	carved: "hsl(37, 14%, 53%)",
	oak: "hsl(28, 33%, 30%)",
	wood: "hsl(27, 38%, 21%)",
	iron: "hsl(218, 12%, 32%)",
	brass: "hsl(38, 48%, 50%)",
	cloth: "hsl(354, 49%, 32%)",
	linen: "hsl(40, 29%, 75%)",
	moss: "hsl(67, 26%, 30%)",
	"blue-stone": "hsl(196, 36%, 29%)",
	marble: "hsl(43, 19%, 69%)",
};

const barrel = (x: number, z: number, size: number) => [
	piece("oak", x, size * 0.38, z, size, size * 0.76, size, "drum"),
	piece(
		"wood",
		x,
		size * 0.78,
		z,
		size * 0.89,
		size * 0.05,
		size * 0.89,
		"drum",
	),
	...[0.18, 0.59].map((y) =>
		piece(
			"iron",
			x,
			size * y,
			z,
			size * 1.03,
			size * 0.06,
			size * 1.03,
			"drum",
		),
	),
];

const models: Record<Exclude<StudioFurnitureKind, "boat">, Part[]> = {
	bookcase: [
		piece("wood", 0, 0.477, -0.146, 0.91, 0.87, 0.064),
		...[-0.449, 0.449].map((x) => piece("oak", x, 0.455, 0, 0.079, 0.91, 0.35)),
		piece("oak", 0, 0.052, 0, 0.99, 0.104, 0.37),
		piece("oak", 0, 0.908, 0, 0.99, 0.078, 0.37),
		...[0.18, 0.403, 0.627].flatMap((y, row) => [
			piece("oak", 0, y, 0, 0.89, 0.044, 0.34),
			...([-0.35, -0.252, -0.12, 0.045, 0.17, 0.31, 0.37] as const).map(
				(x, i) => {
					const finishes = [
						"cloth",
						"blue-stone",
						"moss",
						"wood",
						"linen",
					] as const;
					const height = 0.105 + ((i + row * 2) % 4) * 0.019;
					const width = i > 4 ? 0.042 : 0.064;
					return piece(
						finishes[(i + row * 3) % finishes.length],
						x,
						y + 0.022 + height / 2,
						0.018,
						width,
						height,
						0.197,
					);
				},
			),
		]),
	],
	anvil: [
		piece("wood", 0, 0.12, 0, 0.72, 0.24, 0.64, "drum"),
		piece("iron", 0, 0.27, 0, 0.48, 0.06, 0.4),
		piece("iron", -0.032, 0.367, 0, 0.31, 0.174, 0.28),
		piece("iron", -0.08, 0.492, 0, 0.56, 0.115, 0.34),
		piece("iron", 0.301, 0.48, 0, 0.3, 0.143, 0.235, "rock", -0.14),
	],
	"blacksmith-forge": [
		piece("stone", 0, 0.061, 0, 0.99, 0.122, 0.84),
		piece("stone", 0, 0.178, -0.034, 0.88, 0.134, 0.69),
		piece("iron", 0, 0.248, 0.048, 0.68, 0.035, 0.49),
		piece("carved", 0, 0.295, 0.306, 0.78, 0.106, 0.105),
		piece("stone", 0, 0.382, -0.311, 0.85, 0.41, 0.148),
		...[-0.394, 0.394].map((x) =>
			piece("carved", x, 0.41, -0.059, 0.131, 0.324, 0.58),
		),
		piece("iron", 0, 0.604, -0.123, 0.89, 0.108, 0.611),
		piece("stone", 0, 0.725, -0.241, 0.41, 0.196, 0.282),
		piece("carved", 0, 0.85, -0.241, 0.477, 0.062, 0.342),
		...[-0.231, -0.076, 0.065, 0.229].map((x, index) =>
			piece(
				"iron",
				x,
				0.277,
				index % 2 === 0 ? 0.018 : 0.141,
				0.145,
				0.096,
				0.143,
				"rock",
				index,
			),
		),
	],
	pew: [
		piece("oak", 0, 0.173, 0, 0.94, 0.054, 0.253),
		piece("oak", 0, 0.257, 0.113, 0.91, 0.13, 0.052),
		piece("wood", 0, 0.331, 0.118, 0.95, 0.036, 0.067),
		...[-0.425, 0.425].flatMap((x) => [
			piece("wood", x, 0.17, 0, 0.082, 0.31, 0.3),
			piece("oak", x, 0.033, 0, 0.105, 0.067, 0.33),
		]),
	],
	"holy-basin": [
		piece("marble", 0, 0.045, 0, 0.5, 0.09, 0.5, "drum"),
		piece("stone", 0, 0.22, 0, 0.27, 0.28, 0.27, "drum"),
		piece("marble", 0, 0.388, 0, 0.67, 0.16, 0.67, "drum"),
		piece("blue-stone", 0, 0.47, 0, 0.52, 0.008, 0.52, "drum"),
	],
	"marble-shrine": [
		...[
			[0.99, 0.86, 0.035],
			[0.87, 0.72, 0.105],
			[0.74, 0.59, 0.175],
		].map(([width, depth, y]) => piece("marble", 0, y, 0, width, 0.07, depth)),
		piece("stone", 0, 0.405, -0.207, 0.53, 0.41, 0.13),
		piece("marble", 0, 0.63, -0.212, 0.66, 0.085, 0.22),
		piece("marble", 0, 0.38, 0.07, 0.61, 0.075, 0.31),
		piece("cloth", 0, 0.424, 0.081, 0.148, 0.012, 0.29),
		piece("cloth", 0, 0.347, 0.234, 0.148, 0.14, 0.012),
		...[-0.235, 0.235].flatMap((x) => [
			piece("marble", x, 0.316, 0.066, 0.1, 0.19, 0.13),
			piece("brass", x, 0.452, 0.055, 0.05, 0.056, 0.05, "drum"),
		]),
	],
	altar: [
		piece("stone", 0, 0.045, 0, 0.98, 0.09, 0.64),
		piece("stone", 0, 0.235, 0, 0.71, 0.3, 0.44),
		piece("carved", 0, 0.415, 0, 0.97, 0.13, 0.62),
		piece("cloth", 0, 0.486, -0.082, 0.22, 0.014, 0.45),
		piece("cloth", 0, 0.35, -0.313, 0.22, 0.27, 0.02),
		piece("brass", 0.26, 0.515, -0.12, 0.07, 0.08, 0.07, "drum"),
	],
	"stone-stair": [
		...Array.from({ length: 6 }, (_, index) => {
			const rise = (6 - index) * 0.056;
			return piece(
				"carved",
				0,
				rise / 2,
				(index - 2.5) * 0.158,
				0.43,
				rise,
				0.163,
			);
		}),
		...[-0.25, 0.25].flatMap((x) =>
			Array.from({ length: 6 }, (_, index) => {
				const rise = (7 - index) * 0.056;
				return piece(
					"stone",
					x,
					rise / 2,
					(index - 2.5) * 0.158,
					0.085,
					rise,
					0.157,
				);
			}),
		),
	],
	sarcophagus: [
		piece("stone", 0, 0.06, 0, 0.52, 0.12, 1),
		piece("stone", 0, 0.201, 0, 0.46, 0.18, 0.91),
		piece("carved", 0, 0.33, 0, 0.5, 0.1, 0.965),
		piece("stone", 0, 0.402, 0.07, 0.21, 0.065, 0.52),
		piece("carved", 0, 0.414, -0.253, 0.16, 0.077, 0.15, "drum"),
	],
	pillar: [
		piece("stone", 0, 0.055, 0, 0.79, 0.11, 0.79),
		piece("carved", 0, 0.13, 0, 0.66, 0.075, 0.66, "drum"),
		piece("stone", 0, 0.342, 0, 0.48, 0.37, 0.48, "drum"),
		piece("carved", -0.035, 0.558, 0.018, 0.48, 0.19, 0.48, "rock", -0.22),
		piece("stone", 0.33, 0.07, -0.35, 0.22, 0.14, 0.21, "rock"),
	],
	chest: [
		piece("wood", 0, 0.04, 0, 0.96, 0.08, 0.61),
		...[-1, 1].flatMap((side) => [
			piece("oak", 0, 0.198, side * 0.276, 0.96, 0.25, 0.06),
			piece("wood", side * 0.442, 0.198, 0, 0.076, 0.25, 0.51),
		]),
		...[-0.31, 0.31].flatMap((x) => [
			piece("iron", x, 0.165, 0.312, 0.06, 0.33, 0.019),
			piece("iron", x, 0.165, -0.312, 0.06, 0.33, 0.019),
		]),
		piece("brass", 0, 0.258, 0.328, 0.14, 0.095, 0.031),
		piece("wood", 0, 0.249, 0.35, 0.033, 0.043, 0.016),
	],
	barrels: [
		...barrel(-0.21, 0.04, 0.5),
		...barrel(0.246, -0.19, 0.43),
		piece("wood", 0.29, 0.135, 0.24, 0.36, 0.27, 0.35),
		piece("oak", 0.29, 0.278, 0.24, 0.38, 0.045, 0.37),
	],
	rocks: [
		piece("stone", -0.18, 0.22, 0.07, 0.63, 0.43, 0.57, "rock", -0.13),
		piece("moss", -0.22, 0.36, 0.06, 0.39, 0.17, 0.35, "rock"),
		piece("carved", 0.24, 0.13, -0.13, 0.38, 0.24, 0.33, "rock", 0.22),
		piece("stone", 0.3, 0.085, 0.24, 0.29, 0.17, 0.22, "rock"),
	],
	"weapon-rack": [
		...[-0.43, 0.43].flatMap((x) => [
			piece("wood", x, 0.04, 0, 0.12, 0.08, 0.43),
			piece("wood", x, 0.31, 0, 0.08, 0.62, 0.09),
		]),
		piece("oak", 0, 0.52, 0, 0.9, 0.105, 0.088),
		piece("oak", 0, 0.121, 0.04, 0.89, 0.14, 0.2),
		...[-0.25, 0, 0.25].flatMap((x, i) => [
			piece("iron", x, 0.29, 0.075, 0.039, 0.43, 0.022, "slab", (i - 1) * 0.14),
			piece("brass", x - (i - 1) * 0.032, 0.514, 0.08, 0.12, 0.035, 0.035),
			piece("wood", x - (i - 1) * 0.037, 0.566, 0.08, 0.035, 0.11, 0.04),
		]),
	],
	rug: [
		piece("cloth", 0, 0.011, 0, 0.5, 0.022, 1),
		...[-0.221, 0.221].map((x) =>
			piece("brass", x, 0.026, 0, 0.012, 0.007, 0.935),
		),
		...[-0.463, 0.463].map((z) =>
			piece("brass", 0, 0.026, z, 0.446, 0.007, 0.012),
		),
		...[-0.24, 0, 0.24].map((z) =>
			piece("linen", 0, 0.026, z, 0.095, 0.008, 0.095),
		),
	],
	table: [
		piece("wood", 0, 0.24, 0, 0.115, 0.46, 0.115, "drum"),
		piece("wood", 0, 0.045, 0, 0.42, 0.09, 0.42, "drum"),
		piece("oak", 0, 0.49, 0, 0.71, 0.09, 0.71, "drum"),
		...[-0.39, 0.39].flatMap((x) => [
			piece("wood", x, 0.114, 0, 0.09, 0.23, 0.09, "drum"),
			piece("oak", x, 0.249, 0, 0.22, 0.055, 0.22, "drum"),
		]),
		...[-0.14, 0.14].map((x) =>
			piece("linen", x, 0.548, 0.05, 0.105, 0.015, 0.105, "drum"),
		),
		piece("brass", 0, 0.575, -0.12, 0.069, 0.067, 0.069, "drum"),
	],
	bed: [
		piece("wood", 0, 0.173, 0, 0.59, 0.18, 0.96),
		piece("oak", 0, 0.32, -0.45, 0.63, 0.48, 0.095),
		piece("linen", 0, 0.28, 0.01, 0.55, 0.099, 0.86),
		piece("linen", 0, 0.365, -0.29, 0.37, 0.095, 0.18),
		piece("cloth", 0, 0.336, 0.13, 0.57, 0.048, 0.57),
		piece("cloth", 0, 0.273, 0.414, 0.58, 0.15, 0.037),
	],
	hearth: [
		piece("stone", 0, 0.059, 0.05, 0.97, 0.118, 0.67),
		piece("stone", 0, 0.377, -0.245, 0.84, 0.65, 0.15),
		...[-0.34, 0.34].map((x) =>
			piece("carved", x, 0.308, -0.04, 0.17, 0.49, 0.39),
		),
		piece("carved", 0, 0.57, -0.075, 0.94, 0.13, 0.49),
		piece("oak", 0, 0.666, -0.071, 0.99, 0.065, 0.52),
		piece("iron", 0, 0.144, 0.054, 0.49, 0.048, 0.3),
		...[-0.13, 0, 0.13].map((x) =>
			piece("wood", x, 0.173, 0.065, 0.09, 0.072, 0.31),
		),
	],
	workbench: [
		...[-0.37, 0.37].flatMap((x) =>
			[-0.2, 0.2].map((z) => piece("wood", x, 0.185, z, 0.105, 0.37, 0.115)),
		),
		piece("oak", 0, 0.397, 0, 0.99, 0.09, 0.57),
		piece("wood", 0, 0.164, 0.2, 0.76, 0.08, 0.09),
		piece("iron", -0.24, 0.461, 0.085, 0.19, 0.05, 0.065),
		piece("wood", -0.31, 0.459, 0, 0.045, 0.034, 0.21),
		piece("cloth", 0.23, 0.453, -0.06, 0.22, 0.023, 0.29),
	],
};

// Lid coordinates share the chest's local axes. The hinge sits along its back edge.
const chestHinge = new THREE.Matrix4().makeTranslation(0, 0.32, -0.3);
const inverseHinge = chestHinge.clone().invert();
const chestLid = [
	piece("oak", 0, 0.36, 0, 0.99, 0.107, 0.63),
	piece("oak", 0, 0.435, 0, 0.93, 0.078, 0.49),
	...[-0.31, 0.31].map((x) => piece("iron", x, 0.463, 0, 0.06, 0.045, 0.49)),
	piece("brass", 0, 0.35, 0.327, 0.12, 0.08, 0.028),
];

type FurnitureBatch = {
	geometry: THREE.BufferGeometry;
	material: THREE.Material;
	instances: { matrix: THREE.Matrix4; finish: Finish }[];
	dynamic: boolean;
	mesh?: THREE.InstancedMesh;
};

type LidPart = { batch: FurnitureBatch; index: number; local: THREE.Matrix4 };
type Chest = {
	key: string;
	anchor: THREE.Matrix4;
	lid: LidPart[];
	progress: number;
};

function furniturePointKey({ x, y }: WallPoint) {
	return `${x.toFixed(5)},${y.toFixed(5)}`;
}

export function mountStudioFurniture(
	scene: THREE.Scene,
	items: readonly StudioFurniture[],
	project: (point: WallPoint) => THREE.Vector3,
	worldScale: number,
) {
	const staticItems = items.filter(
		(item): item is StudioFurniture & { kind: keyof typeof models } =>
			item.kind !== "boat",
	);
	const geometries = {
		slab: new RoundedBoxGeometry(1, 1, 1, 1, 0.04),
		drum: new THREE.CylinderGeometry(0.48, 0.5, 1, 12),
		rock: new THREE.DodecahedronGeometry(0.62),
	};
	const stoneGrain = studioInteriorGrain("stone");
	const woodGrain = studioInteriorGrain("wood");
	const materials = {
		stone: new THREE.MeshStandardMaterial({
			map: stoneGrain,
			bumpMap: stoneGrain,
			bumpScale: 0.035,
			roughness: 0.95,
		}),
		wood: new THREE.MeshStandardMaterial({
			map: woodGrain,
			bumpMap: woodGrain,
			bumpScale: 0.021,
			roughness: 0.83,
		}),
		soft: new THREE.MeshStandardMaterial({ roughness: 0.97 }),
		metal: new THREE.MeshStandardMaterial({ roughness: 0.46, metalness: 0.52 }),
	};
	const contact = new THREE.InstancedMesh(
		new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
		new THREE.MeshBasicMaterial({
			map: studioContactShadow("furniture"),
			color: "hsl(225, 22%, 7%)",
			opacity: 0.63,
			transparent: true,
			depthWrite: false,
			toneMapped: false,
		}),
		staticItems.length,
	);
	contact.name = "studio-furniture-contact";
	scene.add(contact);
	const batches = new Map<string, FurnitureBatch>();
	const chests: Chest[] = [];
	const movingLids = new Map<
		Chest,
		{ from: number; to: number; started: number }
	>();
	const anchor = new THREE.Object3D();
	const part = new THREE.Object3D();
	const rotation = new THREE.Matrix4();
	const world = new THREE.Matrix4();
	const scratch = new THREE.Matrix4();

	function addPart(
		{ form, finish, at, size, roll }: Part,
		dynamic: boolean,
	): LidPart {
		const material =
			finish === "iron" || finish === "brass"
				? "metal"
				: finish === "stone" || finish === "carved" || finish === "marble"
					? "stone"
					: finish === "oak" || finish === "wood"
						? "wood"
						: "soft";
		const key = `${form}-${material}-${dynamic ? "lid" : "fixed"}`;
		let batch = batches.get(key);
		if (!batch) {
			batch = {
				geometry: geometries[form],
				material: materials[material],
				instances: [],
				dynamic,
			};
			batches.set(key, batch);
		}
		part.position.set(...at);
		part.scale.set(...size);
		part.rotation.z = roll;
		part.updateMatrix();
		const index = batch.instances.length;
		batch.instances.push({
			matrix: new THREE.Matrix4().multiplyMatrices(anchor.matrix, part.matrix),
			finish,
		});
		return { batch, index, local: dynamic ? part.matrix.clone() : part.matrix };
	}

	for (const [index, item] of staticItems.entries()) {
		anchor.position.copy(project(item.point));
		anchor.rotation.y = -THREE.MathUtils.degToRad(item.angle);
		anchor.scale.setScalar(item.size * worldScale);
		anchor.updateMatrix();
		const footprint = item.size * worldScale;
		part.position.copy(anchor.position).setY(0.017);
		part.rotation.set(0, anchor.rotation.y, 0);
		part.scale.set(
			footprint * (item.kind === "sarcophagus" ? 0.85 : 1.28),
			1,
			footprint * (item.kind === "sarcophagus" ? 1.34 : 1.02),
		);
		part.updateMatrix();
		contact.setMatrixAt(index, part.matrix);
		part.rotation.y = 0;
		for (const shape of models[item.kind]) addPart(shape, false);
		if (item.kind === "chest") {
			chests.push({
				key: furniturePointKey(item.point),
				anchor: anchor.matrix.clone(),
				lid: chestLid.map((shape) => addPart(shape, true)),
				progress: 0,
			});
		}
	}

	for (const batch of batches.values()) {
		const { geometry, material, instances, dynamic } = batch;
		const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
		const color = new THREE.Color();
		instances.forEach(({ matrix, finish }, index) => {
			mesh.setMatrixAt(index, matrix);
			mesh.setColorAt(index, color.set(palette[finish]));
		});
		mesh.castShadow = mesh.receiveShadow = true;
		if (dynamic) {
			mesh.name = "studio-chest-lids";
			mesh.frustumCulled = false;
			mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		}
		scene.add(mesh);
		batch.mesh = mesh;
	}

	function pose(chest: Chest, progress: number) {
		chest.progress = progress;
		rotation.makeRotationX(-Math.PI * 0.55 * progress);
		world
			.copy(chest.anchor)
			.multiply(chestHinge)
			.multiply(rotation)
			.multiply(inverseHinge);
		for (const { batch, index, local } of chest.lid) {
			if (!batch.mesh) continue;
			batch.mesh.setMatrixAt(index, scratch.multiplyMatrices(world, local));
			batch.mesh.instanceMatrix.needsUpdate = true;
		}
	}

	return {
		setOpenChests(
			points: readonly WallPoint[],
			time: number,
			animate: boolean,
		) {
			const open = new Set(points.map(furniturePointKey));
			let moved = false;
			for (const chest of chests) {
				const target = open.has(chest.key) ? 1 : 0;
				if ((movingLids.get(chest)?.to ?? chest.progress) === target) continue;
				if (animate)
					movingLids.set(chest, {
						from: chest.progress,
						to: target,
						started: time,
					});
				else {
					movingLids.delete(chest);
					pose(chest, target);
					moved = true;
				}
			}
			return moved;
		},
		tick(time: number) {
			if (!movingLids.size) return false;
			for (const [chest, { from, to, started }] of movingLids) {
				const progress = THREE.MathUtils.clamp((time - started) / 190, 0, 1);
				pose(
					chest,
					THREE.MathUtils.lerp(
						from,
						to,
						THREE.MathUtils.smoothstep(progress, 0, 1),
					),
				);
				if (progress === 1) movingLids.delete(chest);
			}
			return true;
		},
		get animating() {
			return movingLids.size > 0;
		},
		dispose() {
			contact.removeFromParent();
			contact.geometry.dispose();
			contact.material.map?.dispose();
			contact.material.dispose();
			contact.dispose();
			stoneGrain.dispose();
			woodGrain.dispose();
			for (const { mesh } of batches.values()) {
				mesh?.removeFromParent();
				mesh?.dispose();
			}
			for (const resource of [
				...Object.values(geometries),
				...Object.values(materials),
			]) {
				resource.dispose();
			}
		},
	};
}
