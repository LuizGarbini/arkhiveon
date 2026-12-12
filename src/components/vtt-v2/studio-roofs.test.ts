// @vitest-environment jsdom
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import {
	projectStudioFurniture,
	readStudioFurniture,
} from "@/lib/vtt/studio-furniture";
import { mountStudioRoofs } from "./studio-roofs";

it("preserva as dimensões e recorta apenas o telhado sobre ou diante da miniatura", () => {
	const context = vi
		.spyOn(HTMLCanvasElement.prototype, "getContext")
		.mockReturnValue(null);
	const scene = new THREE.Scene();
	const above = new THREE.Vector3(0, 1, 0);
	const stored = readStudioFurniture([
		{
			kind: "slate-roof",
			size: 0.2,
			aspect: 2,
			angle: 90,
			point: { x: 0.25, y: 0.5 },
		},
		{
			kind: "slate-roof",
			size: 0.2,
			aspect: 1.4,
			angle: 0,
			point: { x: 0.8, y: 0.5 },
		},
		{
			kind: "slate-roof",
			size: 0.2,
			aspect: 8,
			angle: 0,
			point: { x: 0.4, y: 0.5 },
		},
	]);
	const roof = mountStudioRoofs(
		scene,
		projectStudioFurniture(stored ?? [], 100, 50),
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
		5,
	);
	try {
		const group = scene.getObjectByName("studio-roofs");
		if (!roof || !group) throw new Error("Telhados não montados");
		expect(group.children).toHaveLength(2);
		expect(group.children.every(({ visible }) => visible)).toBe(true);
		expect(roof.setVisible(true, [new THREE.Vector3(39, 0, 25)], above)).toBe(
			true,
		);
		expect(group.children.map(({ visible }) => visible)).toEqual([false, true]);
		expect(roof.setVisible(true, [new THREE.Vector3(39, 0, 25)], above)).toBe(
			false,
		);
		expect(roof.setVisible(false, [], above)).toBe(true);
		expect(group.children.map(({ visible }) => visible)).toEqual([
			false,
			false,
		]);
		expect(roof.setVisible(true, [new THREE.Vector3(80, 0, 25)], above)).toBe(
			true,
		);
		expect(group.children.map(({ visible }) => visible)).toEqual([true, false]);
		const outside = new THREE.Vector3(25, 1, 8);
		const acrossRoof = new THREE.Vector3(0, 0.7, 1).normalize();
		expect(roof.setVisible(true, [outside], acrossRoof)).toBe(true);
		expect(group.children.map(({ visible }) => visible)).toEqual([false, true]);
		expect(roof.setVisible(true, [outside], above)).toBe(true);
		expect(group.children.every(({ visible }) => visible)).toBe(true);
		const flying = new THREE.Vector3(25, 26, 25);
		expect(roof.setVisible(true, [flying], above)).toBe(false);
		expect(group.children.every(({ visible }) => visible)).toBe(true);
	} finally {
		roof?.dispose();
		context.mockRestore();
	}
	expect(scene.children).toHaveLength(0);
});
