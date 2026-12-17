import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import { studioFurnitureObstacles } from "@/lib/vtt/studio-furniture-obstacles";
import { mountStudioArcaneCores } from "./studio-arcane-cores";
import { ALTAR_CANDLES, mountStudioFurniture } from "./studio-furniture";

const cryptFurnishings = [
	{ kind: "sarcophagus", width: 0.52, depth: 1, height: 0.46 },
	{ kind: "altar", width: 0.98, depth: 0.64, height: 0.56 },
	{ kind: "marble-shrine", width: 0.99, depth: 0.86, height: 0.72 },
] as const;

it.each(cryptFurnishings)(
	"mantém o relevo de $kind dentro da base e da altura reservadas",
	({ kind, width, depth, height }) => {
		const scene = new THREE.Scene();
		const model = mountStudioFurniture(
			scene,
			[{ kind, point: { x: 0, y: 0 }, size: 1, angle: 0 }],
			() => new THREE.Vector3(),
			1,
		);
		const solid = scene.children.filter((mesh) => mesh.castShadow);
		const bounds = new THREE.Box3();
		for (const mesh of solid) bounds.expandByObject(mesh);
		expect(bounds.min.y).toBeCloseTo(0);
		expect(bounds.max.y).toBeLessThanOrEqual(height + 0.0001);
		expect(bounds.max.x - bounds.min.x).toBeCloseTo(width);
		expect(bounds.max.z - bounds.min.z).toBeCloseTo(depth);

		const ray = new THREE.Raycaster();
		const topAt = (x: number, z: number) => {
			ray.set(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0));
			return ray.intersectObjects(solid)[0]?.point.y;
		};
		if (kind === "sarcophagus") {
			expect(topAt(0, -0.3)).toBeGreaterThan(0.43);
			expect(topAt(0, -0.1)).toBeGreaterThan(0.42);
			expect(topAt(0.17, -0.1)).toBeLessThan(0.36);
		}
		if (kind === "altar") {
			expect(ALTAR_CANDLES).toHaveLength(2);
			for (const { x, z, base, height } of ALTAR_CANDLES)
				expect(topAt(x, z)).toBeCloseTo(base + height);
		}
		if (kind === "marble-shrine")
			expect(topAt(0, -0.21)).toBeGreaterThan(topAt(0.26, -0.21));
		model.dispose();
		expect(scene.children).toHaveLength(0);
	},
);

it("reaproveita os lotes de toda a cripta sem criar luzes por peça", () => {
	const scene = new THREE.Scene();
	const copies = 6;
	const items = Array.from({ length: copies }, (_, index) =>
		cryptFurnishings.map(({ kind }, x) => ({
			kind,
			point: { x, y: index },
			size: 1,
			angle: index * 90,
		})),
	).flat();
	const furniture = mountStudioFurniture(
		scene,
		items,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	let parts = 0;
	let triangles = 0;
	for (const mesh of scene.children) {
		if (!(mesh instanceof THREE.InstancedMesh))
			throw new Error("Peça fora dos lotes de mobiliário");
		if (!mesh.castShadow) continue;
		parts += mesh.count;
		const geometry = mesh.geometry;
		const vertices = geometry.index ?? geometry.getAttribute("position");
		triangles += (vertices.count / 3) * mesh.count;
	}
	// Seis combinações de material e geometria, mais a sombra de contato.
	expect(scene.children.length).toBeLessThanOrEqual(7);
	expect(parts).toBeLessThanOrEqual(90 * copies);
	expect(triangles).toBeLessThanOrEqual(7200 * copies);
	furniture.dispose();
	expect(scene.children).toHaveLength(0);
});

it("abre apenas a tampa do baú indicado e mantém o resto do mobiliário imóvel", () => {
	const scene = new THREE.Scene();
	const left = { x: 3, y: 4 };
	const right = { x: 8, y: 7 };
	const furniture = mountStudioFurniture(
		scene,
		[
			{ kind: "chest", size: 1, angle: 0, point: left },
			{ kind: "chest", size: 1, angle: 90, point: right },
			{ kind: "altar", size: 1, angle: 0, point: { x: 1, y: 2 } },
		],
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	const batches = scene.children.filter(
		(item) => item instanceof THREE.InstancedMesh,
	);
	const lid = batches.find(({ name }) => name === "studio-chest-lids");
	const body = batches.find(({ name }) => !name);
	if (!lid || !body) throw new Error("Mobiliário sem geometria");
	const matrix = new THREE.Matrix4();
	const position = (mesh: THREE.InstancedMesh, index: number) => {
		mesh.getMatrixAt(index, matrix);
		return new THREE.Vector3().setFromMatrixPosition(matrix);
	};
	const closedLid = position(lid, 0);
	const otherLid = position(lid, 2);
	const base = position(body, 0);
	furniture.setOpenChests([left], 100, true);
	expect(furniture.animating).toBe(true);
	furniture.tick(195);
	const partial = position(lid, 0);
	expect(partial.y).toBeGreaterThan(closedLid.y);
	furniture.tick(290);
	expect(furniture.animating).toBe(false);
	expect(position(lid, 0).y).toBeGreaterThan(partial.y);
	expect(position(lid, 2)).toEqual(otherLid);
	expect(position(body, 0)).toEqual(base);
	furniture.setOpenChests([left, right], 300, false);
	expect(position(lid, 2).y).toBeGreaterThan(otherLid.y);
	expect(furniture.animating).toBe(false);
	furniture.dispose();
	expect(scene.children).toHaveLength(0);
});

it("renderiza seis degraus em alturas progressivas acima da planta 3D", () => {
	const scene = new THREE.Scene();
	const stairs = mountStudioFurniture(
		scene,
		[{ kind: "stone-stair", size: 1, angle: 0, point: { x: 3, y: 4 } }],
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	const model = scene.children.find(
		(item): item is THREE.InstancedMesh =>
			item instanceof THREE.InstancedMesh && item.count === 18,
	);
	if (!model) throw new Error("Escada sem geometria 3D");
	const matrix = new THREE.Matrix4();
	const position = new THREE.Vector3();
	const stepHeights = Array.from({ length: 6 }, (_, index) => {
		model.getMatrixAt(index, matrix);
		return position.setFromMatrixPosition(matrix).y;
	});
	expect(stepHeights).toEqual([...stepHeights].sort((a, b) => b - a));
	expect(new Set(stepHeights).size).toBe(6);
	expect(model.castShadow).toBe(true);
	stairs.dispose();
	expect(scene.children).toHaveLength(0);
});

it("agrupa o efeito dos orbes e mantém as outras peças do laboratório nos lotes de mobiliário", () => {
	const scene = new THREE.Scene();
	const pieces: StudioFurniture[] = [
		{ kind: "spell-lectern", point: { x: 0, y: 2 }, size: 1, angle: 90 },
		{ kind: "scrying-orb", point: { x: 4, y: 2 }, size: 2, angle: 90 },
		{ kind: "arcane-machine", point: { x: 6, y: 2 }, size: 1, angle: 0 },
		{ kind: "star-compass", point: { x: 8, y: 2 }, size: 1, angle: 0 },
		{ kind: "potion-jars", point: { x: 10, y: 2 }, size: 1, angle: 0 },
	];
	const project = ({ x, y }: { x: number; y: number }) =>
		new THREE.Vector3(x, 0, y);
	const models = mountStudioFurniture(scene, pieces, project, 1);
	const effect = mountStudioArcaneCores(scene, pieces, project, 1);
	const cores = scene.getObjectByName("studio-arcane-cores");
	if (
		!(cores instanceof THREE.InstancedMesh) ||
		!(cores.material instanceof THREE.ShaderMaterial) ||
		!effect
	)
		throw Error("Orbes sem material.");
	expect(cores.count).toBe(2);
	expect(cores.castShadow).toBe(false);
	expect(cores.material.uniforms.time.value).toBe(0);
	const orb = new THREE.Matrix4();
	cores.getMatrixAt(0, orb);
	expect(new THREE.Vector3().setFromMatrixPosition(orb).toArray()).toEqual([
		4, 1.25, 2,
	]);
	effect.tick(2);
	expect(cores.material.uniforms.time.value).toBe(2);
	effect.dispose();
	models.dispose();
	expect(scene.children).toHaveLength(0);
});

it("desenha as faixas de dois toldos curvos em um único lote", () => {
	const scene = new THREE.Scene();
	const mounted = mountStudioFurniture(
		scene,
		[
			{ kind: "stall", size: 1, angle: 0, point: { x: 3, y: 4 } },
			{ kind: "stall", size: 1, angle: 90, point: { x: 6, y: 8 } },
			{ kind: "fish-crates", size: 1, angle: 90, point: { x: 8, y: 8 } },
		],
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	const mesh = scene.getObjectByName("studio-market-awnings");
	if (!(mesh instanceof THREE.InstancedMesh))
		throw Error("Toldos sem malha 3D");
	expect(mesh.count).toBe(18);
	expect(mesh.castShadow).toBe(true);
	const positions = mesh.geometry.getAttribute("position");
	const profile = new Set(
		Array.from({ length: positions.count }, (_, index) =>
			positions.getY(index).toFixed(3),
		),
	);
	expect(profile.size).toBeGreaterThan(3);
	const first = new THREE.Color();
	const second = new THREE.Color();
	mesh.getColorAt(0, first);
	mesh.getColorAt(1, second);
	expect(first.equals(second)).toBe(false);
	mounted.dispose();
	expect(scene.children).toHaveLength(0);
});

it("apoia a cama e os bancos no chão e mantém os móveis dentro das colisões da estalagem", () => {
	for (const kind of ["bed", "table", "dining"] as const) {
		const scene = new THREE.Scene();
		const item = { kind, point: { x: 0, y: 0 }, size: 1, angle: 0 };
		const [footprint] = studioFurnitureObstacles([item]);
		const height = { bed: 0.56, table: 0.61, dining: 0.64 }[kind];
		const model = mountStudioFurniture(
			scene,
			[item],
			() => new THREE.Vector3(),
			1,
		);
		const solid = scene.children.filter((mesh) => mesh.castShadow);
		const bounds = new THREE.Box3();
		for (const mesh of solid) bounds.expandByObject(mesh);
		expect(bounds.min.y).toBeCloseTo(0);
		expect(bounds.max.y).toBeCloseTo(height);
		expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThanOrEqual(
			footprint.halfWidth + 0.0001,
		);
		expect(Math.max(-bounds.min.z, bounds.max.z)).toBeLessThanOrEqual(
			footprint.halfDepth + 0.0001,
		);

		const topAt = (x: number, z: number) => {
			const ray = new THREE.Raycaster(
				new THREE.Vector3(x, 1, z),
				new THREE.Vector3(0, -1, 0),
			);
			return ray.intersectObjects(solid)[0]?.point.y;
		};
		if (kind === "bed") {
			expect(topAt(0, -0.45)).toBeGreaterThan(topAt(0, -0.287));
			expect(topAt(0, -0.287)).toBeGreaterThan(topAt(0, 0.1));
			expect(topAt(0, 0.279)).toBeGreaterThan(topAt(0, 0.1));
		} else if (kind === "dining") {
			for (const side of [-1, 1])
				expect(topAt(0, side * 0.33)).toBeCloseTo(0.262);
		} else {
			for (const side of [-1, 1])
				expect(topAt(side * 0.4, side * 0.065)).toBeCloseTo(0.274);
		}
		model.dispose();
		expect(scene.children).toHaveLength(0);
	}
});

it("agrupa as camas e mesas da estalagem em lotes compartilhados", () => {
	const scene = new THREE.Scene();
	const copies = 6;
	const items = Array.from({ length: copies }, (_, index) =>
		(["bed", "table"] as const).map((kind, x) => ({
			kind,
			point: { x, y: index },
			size: 1,
			angle: index * 90,
		})),
	).flat();
	const model = mountStudioFurniture(
		scene,
		items,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	let triangles = 0;
	for (const mesh of scene.children) {
		if (!(mesh instanceof THREE.InstancedMesh))
			throw new Error("Mobília sem instâncias");
		const vertices =
			mesh.geometry.index ?? mesh.geometry.getAttribute("position");
		triangles += (vertices.count / 3) * mesh.count;
	}
	expect(scene.children.length).toBeLessThanOrEqual(8);
	expect(triangles).toBeLessThanOrEqual(5200 * copies);
	model.dispose();
	expect(scene.children).toHaveLength(0);
});

it("compartilha a trama dos tapetes, segue a rotação e deixa o caminho livre", () => {
	const scene = new THREE.Scene();
	const items = [0, 90].map((angle, index) => ({
		kind: "rug" as const,
		size: 4,
		angle,
		point: { x: 2 + index * 5, y: 3 },
	}));
	const mounted = mountStudioFurniture(
		scene,
		items,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	const mesh = scene.getObjectByName("studio-woven-rugs");
	if (
		!(mesh instanceof THREE.InstancedMesh) ||
		!(mesh.material instanceof THREE.MeshStandardMaterial)
	)
		throw Error("Tapetes ausentes");
	expect(mesh.count).toBe(2);
	expect(mesh.receiveShadow).toBe(true);
	expect(mesh.castShadow).toBe(false);
	expect(studioFurnitureObstacles(items)).toEqual([]);
	const matrix = new THREE.Matrix4();
	for (const index of [0, 1]) {
		mesh.getMatrixAt(index, matrix);
		const bounds = new THREE.Box3()
			.setFromBufferAttribute(mesh.geometry.attributes.position)
			.applyMatrix4(matrix);
		const size = bounds.getSize(new THREE.Vector3());
		expect(size.x).toBeCloseTo(index ? 4 : 2);
		expect(size.z).toBeCloseTo(index ? 2 : 4);
		expect(bounds.min.y).toBeGreaterThan(0.0204);
	}
	const texture = mesh.material.map;
	if (!(texture instanceof THREE.DataTexture)) throw Error("Trama ausente");
	expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
	const dispose = vi.fn();
	texture.addEventListener("dispose", dispose);
	mounted.dispose();
	expect(dispose).toHaveBeenCalledOnce();
	expect(scene.children).toHaveLength(0);
});
