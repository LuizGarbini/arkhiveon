// @vitest-environment jsdom
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import {
	projectStudioFurniture,
	readStudioFurniture,
} from "@/lib/vtt/studio-furniture";
import { mountStudioBridges } from "./studio-bridges";

it("agrupa as duas pontes e mantém o centro do caminho livre de parapeitos", () => {
	const context = vi
		.spyOn(HTMLCanvasElement.prototype, "getContext")
		.mockReturnValue(null);
	const scene = new THREE.Scene();
	const saved = readStudioFurniture([
		{
			kind: "stone-bridge",
			size: 0.3,
			aspect: 0.5,
			angle: 0,
			point: { x: 0.5, y: 0.25 },
		},
		{
			kind: "stone-bridge",
			size: 0.3,
			aspect: 0.5,
			angle: 0,
			point: { x: 0.5, y: 0.75 },
		},
	]);
	const bridges = mountStudioBridges(
		scene,
		projectStudioFurniture(saved ?? [], 100, 80),
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
		5,
	);
	try {
		const root = scene.getObjectByName("studio-bridges");
		if (!root || !bridges) throw new Error("Ponte não montada");
		expect(root.children).toHaveLength(2);
		const transform = new THREE.Matrix4();
		const center = new THREE.Vector3();
		for (const child of root.children) {
			expect(child).toBeInstanceOf(THREE.InstancedMesh);
			const mesh = child as THREE.InstancedMesh;
			expect(mesh.count).toBeGreaterThan(4);
			for (let i = 0; i < mesh.count; i++) {
				mesh.getMatrixAt(i, transform);
				center.setFromMatrixPosition(transform);
				const offset = Math.min(
					Math.abs(center.z - 20),
					Math.abs(center.z - 60),
				);
				expect(offset).toBeGreaterThan(6);
				expect(offset).toBeLessThan(7.5);
			}
		}
	} finally {
		bridges?.dispose();
		context.mockRestore();
	}
	expect(scene.children).toHaveLength(0);
});
