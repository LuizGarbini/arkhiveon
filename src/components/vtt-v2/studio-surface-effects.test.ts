import * as THREE from "three";
import { expect, it } from "vitest";
import { mountStudioSurfaceEffects } from "./studio-surface-effects";

it("triangula um contorno côncavo e só anima os polígonos visíveis com velocidade positiva", () => {
	const scene = new THREE.Scene();
	const points = [
		{ x: 0.2, y: 0.2 },
		{ x: 0.8, y: 0.2 },
		{ x: 0.5, y: 0.4 },
		{ x: 0.8, y: 0.6 },
		{ x: 0.2, y: 0.6 },
	];
	const effects = mountStudioSurfaceEffects(
		scene,
		{
			width: 20,
			height: 20,
			cell: 1,
			surfaceEffects: [
				{ id: "lava", kind: "lava", points, intensity: 65, speed: 50 },
				{ id: "mist", kind: "mist", points, intensity: 50, speed: 0 },
				{
					id: "incomplete",
					kind: "lava",
					points: points.slice(0, 2),
					intensity: 65,
					speed: 50,
				},
			],
		},
		({ x, y }) => new THREE.Vector3(x, 0, y),
	);
	const [lava, mist] = scene.children;
	if (
		!effects ||
		!(lava instanceof THREE.Mesh) ||
		!(mist instanceof THREE.Mesh)
	)
		throw new Error("Efeitos ausentes");
	expect(scene.children).toHaveLength(2);
	expect(lava.geometry.index.count).toBe(9);
	effects.tick(4);
	expect(lava.material.uniforms.time.value).toBe(2);
	expect(mist.material.uniforms.time.value).toBe(0);
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
	camera.position.set(40, 0, 24);
	camera.updateMatrixWorld();
	effects.setView(
		new THREE.Frustum().setFromProjectionMatrix(
			new THREE.Matrix4().multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		),
	);
	expect(effects.animating).toBe(false);
	effects.tick(6);
	expect(lava.material.uniforms.time.value).toBe(2);
	effects.dispose();
	expect(scene.children).toHaveLength(0);
});
