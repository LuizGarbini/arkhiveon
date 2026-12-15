import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { VTTWall } from "@/lib/vtt/walls";
import { mountStudioHearths } from "./studio-hearths";

it("ancora a chama na boca da lareira, atualiza o brilho e recorta a porta", () => {
	const scene = new THREE.Scene();
	const dispose = vi.fn();
	const update = vi.fn((time: number) => ({
		heat: time / 2,
		drift: 0,
		stretch: 0,
	}));
	const mount = vi.fn(
		(_parent: THREE.Group, _height: number, _phase: number) => ({
			update,
			dispose,
		}),
	);
	const hearths = mountStudioHearths(
		scene,
		[
			{ kind: "hearth", point: { x: 3, y: 4 }, size: 2, angle: -90 },
			{ kind: "blacksmith-forge", point: { x: 10, y: 7 }, size: 2, angle: 0 },
			{ kind: "bed", point: { x: 8, y: 1 }, size: 2, angle: 0 },
		],
		{ width: 12, top: 0, bottom: 9 },
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
		{ mount, dispose: vi.fn() },
	);
	const pool = scene.getObjectByName("Luz da lareira");
	if (!hearths || !(pool instanceof THREE.Mesh))
		throw new Error("Lareira ausente");
	const forge = scene.getObjectByName("Luz da forja");
	expect(forge).toBeInstanceOf(THREE.Mesh);
	const cloud = scene.getObjectByName("Brasas, fagulhas e fumaça da forja");
	if (
		!(cloud instanceof THREE.Points) ||
		!(cloud.material instanceof THREE.ShaderMaterial)
	)
		throw new Error("Partículas da forja ausentes.");
	const sources = cloud.geometry.getAttribute("particle");
	expect(sources.count).toBe(46);
	expect(
		new Set(Array.from({ length: sources.count }, (_, i) => sources.getX(i))),
	).toEqual(new Set([0, 1, 2]));
	expect(mount).toHaveBeenCalledTimes(4);
	scene.updateMatrixWorld();
	const [wick] = mount.mock.calls[0];
	const wickPosition = wick.getWorldPosition(new THREE.Vector3());
	expect(wickPosition.x).toBeCloseTo(3.24);
	expect(wickPosition.y).toBeCloseTo(0.37);
	const [forgeWick] = mount.mock.calls[2];
	const forgePosition = forgeWick.getWorldPosition(new THREE.Vector3());
	expect(forgePosition.y).toBeCloseTo(0.58);
	expect(forgePosition.z).toBeCloseTo(7.24);
	const cloudOrigin = cloud.getWorldPosition(new THREE.Vector3());
	expect(cloudOrigin.y).toBeCloseTo(forgePosition.y);
	expect(cloudOrigin.z).toBeCloseTo(forgePosition.z);
	const door: VTTWall = {
		id: "door",
		sceneId: "inn",
		kind: "door",
		x1: 5,
		y1: 0,
		x2: 5,
		y2: 9,
		isOpen: false,
	};
	const farthestX = () => {
		const geometry = pool.geometry.getAttribute("position");
		return Math.max(
			...Array.from({ length: geometry.count }, (_, index) =>
				geometry.getX(index),
			),
		);
	};
	hearths.updateWalls([door]);
	expect(farthestX()).toBeCloseTo(5);
	const clippedGeometry = pool.geometry;
	hearths.tick(1);
	expect(pool.material.uniforms.brightness.value).toBeGreaterThan(0.72);
	expect(cloud.material.uniforms.heat.value).toBe(0.5);
	expect(cloud.material.uniforms.time.value).toBe(1);
	hearths.setReducedMotion(true);
	expect(cloud.material.uniforms.motion.value).toBe(0);
	expect(pool.geometry).toBe(clippedGeometry);

	hearths.updateWalls([{ ...door, isOpen: true }]);
	expect(farthestX()).toBeGreaterThan(5);
	expect(pool.geometry).not.toBe(clippedGeometry);
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 25);
	const view = new THREE.Frustum();
	const projection = new THREE.Matrix4();
	function aim(x: number) {
		camera.position.set(x, 0, 12);
		camera.updateMatrixWorld();
		view.setFromProjectionMatrix(
			projection.multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		);
		hearths?.setView(view);
	}
	update.mockClear();
	aim(22);
	expect(hearths.animating).toBe(false);
	hearths.tick(2);
	expect(update).not.toHaveBeenCalled();
	expect(cloud.visible).toBe(false);
	expect(cloud.material.uniforms.time.value).toBe(1);
	aim(13);
	expect(hearths.animating).toBe(true);
	hearths.tick(3);
	expect(update).toHaveBeenCalledTimes(2);
	expect(cloud.visible).toBe(true);
	expect(cloud.material.uniforms.time.value).toBe(3);
	hearths.setReducedMotion(false);
	expect(cloud.material.uniforms.motion.value).toBe(1);
	const disposeGeometry = vi.spyOn(cloud.geometry, "dispose");
	const disposeMaterial = vi.spyOn(cloud.material, "dispose");
	hearths.dispose();
	expect(disposeGeometry).toHaveBeenCalledOnce();
	expect(disposeMaterial).toHaveBeenCalledOnce();
	expect(dispose).toHaveBeenCalledTimes(4);
	expect(scene.children).toHaveLength(0);
});

it.each([
	{ kind: "dining" as const, x: 3.92, y: 1.21, z: 5.82, flameHeight: 0.21 },
	{ kind: "altar" as const, x: 4.28, y: 1.12, z: 5.38, flameHeight: 0.28 },
])(
	"gira as duas chamas da peça $kind e conserva uma luz menor que a da lareira",
	({ kind, x, y, z, flameHeight }) => {
		const scene = new THREE.Scene();
		const dispose = vi.fn();
		const mount = vi.fn(
			(_wick: THREE.Group, _height: number, _phase: number) => ({
				update: () => ({ heat: 0.4, drift: 0, stretch: 0 }),
				dispose,
			}),
		);
		const table = mountStudioHearths(
			scene,
			[{ kind, point: { x: 4, y: 6 }, size: 2, angle: 90 }],
			{ width: 12, top: 0, bottom: 12 },
			({ x, y }) => new THREE.Vector3(x, 0, y),
			1,
			{ mount, dispose: vi.fn() },
		);
		expect(mount).toHaveBeenCalledTimes(2);
		scene.updateMatrixWorld();
		const [wick, height] = mount.mock.calls[0];
		const position = wick.getWorldPosition(new THREE.Vector3());
		expect(position.x).toBeCloseTo(x);
		expect(position.y).toBeCloseTo(y);
		expect(position.z).toBeCloseTo(z);
		expect(height).toBeCloseTo(flameHeight);
		const pool = scene.getObjectByName("Luz das velas");
		if (!(pool instanceof THREE.Mesh)) throw new Error("Mesa sem luz");
		expect(pool.material.uniforms.brightness.value).toBeCloseTo(0.34);
		table?.tick(1);
		expect(pool.material.uniforms.brightness.value).toBeLessThan(0.72);
		table?.dispose();
		expect(dispose).toHaveBeenCalledTimes(2);
		expect(scene.children).toHaveLength(0);
	},
);
