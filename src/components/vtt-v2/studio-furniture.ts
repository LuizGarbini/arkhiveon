import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type {
	StudioFurniture,
	StudioFurnitureKind,
} from "@/lib/vtt/studio-furniture";
import type { WallPoint } from "@/lib/vtt/walls";

type Form = "slab" | "drum" | "rock";
type Finish =
	| "stone"
	| "carved"
	| "oak"
	| "wood"
	| "iron"
	| "brass"
	| "cloth"
	| "moss";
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
	moss: "hsl(67, 26%, 30%)",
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

const models: Record<StudioFurnitureKind, Part[]> = {
	altar: [
		piece("stone", 0, 0.045, 0, 0.98, 0.09, 0.64),
		piece("stone", 0, 0.235, 0, 0.71, 0.3, 0.44),
		piece("carved", 0, 0.415, 0, 0.97, 0.13, 0.62),
		piece("cloth", 0, 0.486, -0.082, 0.22, 0.014, 0.45),
		piece("cloth", 0, 0.35, -0.313, 0.22, 0.27, 0.02),
		piece("brass", 0.26, 0.515, -0.12, 0.07, 0.08, 0.07, "drum"),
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
		piece("wood", 0, 0.164, 0, 0.96, 0.32, 0.61),
		piece("oak", 0, 0.34, 0, 0.99, 0.14, 0.63),
		piece("oak", 0, 0.43, 0, 0.93, 0.088, 0.49),
		...[-0.31, 0.31].flatMap((x) => [
			piece("iron", x, 0.457, 0, 0.06, 0.055, 0.49),
			piece("iron", x, 0.205, 0.315, 0.06, 0.392, 0.03),
			piece("iron", x, 0.205, -0.315, 0.06, 0.392, 0.03),
		]),
		piece("brass", 0, 0.3, 0.328, 0.14, 0.15, 0.034),
		piece("wood", 0, 0.292, 0.35, 0.033, 0.049, 0.016),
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

export function mountStudioFurniture(
	scene: THREE.Scene,
	items: readonly StudioFurniture[],
	project: (point: WallPoint) => THREE.Vector3,
	worldScale: number,
) {
	const geometries = {
		slab: new RoundedBoxGeometry(1, 1, 1, 1, 0.04),
		drum: new THREE.CylinderGeometry(0.48, 0.5, 1, 12),
		rock: new THREE.DodecahedronGeometry(0.62),
	};
	const materials = {
		matte: new THREE.MeshStandardMaterial({ roughness: 0.91 }),
		metal: new THREE.MeshStandardMaterial({ roughness: 0.46, metalness: 0.52 }),
	};
	const batches = new Map<
		string,
		{
			geometry: THREE.BufferGeometry;
			material: THREE.Material;
			instances: { matrix: THREE.Matrix4; finish: Finish }[];
		}
	>();
	const anchor = new THREE.Object3D();
	const part = new THREE.Object3D();
	for (const item of items) {
		anchor.position.copy(project(item.point));
		anchor.rotation.y = -THREE.MathUtils.degToRad(item.angle);
		anchor.scale.setScalar(item.size * worldScale);
		anchor.updateMatrix();
		for (const { form, finish, at, size, roll } of models[item.kind]) {
			const metallic = finish === "iron" || finish === "brass";
			const key = form + (metallic ? "-metal" : "-matte");
			let batch = batches.get(key);
			if (!batch) {
				batch = {
					geometry: geometries[form],
					material: metallic ? materials.metal : materials.matte,
					instances: [],
				};
				batches.set(key, batch);
			}
			part.position.set(...at);
			part.scale.set(...size);
			part.rotation.z = roll;
			part.updateMatrix();
			batch.instances.push({
				matrix: new THREE.Matrix4().multiplyMatrices(
					anchor.matrix,
					part.matrix,
				),
				finish,
			});
		}
	}
	const meshes = [...batches.values()].map(
		({ geometry, material, instances }) => {
			const mesh = new THREE.InstancedMesh(
				geometry,
				material,
				instances.length,
			);
			const color = new THREE.Color();
			instances.forEach(({ matrix, finish }, index) => {
				mesh.setMatrixAt(index, matrix);
				mesh.setColorAt(index, color.set(palette[finish]));
			});
			mesh.castShadow = mesh.receiveShadow = true;
			scene.add(mesh);
			return mesh;
		},
	);
	return {
		dispose() {
			for (const mesh of meshes) {
				mesh.removeFromParent();
				mesh.dispose();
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
