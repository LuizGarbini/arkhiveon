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

it("recorta só as luzes visíveis e adia a atualização de portas fora da câmera", () => {
	const context = vi
		.spyOn(HTMLCanvasElement.prototype, "getContext")
		.mockReturnValue(null);
	const scene = new THREE.Scene();
	const lights = mountStudioSceneLights(
		scene,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		{ width: 100, top: 0, bottom: 50 },
		1,
		1,
		{ mount: () => undefined, dispose: vi.fn() },
	);
	const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 50);
	const view = new THREE.Frustum();
	function aim(x: number) {
		camera.position.set(x, 0, 23);
		camera.updateMatrixWorld();
		view.setFromProjectionMatrix(
			new THREE.Matrix4().multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		);
		return lights.setView(view);
	}
	const sources: VTTLightSource[] = Array.from({ length: 16 }, (_, index) => ({
		id: `torch-${index}`,
		sceneId: "crypt",
		shape: "circle",
		source: "torch",
		x: index < 2 ? 5 + index : 40 + (index - 2) * 4,
		y: 8,
		radius: index < 2 ? 4 : 6,
		level: "bright",
	}));
	const door: VTTWall = {
		id: "door",
		sceneId: "crypt",
		kind: "door",
		x1: 42,
		x2: 42,
		y1: 1,
		y2: 15,
	};
	const nearWall: VTTWall = { ...door, id: "near", x1: 7, x2: 7 };
	try {
		aim(5);
		lights.update(sources, [door, nearWall], true);
		const root = scene.children[0];
		const pools = root.children.filter(
			(
				child,
			): child is THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> =>
				child instanceof THREE.Mesh &&
				child.material instanceof THREE.ShaderMaterial,
		);
		const builtPools = () =>
			pools.filter((pool) => pool.geometry.getAttribute("position"));
		const key = root.children.find(
			(item): item is THREE.PointLight => item instanceof THREE.PointLight,
		);
		const focus = (x: number) =>
			lights.setView(view, new THREE.Vector3(x, 0, 8));
		expect(focus(5.51)).toBe(false);
		expect(focus(6.2)).toBe(true);
		expect(key?.position.x).toBe(6);
		expect(focus(5.49)).toBe(false);
		expect(focus(5)).toBe(true);

		expect(pools).toHaveLength(16);
		expect(builtPools()).toHaveLength(2);
		expect(key?.position.x).toBe(5);
		const nearGeometry = pools[0].geometry;

		lights.update(sources, [{ ...door, isOpen: true }, nearWall], true);
		expect(pools[0].geometry).toBe(nearGeometry);
		expect(builtPools()).toHaveLength(2);

		expect(aim(40)).toBe(true);
		expect(pools[0].visible).toBe(false);
		expect(pools[2].visible).toBe(true);
		expect(key?.position.x).toBe(40);
		expect(builtPools().length).toBeLessThan(16);
		const maxX = (pool: (typeof pools)[number]) => {
			const points = pool.geometry.getAttribute("position");
			return Math.max(
				...Array.from({ length: points.count }, (_, index) =>
					points.getX(index),
				),
			);
		};
		expect(maxX(pools[2])).toBeCloseTo(46);
		lights.update(sources, [door, nearWall], true);
		expect(maxX(pools[2])).toBeCloseTo(42);
		expect(aim(5)).toBe(true);
		expect(pools[0].geometry).toBe(nearGeometry);
	} finally {
		lights.dispose();
		context.mockRestore();
	}
});

it("mantém a arandela na parede e conserva o modelo quando a chama acende", () => {
	const context = vi
		.spyOn(HTMLCanvasElement.prototype, "getContext")
		.mockReturnValue(null);
	const scene = new THREE.Scene();
	const mount = vi.fn(() => ({
		update: vi.fn(() => ({ heat: 0.5, drift: 0, stretch: 0 })),
		dispose: vi.fn(),
	}));
	let wallHeight = 2;
	const lights = mountStudioSceneLights(
		scene,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		{ width: 20, top: 0, bottom: 12 },
		1,
		1,
		{ mount, dispose: vi.fn() },
		() => () => wallHeight,
	);
	const source: VTTLightSource = {
		id: "wall-light",
		sceneId: "crypt",
		shape: "circle",
		source: "sconce",
		x: 6,
		y: 4,
		radius: 4,
		mountAngle: Math.PI / 2,
		level: "dark",
	};
	try {
		lights.update([source], [], false);
		const off = scene.getObjectByName("sconce-fixture");
		if (!(off instanceof THREE.Mesh)) throw new Error("Arandela ausente");
		expect(off.geometry.getAttribute("color").count).toBe(
			off.geometry.getAttribute("position").count,
		);
		const geometry = off.geometry;
		const parent = off.parent;
		expect(parent?.rotation.y).toBeCloseTo(-Math.PI / 2);
		expect(parent?.position.y).toBe(0);
		expect(mount).not.toHaveBeenCalled();
		wallHeight = 0.62;
		lights.syncMounts();
		expect(parent?.position.y).toBeCloseTo(-0.3);
		scene.updateMatrixWorld(true);
		const ray = new THREE.Raycaster(
			new THREE.Vector3(6, 4, 4.1),
			new THREE.Vector3(0, -1, 0),
		);
		expect(lights.hit(ray)).toBe(source.id);

		lights.update([{ ...source, level: "dim" }], [], false);
		const on = scene.getObjectByName("sconce-fixture");
		expect(on).toBeInstanceOf(THREE.Mesh);
		expect(on instanceof THREE.Mesh && on.geometry).toBe(geometry);
		expect(mount).toHaveBeenCalledOnce();
		expect(lights.animating).toBe(true);
	} finally {
		lights.dispose();
		context.mockRestore();
	}
});
