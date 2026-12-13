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
