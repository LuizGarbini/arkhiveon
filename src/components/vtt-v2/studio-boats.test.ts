import * as THREE from "three";
import { expect, it } from "vitest";
import { STUDIO_WATER_SCALE } from "@/lib/vtt/studio-water";
import { mountStudioBoats } from "./studio-boats";

it("balança apenas os barcos na água e dentro da câmera", () => {
	const scene = new THREE.Scene();
	const boats = mountStudioBoats(
		scene,
		{
			width: 20,
			height: 20,
			top: 0,
			bottom: 20,
			water: [[0, 0, STUDIO_WATER_SCALE / 2, STUDIO_WATER_SCALE]],
			furniture: [
				{ kind: "boat", point: { x: 5, y: 10 }, angle: 90, size: 3 },
				{ kind: "boat", point: { x: 15, y: 10 }, angle: 0, size: 3 },
			],
		},
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	if (!boats) throw new Error("Nenhum barco montado");
	const [afloat, ground] = scene.getObjectsByProperty("name", "studio-boat");
	expect(afloat.parent?.rotation.y).toBeCloseTo(-Math.PI / 2);
	expect(afloat.parent?.position.x).toBe(5);
	expect(
		afloat.children.some((part) => part instanceof THREE.InstancedMesh),
	).toBe(true);
	boats.tick(1.3);
	const nextAngle = afloat.rotation.z;
	expect(nextAngle).not.toBe(0);
	expect(ground.rotation.z).toBe(0);

	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
	const view = new THREE.Frustum();
	function frame(x: number) {
		camera.position.set(x, 0, 24);
		camera.updateMatrixWorld();
		view.setFromProjectionMatrix(
			new THREE.Matrix4().multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		);
		boats?.setView(view);
	}
	frame(30);
	expect(boats.animating).toBe(false);
	boats.tick(2.5);
	expect(afloat.rotation.z).toBe(nextAngle);

	frame(5);
	expect(boats.animating).toBe(true);
	boats.tick(2.5);
	expect(afloat.rotation.z).not.toBe(nextAngle);
	boats.dispose();
	expect(scene.children).toHaveLength(0);
});
