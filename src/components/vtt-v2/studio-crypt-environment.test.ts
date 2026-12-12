import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { CRYPT_BELL_STRIKE_SECONDS } from "@/lib/vtt/crypt-bell-cue";
import { mountStudioMapBells } from "./studio-crypt-bell";
import { mountCryptEnvironment } from "./studio-crypt-environment";
import { createCryptTable } from "./studio-table-model";

vi.mock("./harbor-materials", () => ({
	glowTexture: () => new THREE.Texture(),
}));

it("instala o sino no santuário, com o altar voltado para a sala", () => {
	const scene = new THREE.Scene();
	const table = createCryptTable();
	const environment = mountCryptEnvironment(
		scene,
		table,
		({ x, y }) => new THREE.Vector3(x / table.cell, 0, y / table.cell),
		{ mount: vi.fn(), dispose: vi.fn() },
	);
	scene.updateMatrixWorld(true);
	const altar = scene.getObjectByName("crypt-sanctuary");
	const bell = scene.getObjectByName("crypt-bell");
	const shell = scene.getObjectByName("crypt-bell-shell");
	const pendulum = scene.getObjectByName("crypt-bell-pendulum");
	const clapper = scene.getObjectByName("crypt-bell-clapper");
	if (
		!altar ||
		!bell ||
		!(shell instanceof THREE.Mesh) ||
		!pendulum ||
		!clapper
	)
		throw new Error("O santuário não contém o sino completo.");
	const facing = altar.getWorldDirection(new THREE.Vector3());
	expect(facing.x).toBeLessThan(-0.9);
	const position = shell.getWorldPosition(new THREE.Vector3());
	const ray = new THREE.Raycaster(
		new THREE.Vector3(position.x - 3, position.y - 0.47, position.z),
		new THREE.Vector3(1, 0, 0),
	);
	expect(ray.intersectObject(shell).length).toBeGreaterThan(0);
	const batches = bell.children.filter(
		(part) => part instanceof THREE.InstancedMesh,
	);
	expect(batches.map(({ count }) => count)).toEqual([15, 3]);

	environment.update(0);
	expect(pendulum.rotation.z).toBe(0);
	environment.update(0.3);
	expect(Math.abs(pendulum.rotation.z)).toBeGreaterThan(0.1);
	expect(clapper.rotation.z).not.toBe(pendulum.rotation.z);
	environment.update(4);
	expect(Math.abs(pendulum.rotation.z)).toBe(0);
	expect(Math.abs(clapper.rotation.z)).toBe(0);
	environment.update(5, 12 + CRYPT_BELL_STRIKE_SECONDS);
	expect(pendulum.rotation.z).toBeGreaterThan(0.15);
	environment.update(0.3, 16);
	expect(Math.abs(pendulum.rotation.z)).toBe(0);

	const disposeShell = vi.spyOn(shell.geometry, "dispose");
	const disposeSupport = vi.spyOn(batches[0], "dispose");
	environment.dispose();
	expect(disposeShell).toHaveBeenCalledOnce();
	expect(disposeSupport).toHaveBeenCalledOnce();
	expect(scene.children).toHaveLength(0);
});

it("posiciona sinos da biblioteca, divide a geometria e só anima os que estão à vista", () => {
	const scene = new THREE.Scene();
	const model = mountStudioMapBells(
		scene,
		[
			{ kind: "crypt-bell", point: { x: 0, y: 0 }, size: 2.05, angle: 90 },
			{ kind: "crypt-bell", point: { x: 20, y: 0 }, size: 4.1, angle: 0 },
		],
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	if (!model) throw Error("Sinos não foram montados");
	const [near, far] = scene.children;
	const nearShell = near.getObjectByName("crypt-bell-shell");
	const farShell = far.getObjectByName("crypt-bell-shell");
	if (!(nearShell instanceof THREE.Mesh) || !(farShell instanceof THREE.Mesh))
		throw Error("O modelo precisa ser reutilizado para as duas peças");
	expect(nearShell.geometry).toBe(farShell.geometry);
	expect(near.rotation.y).toBeCloseTo(-Math.PI / 2);
	expect(far.scale.x).toBeCloseTo(2);
	expect(far.position.x).toBe(20);

	const camera = new THREE.OrthographicCamera(-3, 3, 4, -4, 0.1, 40);
	const frustum = new THREE.Frustum();
	function lookAt(x: number) {
		camera.position.set(x, 5, 10);
		camera.lookAt(x, 0, 0);
		camera.updateMatrixWorld();
		frustum.setFromProjectionMatrix(
			new THREE.Matrix4().multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		);
		model?.setView(frustum);
	}
	lookAt(0);
	model.tick(CRYPT_BELL_STRIKE_SECONDS);
	expect(nearShell.parent?.rotation.z).toBeGreaterThan(0.15);
	expect(farShell.parent?.rotation.z).toBeCloseTo(0);
	lookAt(20);
	model.tick(CRYPT_BELL_STRIKE_SECONDS);
	expect(farShell.parent?.rotation.z).toBeGreaterThan(0.15);
	lookAt(40);
	expect(model.animating).toBe(false);
	const disposeMaterial = vi.spyOn(nearShell.geometry, "dispose");
	model.dispose();
	expect(disposeMaterial).toHaveBeenCalledOnce();
	expect(scene.children).toHaveLength(0);
});

it("recorta a luz da galeria na porta da cripta e libera o feixe quando ela abre", () => {
	const scene = new THREE.Scene();
	const table = createCryptTable();
	const environment = mountCryptEnvironment(
		scene,
		table,
		({ x, y }) => new THREE.Vector3(x / table.cell, 0, y / table.cell),
		{ mount: vi.fn(), dispose: vi.fn() },
	);
	const galleryLight = scene
		.getObjectsByProperty("name", "crypt-torch-floor-light")
		.find((object) => {
			if (!(object instanceof THREE.Mesh)) return false;
			return object.material.uniforms.center.value.x === 10.1;
		});
	if (!(galleryLight instanceof THREE.Mesh))
		throw Error("A tocha da galeria precisa iluminar o piso.");

	function litAt(x: number, z: number) {
		scene.updateMatrixWorld(true);
		const ray = new THREE.Raycaster(
			new THREE.Vector3(x, 1, z),
			new THREE.Vector3(0, -1, 0),
		);
		return ray.intersectObject(galleryLight ?? scene).length > 0;
	}
	expect(litAt(11.5, 8)).toBe(true);
	expect(litAt(12.5, 8)).toBe(false);
	expect(litAt(10.1, 6.4)).toBe(false);
	const initialGeometry = vi.spyOn(galleryLight.geometry, "dispose");

	environment.updateWalls(
		table.walls.map((wall) =>
			wall.id === "crypt-gate" ? { ...wall, isOpen: true } : wall,
		),
	);
	expect(initialGeometry).toHaveBeenCalledOnce();
	expect(litAt(12.5, 8)).toBe(true);
	expect(litAt(10.1, 6.4)).toBe(false);

	environment.updateWalls(table.walls);
	expect(litAt(12.5, 8)).toBe(false);
	const latestGeometry = vi.spyOn(galleryLight.geometry, "dispose");
	environment.dispose();
	expect(latestGeometry).toHaveBeenCalledOnce();
});
