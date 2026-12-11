import * as THREE from "three";
import { expect, it } from "vitest";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import { mountStudioBoardWalls } from "./studio-board-walls";

const project = ({ x, y }: WallPoint) => new THREE.Vector3(x, 0, y);
const wall: VTTWall = {
	id: "wall",
	sceneId: "dungeon",
	kind: "wall",
	x1: 0,
	x2: 4,
	y1: 3,
	y2: 3,
};

it("agrupa as pedras e abaixa a parede sem mover sua base nem os quadrados", () => {
	const scene = new THREE.Scene();
	const mounted = mountStudioBoardWalls(
		scene,
		[wall, { ...wall, id: "parallel", y1: 5, y2: 5 }],
		project,
		1,
	);
	const batches: THREE.InstancedMesh[] = [];
	scene.traverse((child) => {
		if (child instanceof THREE.InstancedMesh) batches.push(child);
	});
	expect(batches.map(({ name }) => name)).toEqual([
		"studio-masonry",
		"studio-wall-contact",
	]);
	const [batch, contact] = batches;
	expect(contact.count).toBe(2);
	const floorShadow = new THREE.Matrix4();
	contact.getMatrixAt(0, floorShadow);
	const stableContact = floorShadow.clone();
	const matrix = new THREE.Matrix4();
	const position = new THREE.Vector3();
	const read = (index: number) => {
		batch.getMatrixAt(index, matrix);
		return position.setFromMatrixPosition(matrix).clone();
	};
	const [panel] = mounted.cutawayWalls;
	const capIndex = batch.count / 2 - 1;
	const top = read(capIndex);
	const parallel = read(batch.count - 1);
	panel.applyHeight(0.22);
	expect(read(capIndex).y).toBeLessThan(top.y / 2);
	expect(read(capIndex).x).toBe(top.x);
	expect(read(capIndex).z).toBe(top.z);
	expect(read(batch.count - 1)).toEqual(parallel);
	contact.getMatrixAt(0, floorShadow);
	expect(floorShadow).toEqual(stableContact);
	panel.applyHeight(1);
	expect(read(capIndex)).toEqual(top);
	mounted.dispose();
	expect(scene.children).toHaveLength(0);
});

it("gira apenas a folha da porta ao redor da extremidade do vão", () => {
	const scene = new THREE.Scene();
	const mounted = mountStudioBoardWalls(
		scene,
		[{ ...wall, id: "gate", kind: "door", x1: 2, x2: 2, y1: 3, y2: 4 }],
		project,
		1,
	);
	const gate = mounted.doors.get("gate");
	if (!gate?.parent) throw new Error("Porta sem quadro");
	const frame = gate.parent;
	const pivot = gate.getWorldPosition(new THREE.Vector3());
	const frameOrigin = frame.getWorldPosition(new THREE.Vector3());
	const leaf = gate.getObjectByName("studio-door-planks");
	const arch = frame.getObjectByName("studio-door-arch");
	if (!leaf || !arch) throw new Error("Porta sem tábuas ou arco");
	expect(gate.children.map(({ name }) => name)).toEqual([
		"studio-door-core",
		"studio-door-planks",
		"studio-door-hardware",
	]);
	const archBounds = new THREE.Box3().setFromObject(arch);
	expect(archBounds.max.y).toBeGreaterThan(
		new THREE.Box3().setFromObject(leaf).max.y,
	);
	const closed = leaf.getWorldPosition(new THREE.Vector3());
	gate.rotation.y = Math.PI * 0.48;
	expect(
		leaf.getWorldPosition(new THREE.Vector3()).distanceTo(closed),
	).toBeGreaterThan(0.4);
	expect(gate.getWorldPosition(new THREE.Vector3())).toEqual(pivot);
	expect(frame.getWorldPosition(new THREE.Vector3())).toEqual(frameOrigin);
	expect(frameOrigin.z).toBe(3.5);
	expect(new THREE.Box3().setFromObject(arch)).toEqual(archBounds);
	mounted.cutawayWalls[0].applyHeight(0.22);
	scene.updateMatrixWorld(true);
	expect(new THREE.Box3().setFromObject(arch).max.y).toBeCloseTo(
		archBounds.max.y * 0.22,
	);
	mounted.dispose();
});

it("mantém um lote de alvenaria com material mesmo quando a planta é grande", () => {
	const scene = new THREE.Scene();
	const segments = Array.from({ length: 80 }, (_, index) => ({
		...wall,
		id: String(index),
		x2: 32,
		y1: index + 1,
		y2: index + 1,
	}));
	const mounted = mountStudioBoardWalls(scene, segments, project, 1);
	const masonry = scene.getObjectByName("studio-masonry");
	expect(masonry).toBeInstanceOf(THREE.InstancedMesh);
	if (!(masonry instanceof THREE.InstancedMesh))
		throw new Error("Alvenaria indisponível");
	expect(masonry.geometry.type).toBe("BoxGeometry");
	expect(masonry.material.map).toBeInstanceOf(THREE.DataTexture);
	mounted.dispose();
});
