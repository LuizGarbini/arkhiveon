import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { OWN_FX } from "@/lib/vtt/spell-fx/own";
import { mountStudioSpellFx } from "./studio-spell-fx";

const place = {
	origin: [0, 0.8, 0] as const,
	targets: [[4, 0.6, 1] as const],
	seed: 3,
};
const cast = (id: string) => ({
	id,
	fx: OWN_FX.fireball,
	scene: place,
	startedAt: 1000,
});

describe("magias na mesa 3D", () => {
	it("desenha, termina sozinha e devolve geometria e material", () => {
		const scene = new THREE.Scene();
		const effects = mountStudioSpellFx(scene, 1);
		const group = scene.getObjectByName("studio-spell-fx") as THREE.Group;
		const meshes = group.children as THREE.Mesh<
			THREE.BufferGeometry,
			THREE.ShaderMaterial
		>[];
		const released = vi.fn();
		for (const { geometry, material } of meshes) {
			geometry.addEventListener("dispose", released);
			material.addEventListener("dispose", released);
		}
		effects.play(cast("a"));
		effects.tick(2250);
		expect(group.visible).toBe(true);
		expect(meshes.some((mesh) => mesh.visible)).toBe(true);
		effects.tick(1000 + OWN_FX.fireball.duration(place));
		expect(effects.animating).toBe(false);
		expect(group.visible).toBe(false);
		effects.dispose();
		expect(released).toHaveBeenCalledTimes(meshes.length * 2);
		expect(scene.children).toEqual([]);
	});

	it("uma sequência de magias não cria malhas nem acumula sem limite", () => {
		const scene = new THREE.Scene();
		const effects = mountStudioSpellFx(scene, 1);
		const before = scene.children[0]?.children.length;
		for (let i = 0; i < 30; i++) effects.play(cast(`m${i}`));
		effects.tick(2250);
		expect(scene.children[0]?.children.length).toBe(before);
		effects.stop();
		expect(effects.animating).toBe(false);
		effects.dispose();
	});

	it("risco no chão e traço no ar saem em malhas separadas, sem perder nenhum", () => {
		const scene = new THREE.Scene();
		const effects = mountStudioSpellFx(scene, 1);
		const fx = OWN_FX["burning-hands"];
		effects.play({ ...cast("a"), fx });
		effects.tick(1000 + fx.still(place));
		const meshes = scene.children[0]?.children as THREE.Mesh[];
		const strokes = meshes.filter(({ geometry }) =>
			geometry.hasAttribute("tangentDir"),
		);
		expect(strokes).toHaveLength(2);
		for (const { geometry } of strokes)
			expect(geometry.drawRange.count).toBeGreaterThan(0);
		expect(strokes[0]?.geometry.getAttribute("position")).toBe(
			strokes[1]?.geometry.getAttribute("position"),
		);
		effects.dispose();
	});

	it("a magia respeita a névoa e nunca recebe o toque da miniatura", () => {
		const scene = new THREE.Scene();
		const effects = mountStudioSpellFx(scene, 1, { width: 10, depth: 10 });
		const mask = new THREE.Texture();
		effects.setFogMask(mask);
		const meshes = scene.children[0]?.children as THREE.Mesh<
			THREE.BufferGeometry,
			THREE.ShaderMaterial
		>[];
		for (const { material } of meshes) {
			expect(material.uniforms.clipFog?.value).toBe(true);
			expect(material.uniforms.fogMask?.value).toBe(mask);
			expect(material.fragmentShader).toContain("clipSpell();");
		}
		effects.play(cast("a"));
		effects.tick(2250);
		const ray = new THREE.Raycaster(
			new THREE.Vector3(4, 10, 1),
			new THREE.Vector3(0, -1, 0),
		);
		expect(ray.intersectObjects(scene.children, true)).toEqual([]);
		effects.dispose();
	});
});
