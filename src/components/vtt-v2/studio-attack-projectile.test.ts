import * as THREE from "three";
import { expect, it } from "vitest";
import { mountStudioAttackProjectile } from "./studio-attack-projectile";

it("orienta a flecha pelo arco e recorta a flecha e o rastro pela névoa", () => {
	const scene = new THREE.Scene();
	const attacker = new THREE.Group();
	const target = new THREE.Group();
	target.position.set(6, 0, 0);
	const control = mountStudioAttackProjectile(scene, 1);
	const arrow = scene.getObjectByName("studio-attack-projectile");
	const trace = scene.getObjectByName("studio-projectile-trail");
	if (!(arrow instanceof THREE.Mesh) || !(trace instanceof THREE.Mesh)) {
		throw new Error("Projétil sem malhas.");
	}
	const position = arrow.geometry.getAttribute("position");
	const colors = arrow.geometry.getAttribute("color");
	expect(colors.count).toBe(position.count);
	expect(position.count).toBeGreaterThan(100);

	control.launch(attacker, target, "critical");
	control.paint(0.22, target, () => false);
	expect(arrow.visible).toBe(true);
	const forward = new THREE.Vector3(0, 1, 0).applyQuaternion(arrow.quaternion);
	expect(forward.x).toBeGreaterThan(0.9);
	expect(forward.y).toBeGreaterThan(0);
	control.paint(0.78, target, () => false);
	forward.set(0, 1, 0).applyQuaternion(arrow.quaternion);
	expect(forward.y).toBeLessThan(0);
	expect(trace.visible).toBe(true);

	const head = arrow.position.x;
	control.paint(
		0.78,
		target,
		(point) => point.x > head - 0.8 && point.x < head - 0.3,
	);
	expect(arrow.visible).toBe(false);
	expect(trace.visible).toBe(false);

	control.launch(attacker, target, "targeted");
	control.paint(1, target, () => false);
	expect(arrow.position.x).toBeLessThan(target.position.x);
	control.launch(attacker, target, "miss");
	control.paint(1, target, () => false);
	expect(arrow.position.z).toBeLessThan(target.position.z);
	control.dispose();
	expect(scene.children).toHaveLength(0);
});

it("reutiliza o rastro e o reflexo ao longo do arco e respeita a máscara da mesa", () => {
	const scene = new THREE.Scene();
	const attacker = new THREE.Group();
	const target = new THREE.Group();
	target.position.set(8, 0, 0);
	const control = mountStudioAttackProjectile(scene, 1, {
		width: 14,
		depth: 8,
	});
	const orb = scene.getObjectByName("studio-spell-projectile");
	const wake = scene.getObjectByName("studio-spell-filaments");
	const reflection = scene.getObjectByName("studio-spell-reflection");
	const shell = orb?.children[0];
	if (
		!orb ||
		!(shell instanceof THREE.Mesh) ||
		!(wake instanceof THREE.Mesh) ||
		!(reflection instanceof THREE.Mesh)
	)
		throw new Error("Efeito incompleto.");
	const fog = new THREE.Texture();
	const materials = [shell.material, wake.material, reflection.material];
	const uniforms = wake.material.uniforms;
	control.setFogMask(fog);
	for (const material of materials) {
		expect(material.uniforms.fogMask.value).toBe(fog);
		expect(material.uniforms.clipFog.value).toBe(true);
		expect(material.uniforms.boardSize.value.toArray()).toEqual([14, 8]);
	}
	const ribbons = wake.geometry;
	const parts = [orb, wake, reflection];
	const visible = () => parts.map((part) => part.visible);
	const hidden = [false, false, false];
	expect(visible()).toEqual(hidden);
	control.launch(attacker, target, "hit", "spell");
	control.paint(0.15, target, () => false, 0.03);
	expect(visible()).toEqual([true, true, true]);
	expect(uniforms.span.value).toBe(0.15);
	expect(uniforms.pixel.value).toBe(0.03);
	const launch = orb.position.clone();
	const initialLight = uniforms.poolFade.value;
	target.position.z = 1;
	control.paint(0.5, target, () => false, 0.03);
	expect(orb.position.y).toBeGreaterThan(launch.y);
	expect(orb.position.x).toBeGreaterThan(launch.x);
	expect(reflection.position.x).toBeCloseTo(orb.position.x);
	expect(reflection.position.z).toBeCloseTo(0.5);
	expect(uniforms.poolFade.value).toBeLessThan(initialLight);
	expect(uniforms.destination.value.z).toBe(1);
	expect(uniforms.span.value).toBeLessThan(0.5);
	control.paint(0.6, target, () => true);
	expect(visible()).toEqual(hidden);
	control.setFogMask(null);
	control.launch(attacker, target, "critical", "spell");
	control.paint(0.7, target, () => false);
	expect(wake.geometry).toBe(ribbons);
	expect(uniforms.clipFog.value).toBe(false);
	expect(uniforms.fogMask.value).toBeNull();
	expect(uniforms.strength.value).toBeGreaterThan(1);
	control.launch(attacker, target, "targeted");
	control.paint(0.4, target, () => false);
	expect(visible()).toEqual(hidden);
	expect(scene.getObjectByName("studio-attack-projectile")?.visible).toBe(true);
	const disposed: string[] = [];
	for (const resource of [
		...materials,
		shell.geometry,
		ribbons,
		reflection.geometry,
		fog,
	])
		resource.addEventListener("dispose", () => disposed.push(resource.uuid));
	control.dispose();
	expect(new Set(disposed).size).toBe(6);
	expect(disposed).not.toContain(fog.uuid);
	expect(scene.children).toHaveLength(0);
	fog.dispose();
});

it("faz a luz crescer no ponto de conjuração e inicia o voo dali sem rastro prematuro", () => {
	const scene = new THREE.Scene();
	const caster = new THREE.Group();
	const target = new THREE.Group();
	target.position.x = 5;
	const control = mountStudioAttackProjectile(scene, 1);
	const orb = scene.getObjectByName("studio-spell-projectile");
	const wake = scene.getObjectByName("studio-spell-filaments");
	const reflection = scene.getObjectByName("studio-spell-reflection");
	if (!orb || !wake || !reflection) throw new Error("Magia ausente.");
	const anchor = new THREE.Vector3(0.35, 0.73, 0.13);
	control.charge(anchor, 0.25, false, () => false);
	expect(orb.visible).toBe(true);
	expect(reflection.visible).toBe(true);
	expect(wake.visible).toBe(false);
	const small = orb.scale.x;
	control.charge(anchor, 0.6, false, () => true);
	expect(orb.visible).toBe(false);
	expect(reflection.visible).toBe(false);
	control.charge(anchor, 1, false, () => false);
	const full = orb.scale.x;
	expect(full).toBeGreaterThan(small);
	expect(orb.position).toEqual(anchor);
	control.launch(caster, target, "hit", "spell", anchor);
	const origin = anchor.clone();
	anchor.set(10, 0, 10);
	control.paint(0, target, () => false);
	expect(orb.position).toEqual(origin);
	expect(orb.scale.x).toBeCloseTo(full);
	expect(wake.visible).toBe(false);
	control.paint(0.15, target, () => false);
	expect(wake.visible).toBe(true);
	expect(orb.position.x).toBeGreaterThan(origin.x);
	control.dispose();
});
