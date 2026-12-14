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
		const setVisible = (
			show: boolean,
			actors: THREE.Vector3[],
			direction: THREE.Vector3,
		) => {
			roof.aim(show, actors, direction);
			return roof.tick(0, true);
		};
		expect(setVisible(true, [new THREE.Vector3(39, 0, 25)], above)).toBe(true);
		expect(group.children.map(({ visible }) => visible)).toEqual([false, true]);
		expect(setVisible(true, [new THREE.Vector3(39, 0, 25)], above)).toBe(false);
		expect(setVisible(false, [], above)).toBe(true);
		expect(group.children.map(({ visible }) => visible)).toEqual([
			false,
			false,
		]);
		expect(setVisible(true, [new THREE.Vector3(80, 0, 25)], above)).toBe(true);
		expect(group.children.map(({ visible }) => visible)).toEqual([true, false]);
		const outside = new THREE.Vector3(25, 1, 8);
		const acrossRoof = new THREE.Vector3(0, 0.7, 1).normalize();
		expect(setVisible(true, [outside], acrossRoof)).toBe(true);
		expect(group.children.map(({ visible }) => visible)).toEqual([false, true]);
		expect(setVisible(true, [outside], above)).toBe(true);
		expect(group.children.every(({ visible }) => visible)).toBe(true);
		const flying = new THREE.Vector3(25, 26, 25);
		expect(setVisible(true, [flying], above)).toBe(false);
		expect(group.children.every(({ visible }) => visible)).toBe(true);
	} finally {
		roof?.dispose();
		context.mockRestore();
	}
	expect(scene.children).toHaveLength(0);
});

it("dissolve só o telhado recortado e volta da opacidade atual ao inverter", () => {
	const context = vi
		.spyOn(HTMLCanvasElement.prototype, "getContext")
		.mockReturnValue(null);
	const scene = new THREE.Scene();
	const roof = mountStudioRoofs(
		scene,
		[
			{
				kind: "slate-roof",
				size: 10,
				aspect: 1,
				angle: 0,
				point: { x: 10, y: 0 },
			},
			{
				kind: "slate-roof",
				size: 10,
				aspect: 1,
				angle: 0,
				point: { x: 30, y: 0 },
			},
		],
		({ x, y }) => new THREE.Vector3(x, 0, y),
		1,
		2,
	);
	try {
		const groups = scene.getObjectByName("studio-roofs");
		if (!groups || !roof) throw Error("Telhados não montados");
		const [left, right] = groups.children;
		const panels = (group: THREE.Object3D) =>
			group.children[0] as THREE.Mesh<
				THREE.PlaneGeometry,
				THREE.MeshStandardMaterial
			>;
		const top = new THREE.Vector3(0, 1, 0);
		const scout = new THREE.Vector3(10, 0, 0);
		roof.tick(0, false);
		roof.aim(true, [scout], top);
		roof.tick(100, false);
		roof.tick(195, false);
		const partial = panels(left).material.opacity;
		expect(partial).toBeGreaterThan(0);
		expect(partial).toBeLessThan(0.5);
		expect(panels(left).material.alphaHash).toBe(true);
		expect(panels(left).castShadow).toBe(false);
		expect(panels(right).material.opacity).toBe(1);
		expect(panels(right).castShadow).toBe(true);
		expect(roof.animating).toBe(true);

		roof.aim(true, [], top);
		roof.tick(195, false);
		expect(panels(left).material.opacity).toBe(partial);
		roof.tick(250, false);
		expect(panels(left).material.opacity).toBeGreaterThan(partial);
		roof.tick(251, true);
		expect(panels(left).material.opacity).toBe(1);
		expect(panels(left).castShadow).toBe(true);
		expect(roof.animating).toBe(false);

		roof.aim(true, [scout], top);
		roof.tick(252, true);
		expect(left.visible).toBe(false);
		expect(right.visible).toBe(true);
		expect(roof.animating).toBe(false);
	} finally {
		roof?.dispose();
		context.mockRestore();
	}
});
