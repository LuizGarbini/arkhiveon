import * as THREE from "three";
import { expect, it, vi } from "vitest";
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
	// A margem da lava usa a mesma máscara para esfriar em crosta.
	expect(lava.material.uniforms.mistEdge).toBeDefined();
	expect(mist.geometry.getAttribute("uv").count).toBe(points.length);
	const mask: THREE.DataTexture = mist.material.uniforms.mistEdge.value;
	const disposed = vi.fn();
	mask.addEventListener("dispose", disposed);
	const { data, width, height } = mask.image;
	if (!data) throw new Error("Máscara sem dados");
	const sample = (u: number, v: number) =>
		data[Math.floor(v * height) * width + Math.floor(u * width)];
	expect(sample(0.5, 0)).toBe(0);
	expect(sample(0.25, 0.5)).toBe(255);
	expect(sample(0.49, 0.5)).toBeLessThan(sample(0.25, 0.5));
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
	expect(disposed).toHaveBeenCalledOnce();
	expect(scene.children).toHaveLength(0);
});

it("monta chuva, neve e brasas com volume sobre o contorno sem cobrir a reentrância", () => {
	const scene = new THREE.Scene();
	const points = [
		{ x: 0.2, y: 0.2 },
		{ x: 0.8, y: 0.2 },
		{ x: 0.8, y: 0.4 },
		{ x: 0.4, y: 0.4 },
		{ x: 0.4, y: 0.8 },
		{ x: 0.2, y: 0.8 },
	];
	const effects = mountStudioSurfaceEffects(
		scene,
		{
			width: 20,
			height: 20,
			cell: 1,
			surfaceEffects: (["rain", "snow", "embers"] as const).map((kind) => ({
				id: kind,
				kind,
				points,
				intensity: 80,
				speed: 50,
			})),
		},
		({ x, y }) => new THREE.Vector3(x, 0, y),
	);
	const [rain, snow, embers] = scene.children;
	if (
		!effects ||
		!(rain instanceof THREE.LineSegments) ||
		!(snow instanceof THREE.Points) ||
		!(embers instanceof THREE.Points)
	)
		throw new Error("Efeitos atmosféricos ausentes");
	expect(rain.geometry.getAttribute("position").count % 2).toBe(0);
	for (const system of [rain, snow, embers]) {
		const origins = system.geometry.getAttribute("position");
		for (let i = 0; i < origins.count; i++) {
			expect(origins.getX(i) > 8 && origins.getZ(i) > 8).toBe(false);
		}
		expect(system.geometry.boundingSphere.center.y).toBeGreaterThan(0.5);
	}
	effects.tick(4);
	expect(embers.material.uniforms.time.value).toBe(2);
	effects.dispose();
	expect(scene.children).toHaveLength(0);
});
