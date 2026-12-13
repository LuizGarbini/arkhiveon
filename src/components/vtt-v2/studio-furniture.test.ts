import * as THREE from "three";
import { expect, it } from "vitest";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import { mountStudioArcaneCores } from "./studio-arcane-cores";
import { mountStudioFurniture } from "./studio-furniture";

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
