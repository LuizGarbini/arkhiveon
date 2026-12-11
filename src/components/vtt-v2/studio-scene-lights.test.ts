// @vitest-environment jsdom
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { lightFootprint, type VTTLightSource } from "@/lib/vtt/light-zones";
import type { VTTWall } from "@/lib/vtt/walls";
import { mountStudioSceneLights } from "./studio-scene-lights";

it("interrompe o brilho na porta fechada e o estende quando a mesma porta abre", () => {
	const source: VTTLightSource = {
		id: "torch",
		sceneId: "crypt",
		shape: "circle",
		source: "torch",
		x: 100,
		y: 100,
		radius: 80,
		level: "bright",
	};
	const door: VTTWall = {
		id: "door",
		sceneId: "crypt",
		kind: "door",
		x1: 130,
		x2: 130,
		y1: 20,
		y2: 180,
	};
	const bounds = { width: 300, top: 0, bottom: 200 };
	const maxX = (walls: VTTWall[]) =>
		Math.max(...lightFootprint(source, walls, bounds).map(({ x }) => x));
	expect(maxX([door])).toBeCloseTo(130);
	expect(maxX([{ ...door, isOpen: true }])).toBeCloseTo(180);
});

it("mantém a luz de uma tocha fora da tela enquanto seu brilho alcança a câmera", () => {
	const context = vi
		.spyOn(HTMLCanvasElement.prototype, "getContext")
		.mockReturnValue(null);
	const scene = new THREE.Scene();
	const update = vi.fn(() => ({ heat: 0.5, drift: 0, stretch: 0 }));
	const lights = mountStudioSceneLights(
		scene,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		{ width: 20, top: 0, bottom: 12 },
		1,
		0.5,
		{ mount: () => ({ update, dispose: vi.fn() }), dispose: vi.fn() },
	);
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
	const view = new THREE.Frustum();
	const projection = new THREE.Matrix4();
	function aim(x: number) {
		camera.position.set(x, 0, 15);
		camera.updateMatrixWorld();
		view.setFromProjectionMatrix(
			projection.multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		);
		lights.setView(view);
	}
	try {
		lights.update(
			[
				{
					id: "torch",
					sceneId: "tavern",
					shape: "circle",
					source: "torch",
					x: 6,
					y: 4,
					radius: 5.2,
					level: "bright",
				},
			],
			[],
			false,
		);
		aim(0);
		expect(lights.animating).toBe(true);
		lights.tick(1);
		expect(update).toHaveBeenCalledOnce();
		aim(-4);
		expect(lights.animating).toBe(false);
		lights.tick(2);
		expect(update).toHaveBeenCalledOnce();
		aim(6);
		lights.tick(3);
		expect(update).toHaveBeenCalledTimes(2);
	} finally {
		lights.dispose();
		context.mockRestore();
	}
});
