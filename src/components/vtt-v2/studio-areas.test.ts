import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { mountStudioAreas } from "./studio-areas";

const points = [
	{ x: 0, y: 0 },
	{ x: 3, y: 0 },
	{ x: 3, y: 2 },
	{ x: 0, y: 2 },
	{ x: 0, y: 0 },
];
const area = { id: "area", color: "purple", preview: false, points };

it("distinguishes preview and confirmed boundaries and keeps the pulse on the floor", () => {
	const scene = new THREE.Scene();
	const renderer = mountStudioAreas(
		scene,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	const group = scene.getObjectByName("studio-spell-areas");
	if (!group) throw Error("Area group missing.");
	renderer.update([{ ...area, preview: true }], 0, false);
	const preview = group.children[1];
	if (!(preview instanceof THREE.Mesh)) throw Error("Outline missing.");
	expect(preview.geometry.index.count).toBe(24);
	expect(preview.material.uniforms.dash.value).toBeGreaterThan(0);
	expect(preview.material.depthTest).toBe(true);
	const disposePreview = vi.spyOn(preview.geometry, "dispose");

	renderer.update([area, { ...area, id: "second" }], 100, false);
	expect(disposePreview).toHaveBeenCalledOnce();
	expect(scene.children).toEqual([group]);
	expect(renderer.animating).toBe(true);
	renderer.tick(100);
	const [fill, outline, secondFill] = group.children;
	if (
		!(fill instanceof THREE.Mesh) ||
		!(outline instanceof THREE.Mesh) ||
		!(secondFill instanceof THREE.Mesh)
	)
		throw Error("Area meshes missing.");
	expect(outline.material.uniforms.dash.value).toBe(0);
	expect(fill.material.opacity).toBeCloseTo(0.48);
	expect(secondFill.material.opacity).toBeCloseTo(0.48);

	renderer.update([area], 110, false);
	renderer.tick(291);
	expect(renderer.animating).toBe(false);
	expect(fill.material.opacity).toBeCloseTo(0.23);
	renderer.dispose();
	expect(scene.children).toHaveLength(0);
});

it("skips confirmation motion when the viewer prefers reduced motion", () => {
	const scene = new THREE.Scene();
	const renderer = mountStudioAreas(
		scene,
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
	);
	renderer.update([], 0, true);
	renderer.update([area], 1, true);
	expect(renderer.animating).toBe(false);
	renderer.dispose();
});
