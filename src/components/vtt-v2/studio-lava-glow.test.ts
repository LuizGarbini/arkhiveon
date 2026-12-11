import * as THREE from "three";
import { expect, it } from "vitest";
import type { VTTWall } from "@/lib/vtt/walls";
import { mountStudioLavaGlow } from "./studio-lava-glow";

it("recorta o brilho pela porta e pausa sua pulsação fora do quadro", () => {
	const scene = new THREE.Scene();
	const glow = mountStudioLavaGlow(
		scene,
		{
			width: 20,
			height: 20,
			top: 0,
			bottom: 20,
			cell: 1,
			surfaceEffects: [
				{
					id: "lake",
					kind: "lava",
					points: [
						{ x: 0.3, y: 0.4 },
						{ x: 0.52, y: 0.4 },
						{ x: 0.52, y: 0.6 },
						{ x: 0.3, y: 0.6 },
					],
					intensity: 90,
					speed: 60,
				},
			],
		},
		({ x, y }) => new THREE.Vector3(x, 0, y),
	);
	const light = scene.getObjectByName("studio-lava-glow-lake-0");
	if (!glow || !(light instanceof THREE.Mesh))
		throw new Error("Reflexo ausente");
	const door: VTTWall = {
		id: "door",
		sceneId: "test",
		kind: "door",
		x1: 10,
		y1: 3,
		x2: 10,
		y2: 17,
		isOpen: false,
	};
	glow.updateWalls([door]);
	light.geometry.computeBoundingBox();
	expect(light.geometry.boundingBox.max.x).toBeLessThanOrEqual(10.001);

	glow.updateWalls([{ ...door, isOpen: true }]);
	light.geometry.computeBoundingBox();
	expect(light.geometry.boundingBox.max.x).toBeGreaterThan(10.5);
	glow.tick(3);
	const lastBrightness = light.material.uniforms.brightness.value;
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
	camera.position.set(35, 0, 25);
	camera.updateMatrixWorld();
	glow.setView(
		new THREE.Frustum().setFromProjectionMatrix(
			new THREE.Matrix4().multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		),
	);
	expect(glow.animating).toBe(false);
	glow.tick(6);
	expect(light.material.uniforms.brightness.value).toBe(lastBrightness);
	glow.dispose();
	expect(scene.children).toHaveLength(0);
});
