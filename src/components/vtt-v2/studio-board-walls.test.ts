import * as THREE from "three";
import { expect, it } from "vitest";
import {
	blocksMovement,
	blocksSight,
	type VTTWall,
	type WallPoint,
} from "@/lib/vtt/walls";
import { mountStudioBoardWalls } from "./studio-board-walls";
import { createStudioDoorPicker } from "./studio-door-picker";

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
		"studio-wall-mortar",
		"studio-masonry",
		"studio-wall-contact",
	]);
	const [mortar, batch, contact] = batches;
	expect(mortar.count).toBe(2);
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
	const panelBefore = new THREE.Matrix4();
	const panelAfter = new THREE.Matrix4();
	const otherPanel = new THREE.Matrix4();
	mortar.getMatrixAt(0, panelBefore);
	mortar.getMatrixAt(1, otherPanel);
	const parallel = read(batch.count - 1);
	panel.applyHeight(0.22);
	mortar.getMatrixAt(0, panelAfter);
	const height = (m: THREE.Matrix4) =>
		new THREE.Vector3().setFromMatrixScale(m).y;
	expect(height(panelAfter)).toBeCloseTo(height(panelBefore) * 0.22);
	mortar.getMatrixAt(1, panelAfter);
	expect(panelAfter).toEqual(otherPanel);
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

function mountCryptWall() {
	const scene = new THREE.Scene();
	const mounted = mountStudioBoardWalls(
		scene,
		[wall],
		project,
		1,
		false,
		undefined,
		"crypt",
	);
	const batch = scene.getObjectByName("studio-masonry");
	if (!(batch instanceof THREE.InstancedMesh)) throw Error("Alvenaria ausente");
	return { scene, mounted, batch };
}

it("integra as pilastras ao lote de pedra e abre espaço para arandelas ao vivo", () => {
	const { scene, mounted, batch } = mountCryptWall();
	const batches: string[] = [];
	scene.traverse((mesh) => {
		if (mesh instanceof THREE.InstancedMesh) batches.push(mesh.name);
	});
	expect(batches).toEqual([
		"studio-wall-mortar",
		"studio-masonry",
		"studio-wall-contact",
	]);

	const matrix = new THREE.Matrix4();
	const position = new THREE.Vector3();
	const size = new THREE.Vector3();
	function pilasterTop() {
		const heights: number[] = [];
		for (let index = 0; index < batch.count; index++) {
			batch.getMatrixAt(index, matrix);
			size.setFromMatrixScale(matrix);
			if (size.z <= 0.3 + 1e-6 || size.y < 0.001) continue;
			position.setFromMatrixPosition(matrix);
			expect(position.x).toBeCloseTo(2);
			expect(position.z).toBeCloseTo(3);
			heights.push(position.y + size.y / 2);
		}
		return heights.length ? Math.max(...heights) : null;
	}

	expect(pilasterTop()).toBeCloseTo(1.52);
	mounted.cutawayWalls[0].applyHeight(0.22);
	expect(pilasterTop()).toBeCloseTo(1.52 * 0.22);

	const sconce = { x: 2.13, y: 3.28 };
	expect(mounted.updateSconces([sconce])).toBe(true);
	expect(pilasterTop()).toBeNull();
	expect(mounted.updateSconces([{ ...sconce }])).toBe(false);
	expect(mounted.updateSconces([{ x: 3.5, y: 3.28 }])).toBe(true);
	expect(pilasterTop()).toBeCloseTo(1.52 * 0.22);

	mounted.cutawayWalls[0].applyHeight(1);
	expect(pilasterTop()).toBeCloseTo(1.52);
	mounted.dispose();
});

it("não deixa pedras sob o piso transparente quando a parede baixa ou recebe uma arandela", () => {
	const { mounted, batch } = mountCryptWall();
	const transform = new THREE.Matrix4();
	const bottom = new THREE.Vector3();
	const size = new THREE.Vector3();
	function validate() {
		let collapsed = 0;
		for (let i = 0; i < batch.count; i++) {
			batch.getMatrixAt(i, transform);
			expect(
				bottom.set(0, -0.5, 0).applyMatrix4(transform).y,
			).toBeGreaterThanOrEqual(-0.00001);
			size.setFromMatrixScale(transform);
			if (size.y < 0.001) {
				expect(Math.max(size.x, size.z)).toBeLessThan(0.001);
				collapsed++;
			}
		}
		return collapsed;
	}
	expect(validate()).toBe(0);
	mounted.cutawayWalls[0].applyHeight(0.22);
	expect(validate()).toBeGreaterThan(0);
	mounted.cutawayWalls[0].applyHeight(1);
	expect(validate()).toBe(0);
	mounted.updateSconces([{ x: 2.13, y: 3.28 }]);
	expect(validate()).toBeGreaterThan(0);
	mounted.dispose();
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
	const sill = scene.getObjectByName("studio-door-sill");
	if (!leaf || !arch || !sill) throw new Error("Porta incompleta");
	const sillBounds = new THREE.Box3().setFromObject(sill);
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
	expect(new THREE.Box3().setFromObject(sill)).toEqual(sillBounds);
	mounted.dispose();
});

it("acrescenta pedra lavrada e ferragens à porta da cripta sem criar malhas extras", () => {
	const wallDoor: VTTWall = { ...wall, kind: "door", x1: 1, x2: 2 };
	const plain = new THREE.Scene();
	const crypt = new THREE.Scene();
	const plainWalls = mountStudioBoardWalls(plain, [wallDoor], project, 1);
	const cryptWalls = mountStudioBoardWalls(
		crypt,
		[wallDoor],
		project,
		1,
		false,
		undefined,
		"crypt",
	);

	const meshes = (scene: THREE.Scene) => {
		const parts: THREE.Mesh[] = [];
		scene.traverse((object) => {
			if (object instanceof THREE.Mesh) parts.push(object);
		});
		return parts;
	};
	const standard = meshes(plain);
	const detailed = meshes(crypt);
	expect(detailed.map(({ name }) => name)).toEqual(
		standard.map(({ name }) => name),
	);
	for (const name of ["studio-door-arch", "studio-door-hardware"]) {
		const vertices = (parts: THREE.Mesh[]) =>
			parts.find((part) => part.name === name)?.geometry.attributes.position
				.count ?? 0;
		expect(vertices(detailed)).toBeGreaterThan(vertices(standard));
	}
	expect(cryptWalls.doors.get(wallDoor.id)?.position).toEqual(
		plainWalls.doors.get(wallDoor.id)?.position,
	);
	plainWalls.dispose();
	cryptWalls.dispose();
});

it("encontra o mesmo vão ao clicar na madeira antes e depois de abrir a porta", () => {
	const scene = new THREE.Scene();
	const wallDoor: VTTWall = { ...wall, kind: "door", x1: 1, x2: 2 };
	const mounted = mountStudioBoardWalls(scene, [wallDoor], project, 1);
	const leaf = mounted.doors.get(wallDoor.id);
	const board = leaf?.getObjectByName("studio-door-planks");
	if (!leaf || !board) throw Error("Folha da porta ausente");
	const pick = createStudioDoorPicker(mounted.doors, [wallDoor]);
	for (const angle of [0, Math.PI * 0.48]) {
		leaf.rotation.y = angle;
		board.updateWorldMatrix(true, false);
		const center = new THREE.Box3()
			.setFromObject(board)
			.getCenter(new THREE.Vector3());
		const front = new THREE.Vector3(0, 0, 1).transformDirection(
			board.matrixWorld,
		);
		const ray = new THREE.Raycaster(
			center.clone().addScaledVector(front, 3),
			front.negate(),
		);
		expect(pick(ray)).toMatchObject({
			id: wallDoor.id,
			point: { x: 1.5, y: 3 },
		});
	}
	mounted.dispose();
});

it("abre as duas folhas de uma janela e mantém o vão interativo", () => {
	const scene = new THREE.Scene();
	const window = { ...wall, kind: "window", x1: 1, x2: 2 } as const;
	const mounted = mountStudioBoardWalls(scene, [window], project, 1);
	const pair = mounted.windows.get(window.id);
	const frame = scene.getObjectByName("studio-window-frame");
	if (!pair || !frame) throw new Error("Janela indisponível");
	scene.updateMatrixWorld(true);
	const center = { x: 1.5, y: 3 };
	const probe = new THREE.Raycaster(
		new THREE.Vector3(1.5, 1, 5),
		new THREE.Vector3(0, 0, -1),
	);
	expect(mounted.hitWindow(probe)).toMatchObject({
		id: window.id,
		point: center,
	});
	const closed = pair.map((leaf) =>
		leaf.children[0].getWorldPosition(new THREE.Vector3()),
	);
	const sill = frame.getWorldPosition(new THREE.Vector3());
	pair[0].rotation.y = Math.PI * 0.48;
	pair[1].rotation.y = -Math.PI * 0.48;
	for (const [index, leaf] of pair.entries()) {
		const opened = leaf.children[0].getWorldPosition(new THREE.Vector3());
		expect(opened.z).toBeLessThan(closed[index].z);
	}
	expect(frame.getWorldPosition(new THREE.Vector3())).toEqual(sill);
	expect(mounted.hitWindow(probe)).toMatchObject({
		id: window.id,
		point: center,
	});
	expect(blocksSight({ ...window, isOpen: true })).toBe(false);
	expect(blocksMovement({ ...window, isOpen: true })).toBe(true);
	mounted.dispose();
	expect(scene.children).toHaveLength(0);
});

it("agrupa as rochas da gruta em uma malha e preserva o corte das paredes", () => {
	const scene = new THREE.Scene();
	const mounted = mountStudioBoardWalls(scene, [wall], project, 1, true);
	expect(scene.getObjectByName("studio-masonry")).toBeUndefined();
	const rocks = scene.getObjectByName("studio-cavern-rock");
	if (!(rocks instanceof THREE.InstancedMesh))
		throw new Error("Rochas não montadas");
	expect(rocks.count).toBeGreaterThan(5);
	const first = new THREE.Matrix4();
	const lowered = new THREE.Matrix4();
	const scale = new THREE.Vector3();
	rocks.getMatrixAt(0, first);
	mounted.cutawayWalls[0].applyHeight(0.22);
	rocks.getMatrixAt(0, lowered);
	expect(scale.setFromMatrixScale(lowered).y).toBeCloseTo(
		new THREE.Vector3().setFromMatrixScale(first).y * 0.22,
	);
	expect(new THREE.Vector3().setFromMatrixPosition(lowered)).toEqual(
		new THREE.Vector3().setFromMatrixPosition(first),
	);
	mounted.dispose();
	expect(scene.children).toHaveLength(0);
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
	const mortar = scene.getObjectByName("studio-wall-mortar");
	if (!(mortar instanceof THREE.InstancedMesh))
		throw new Error("Argamassa indisponível");
	expect(mortar.count).toBe(80);
	expect(masonry.material.map).toBeInstanceOf(THREE.DataTexture);
	mounted.dispose();
});

it("mantém o reboco e as vigas alinhados durante o recorte e usa verga reta na porta", () => {
	const scene = new THREE.Scene();
	const door: VTTWall = {
		...wall,
		id: "house-door",
		kind: "door",
		x1: 4,
		x2: 5,
	};
	const mounted = mountStudioBoardWalls(
		scene,
		[wall, door],
		project,
		1,
		false,
		undefined,
		"timber",
	);
	const plaster = scene.getObjectByName("studio-wall-plaster");
	const timber = scene.getObjectByName("studio-wall-timber");
	if (
		!(plaster instanceof THREE.InstancedMesh) ||
		!(timber instanceof THREE.InstancedMesh)
	)
		throw Error("Parede em enxaimel ausente.");
	expect(scene.getObjectByName("studio-masonry")).toBeUndefined();
	expect(plaster.count).toBe(2);
	expect(timber.count).toBe(8);
	expect(timber.castShadow).toBe(true);
	expect(plaster.receiveShadow).toBe(true);

	const matrix = new THREE.Matrix4();
	const ground = new THREE.Vector3();
	const top = new THREE.Vector3();
	const timberBounds = new THREE.Box3();
	const panel = mounted.cutawayWalls[0];
	panel.applyHeight(0.22);
	plaster.getMatrixAt(0, matrix);
	expect(ground.set(0, -0.5, 0).applyMatrix4(matrix).y).toBeGreaterThan(0);
	expect(top.set(0, 0.5, 0).applyMatrix4(matrix).y).toBeLessThan(
		panel.height * 0.22,
	);
	const sills = scene.getObjectByName("studio-timber-sills");
	const threshold = scene.getObjectByName("studio-door-sill");
	if (
		!(sills instanceof THREE.InstancedMesh) ||
		!(threshold instanceof THREE.Mesh)
	)
		throw new Error("Base de parede ou porta ausente");
	sills.getMatrixAt(0, matrix);
	const base = new THREE.Box3(
		new THREE.Vector3(-0.5, -0.5, -0.5),
		new THREE.Vector3(0.5, 0.5, 0.5),
	).applyMatrix4(matrix);
	expect(base.min.y).toBeCloseTo(0);
	expect(base.max.y).toBeLessThan(0.022);
	expect(base.min.z).toBeCloseTo(2.5);
	expect(base.max.z).toBeCloseTo(3.5);
	expect(threshold.scale.z).toBeCloseTo(1);
	expect(sills.receiveShadow).toBe(true);
	for (let index = 0; index < timber.count; index++) {
		timber.getMatrixAt(index, matrix);
		timberBounds.union(
			new THREE.Box3(
				new THREE.Vector3(-0.5, -0.5, -0.5),
				new THREE.Vector3(0.5, 0.5, 0.5),
			).applyMatrix4(matrix),
		);
	}
	expect(timberBounds.min.y).toBeGreaterThanOrEqual(-0.001);
	expect(timberBounds.max.y).toBeCloseTo(panel.height * 0.22);

	const leaf = mounted.doors
		.get(door.id)
		?.getObjectByName("studio-door-planks");
	if (!(leaf instanceof THREE.Mesh)) throw Error("Porta de madeira ausente.");
	const vertices = leaf.geometry.attributes.position;
	const edgeTop = (side: "left" | "middle") =>
		Math.max(
			...Array.from({ length: vertices.count }, (_, index) => index)
				.filter((index) =>
					side === "left"
						? vertices.getX(index) < -0.4
						: Math.abs(vertices.getX(index)) < 0.04,
				)
				.map((index) => vertices.getY(index)),
		);
	expect(edgeTop("left")).toBeCloseTo(edgeTop("middle"));
	mounted.dispose();
	expect(scene.children).toHaveLength(0);
});
