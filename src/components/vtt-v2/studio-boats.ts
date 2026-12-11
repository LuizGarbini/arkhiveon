import * as THREE from "three";
import { STUDIO_WATER_SCALE } from "@/lib/vtt/studio-water";
import type { WallPoint } from "@/lib/vtt/walls";
import { studioInteriorGrain } from "./studio-interior-textures";
import type { StudioTableScene } from "./studio-table-model";

// Cross sections from the stern to the bow, in units of boat length.
const sections = [
	{ z: -0.49, breadth: 0.075, rail: 0.19 },
	{ z: -0.38, breadth: 0.175, rail: 0.167 },
	{ z: -0.2, breadth: 0.216, rail: 0.148 },
	{ z: 0.04, breadth: 0.23, rail: 0.142 },
	{ z: 0.25, breadth: 0.183, rail: 0.16 },
	{ z: 0.405, breadth: 0.106, rail: 0.195 },
	{ z: 0.5, breadth: 0.012, rail: 0.236 },
];

function hullGeometry() {
	const levels = [
		{ width: 0.54, height: 0.1, color: "hsl(29, 37%, 31%)" },
		{ width: 0.77, height: 0.36, color: "hsl(26, 43%, 37%)" },
		{ width: 0.91, height: 0.65, color: "hsl(28, 46%, 43%)" },
		{ width: 1, height: 1, color: "hsl(33, 46%, 49%)" },
	];
	const positions: number[] = [];
	const colors: number[] = [];
	const uvs: number[] = [];
	const color = new THREE.Color();
	// Each plank strip includes both sides and the two end panels.
	const perimeter = [
		...sections.map((section) => ({ ...section, side: -1 })),
		...sections.map((section) => ({ ...section, side: 1 })).reverse(),
	];
	const quad = [
		[0, 0],
		[1, 0],
		[1, 1],
		[0, 0],
		[1, 1],
		[0, 1],
	];
	for (let level = 0; level < levels.length - 1; level++) {
		for (let i = 0; i < perimeter.length; i++) {
			for (const [offset, band] of quad) {
				const plank = levels[level + band];
				const { breadth, rail, z, side } =
					perimeter[(i + offset) % perimeter.length];
				positions.push(
					side * breadth * plank.width,
					-0.012 + rail * plank.height,
					z,
				);
				color.set(plank.color).multiplyScalar(0.9 + ((i + level) % 3) * 0.046);
				colors.push(color.r, color.g, color.b);
				uvs.push(level * 0.18 + band * 0.085, (i + offset) / perimeter.length);
			}
		}
	}
	const hull = new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
	hull.computeVertexNormals();
	return hull;
}

function deckGeometry() {
	const outline = new THREE.Shape();
	for (const { z, breadth } of sections) {
		if (z === sections[0].z) outline.moveTo(-breadth * 0.62, -z);
		else outline.lineTo(-breadth * 0.62, -z);
	}
	for (const { z, breadth } of sections.slice().reverse())
		outline.lineTo(breadth * 0.62, -z);
	outline.closePath();
	return new THREE.ShapeGeometry(outline).rotateX(-Math.PI / 2);
}

export function mountStudioBoats(
	scene: THREE.Scene,
	table: Pick<
		StudioTableScene,
		"width" | "height" | "top" | "bottom" | "water" | "furniture"
	>,
	project: (point: WallPoint) => THREE.Vector3,
	worldScale: number,
) {
	const items = table.furniture?.filter(
		({ kind, point }) =>
			kind === "boat" && point.y >= table.top && point.y <= table.bottom,
	);
	if (!items?.length) return null;
	const woodGrain = studioInteriorGrain("wood");
	const hull = hullGeometry();
	const deck = deckGeometry();
	const board = new THREE.BoxGeometry();
	const rail = new THREE.TubeGeometry(
		new THREE.CatmullRomCurve3(
			[
				...sections.map(
					({ z, breadth, rail }) => new THREE.Vector3(-breadth, rail, z),
				),
				...sections
					.slice()
					.reverse()
					.map(({ z, breadth, rail }) => new THREE.Vector3(breadth, rail, z)),
			],
			true,
		),
		52,
		0.015,
		6,
		true,
	);
	const planks = new THREE.MeshStandardMaterial({
		map: woodGrain,
		vertexColors: true,
		side: THREE.DoubleSide,
		roughness: 0.83,
	});
	const oak = new THREE.MeshStandardMaterial({
		map: woodGrain,
		bumpMap: woodGrain,
		bumpScale: 0.013,
		color: "hsl(35, 42%, 49%)",
		roughness: 0.84,
	});
	const deckMaterial = new THREE.MeshStandardMaterial({
		map: woodGrain,
		color: "hsl(27, 42%, 33%)",
		roughness: 0.93,
	});

	const water = table.water ?? [];
	const root = new THREE.Group();
	scene.add(root);
	const bench = new THREE.Object3D();
	const floating: {
		pivot: THREE.Group;
		bounds: THREE.Sphere;
		phase: number;
	}[] = [];
	for (const item of items) {
		const { point, size, angle } = item;
		const col = (point.x / table.width) * STUDIO_WATER_SCALE;
		const row = (point.y / table.height) * STUDIO_WATER_SCALE;
		const afloat = water.some(
			([left, top, right, bottom]) =>
				col >= left && col < right && row >= top && row < bottom,
		);
		const anchor = new THREE.Group();
		const center = project(point);
		anchor.position.copy(center);
		anchor.position.y = 0.042;
		anchor.rotation.y = -THREE.MathUtils.degToRad(angle);
		anchor.scale.setScalar(size * worldScale);
		const pivot = new THREE.Group();
		pivot.name = "studio-boat";
		const bottom = new THREE.Mesh(deck, deckMaterial);
		bottom.position.y = 0.038;
		pivot.add(new THREE.Mesh(hull, planks), new THREE.Mesh(rail, oak), bottom);

		const benches = new THREE.InstancedMesh(board, oak, 3);
		for (const [index, z] of [-0.25, -0.02, 0.23].entries()) {
			bench.position.set(0, 0.11, z);
			bench.scale.set(index === 1 ? 0.395 : 0.33, 0.026, 0.082);
			bench.updateMatrix();
			benches.setMatrixAt(index, bench.matrix);
		}
		pivot.add(benches);
		for (const part of pivot.children) {
			part.castShadow = !afloat;
			part.receiveShadow = true;
		}
		anchor.add(pivot);
		root.add(anchor);
		if (afloat)
			floating.push({
				pivot,
				bounds: new THREE.Sphere(center, size * worldScale * 0.62),
				phase: point.x * 0.618 + point.y * 0.155,
			});
	}
	let visible = floating;
	return {
		setView(view: THREE.Frustum) {
			visible = floating.filter(({ bounds }) => view.intersectsSphere(bounds));
		},
		get animating() {
			return visible.length > 0;
		},
		tick(seconds: number) {
			for (const { pivot, phase } of visible) {
				const wave = seconds * 1.11 + phase;
				pivot.position.y = 0.015 + Math.sin(wave) * 0.017;
				pivot.rotation.z = Math.sin(wave * 0.71 + phase) * 0.065;
				pivot.rotation.x = Math.cos(wave * 0.82) * 0.037;
			}
		},
		dispose() {
			root.traverse((part) => {
				if (part instanceof THREE.InstancedMesh) part.dispose();
			});
			root.removeFromParent();
			for (const resource of [
				woodGrain,
				hull,
				deck,
				board,
				rail,
				planks,
				oak,
				deckMaterial,
			])
				resource.dispose();
		},
	};
}
