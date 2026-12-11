import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { VTTWall } from "@/lib/vtt/walls";
import { mountStudioHearths } from "./studio-hearths";

it("ancora a chama na boca da lareira, atualiza o brilho e recorta a porta", () => {
	const scene = new THREE.Scene();
	const dispose = vi.fn();
	const mount = vi.fn(
		(_parent: THREE.Group, _height: number, _phase: number) => ({
			update: (time: number) => ({ heat: time / 2, drift: 0, stretch: 0 }),
			dispose,
		}),
	);
	const hearths = mountStudioHearths(
		scene,
		[
			{ kind: "hearth", point: { x: 3, y: 4 }, size: 2, angle: -90 },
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
	expect(mount).toHaveBeenCalledTimes(2);
	scene.updateMatrixWorld();
	const [wick] = mount.mock.calls[0];
	const wickPosition = wick.getWorldPosition(new THREE.Vector3());
	expect(wickPosition.x).toBeCloseTo(3.24);
	expect(wickPosition.y).toBeCloseTo(0.37);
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
	expect(pool.geometry).toBe(clippedGeometry);

	hearths.updateWalls([{ ...door, isOpen: true }]);
	expect(farthestX()).toBeGreaterThan(5);
	expect(pool.geometry).not.toBe(clippedGeometry);
	hearths.dispose();
	expect(dispose).toHaveBeenCalledTimes(2);
	expect(scene.children).toHaveLength(0);
});
