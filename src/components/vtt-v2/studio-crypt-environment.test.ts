import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { CRYPT_BELL_STRIKE_SECONDS } from "@/lib/vtt/crypt-bell-cue";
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
	expect(batches.map(({ count }) => count)).toEqual([7, 3]);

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
