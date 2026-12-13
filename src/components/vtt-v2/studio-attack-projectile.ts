import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { TableAttackProjectile } from "@/lib/vtt/roll-store";
import type { StudioAttackFeedback } from "./studio-attack-aim";

function projectileGeometry() {
	const parts: THREE.BufferGeometry[] = [];
	const color = new THREE.Color();
	function add(shape: THREE.BufferGeometry, tint: string) {
		const part = shape.index ? shape.toNonIndexed() : shape;
		if (part !== shape) shape.dispose();
		part.deleteAttribute("uv");
		color.set(tint);
		const values = new Float32Array(part.attributes.position.count * 3);
		for (let index = 0; index < values.length; index += 3)
			color.toArray(values, index);
		part.setAttribute("color", new THREE.BufferAttribute(values, 3));
		parts.push(part);
	}
	add(
		new THREE.CylinderGeometry(0.029, 0.024, 0.75, 8).translate(0, -0.565, 0),
		"hsl(30, 42%, 47%)",
	);
	add(
		new THREE.CylinderGeometry(0.043, 0.036, 0.105, 8).translate(0, -0.22, 0),
		"hsl(36, 30%, 47%)",
	);
	add(
		new THREE.ConeGeometry(0.084, 0.205, 4)
			.rotateY(Math.PI / 4)
			.translate(0, -0.1025, 0),
		"hsl(213, 14%, 78%)",
	);
	for (let index = 0; index < 3; index++) {
		const angle = (index * Math.PI * 2) / 3;
		const vane = new THREE.BufferGeometry().setAttribute(
			"position",
			new THREE.Float32BufferAttribute(
				[
					0, -0.67, 0, 0.105, -0.823, 0, 0.083, -0.932, 0, 0, -0.67, 0, 0.083,
					-0.932, 0, 0, -0.924, 0,
				],
				3,
			),
		);
		vane.computeVertexNormals();
		add(
			vane.rotateY(angle),
			index === 0 ? "hsl(11, 60%, 55%)" : "hsl(44, 34%, 72%)",
		);
	}
	const geometry = mergeGeometries(parts);
	for (const part of parts) part.dispose();
	if (!geometry) throw new Error("Não foi possível montar o projétil 3D.");
	return geometry;
}

export function mountStudioAttackProjectile(scene: THREE.Scene, cell: number) {
	const arrowGeometry = projectileGeometry();
	const arrowMaterial = new THREE.MeshStandardMaterial({
		vertexColors: true,
		side: THREE.DoubleSide,
		roughness: 0.62,
		metalness: 0.15,
	});
	const arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
	arrow.name = "studio-attack-projectile";
	arrow.visible = false;
	arrow.raycast = () => {};
	const arrowLength = cell * 0.68;
	arrow.scale.setScalar(arrowLength);

	const orb = new THREE.Group();
	orb.name = "studio-spell-projectile";
	orb.visible = false;
	const energyGeometry = new THREE.IcosahedronGeometry(1, 1);
	const energy = new THREE.MeshBasicMaterial({ toneMapped: false });
	const halo = new THREE.ShaderMaterial({
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		toneMapped: false,
		uniforms: { tint: { value: new THREE.Color() } },
		vertexShader: `
			varying vec3 direction;
			varying vec3 surfaceNormal;
			void main() {
				vec4 at = modelViewMatrix * vec4(position, 1.0);
				direction = -at.xyz;
				surfaceNormal = normalMatrix * normal;
				gl_Position = projectionMatrix * at;
			}
		`,
		fragmentShader: `
			uniform vec3 tint;
			varying vec3 direction;
			varying vec3 surfaceNormal;
			void main() {
				float facing = max(0.0, dot(normalize(surfaceNormal), normalize(direction)));
				gl_FragColor = vec4(tint, pow(facing, 2.6) * 0.48);
				#include <colorspace_fragment>
			}
		`,
	});
	const heart = new THREE.Mesh(energyGeometry, energy);
	const aura = new THREE.Mesh(energyGeometry, halo);
	heart.scale.setScalar(0.48);
	heart.raycast = aura.raycast = () => {};
	orb.add(heart, aura);

	const trailGeometry = new THREE.ConeGeometry(1, 1, 8);
	const trailMaterial = new THREE.MeshBasicMaterial({
		toneMapped: false,
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});
	const trail = new THREE.Mesh(trailGeometry, trailMaterial);
	trail.name = "studio-projectile-trail";
	trail.visible = false;
	trail.raycast = () => {};
	scene.add(arrow, orb, trail);

	const origin = new THREE.Vector3();
	const destination = new THREE.Vector3();
	const targetOffset = new THREE.Vector3();
	const tip = new THREE.Vector3();
	const nock = new THREE.Vector3();
	const center = new THREE.Vector3();
	const tail = new THREE.Vector3();
	const up = new THREE.Vector3(0, 1, 0);
	const direction = new THREE.Vector3();
	let height = 0;
	let critical = false;
	let spell = false;

	function pointAt(output: THREE.Vector3, progress: number) {
		output.lerpVectors(origin, destination, progress);
		output.y += 4 * height * progress * (1 - progress);
	}
	function hide() {
		arrow.visible = false;
		orb.visible = false;
		trail.visible = false;
	}

	return {
		launch(
			attacker: THREE.Object3D,
			target: THREE.Object3D,
			outcome: StudioAttackFeedback["outcome"],
			kind: TableAttackProjectile = true,
		) {
			hide();
			origin.copy(attacker.position).y += attacker.scale.y * 0.55;
			destination.copy(target.position).y += target.scale.y * 0.52;
			const distance = origin.distanceTo(destination);
			direction.subVectors(destination, origin).setY(0).normalize();
			const offset = Math.min(cell * 0.28, distance * 0.22);
			origin.addScaledVector(direction, offset);
			if (outcome === "miss") {
				const lateral = target.scale.x * 0.65 + cell * 0.18;
				destination.x += direction.z * lateral;
				destination.z -= direction.x * lateral;
			} else if (outcome === "targeted") {
				// Sem resultado conhecido, a flecha para antes da miniatura.
				destination.addScaledVector(
					direction,
					-Math.min(target.scale.x * 0.65, distance * 0.35),
				);
			}
			targetOffset.subVectors(destination, target.position);
			spell = kind === "spell";
			height = THREE.MathUtils.clamp(
				distance * (spell ? 0.045 : 0.082),
				0,
				cell * (spell ? 0.45 : 0.72),
			);
			critical = outcome === "critical";
			if (spell) {
				energy.color.set(
					critical ? "hsl(280, 100%, 89%)" : "hsl(196, 100%, 89%)",
				);
				halo.uniforms.tint.value.set(
					critical ? "hsl(282, 90%, 62%)" : "hsl(202, 94%, 61%)",
				);
				trailMaterial.color.copy(halo.uniforms.tint.value);
				return THREE.MathUtils.clamp(180 + (distance / cell) * 15, 200, 430);
			}
			trailMaterial.color.set(
				critical ? "hsl(278, 94%, 79%)" : "hsl(39, 85%, 76%)",
			);
			return THREE.MathUtils.clamp(135 + (distance / cell) * 13, 150, 300);
		},
		paint(
			progress: number,
			target: THREE.Object3D,
			covered: (point: THREE.Vector3) => boolean,
		) {
			destination.copy(target.position).add(targetOffset);
			pointAt(tip, progress);
			direction.subVectors(destination, origin);
			direction.y += 4 * height * (1 - 2 * progress);
			if (direction.lengthSq() < 0.000001) {
				hide();
				return;
			}
			direction.normalize();
			const bodyLength =
				(spell ? cell * 0.24 : arrowLength) * Math.min(1, progress * 12);
			nock.copy(tip).addScaledVector(direction, -bodyLength);
			center.lerpVectors(tip, nock, 0.5);
			const visible = !covered(tip) && !covered(nock) && !covered(center);
			arrow.visible = !spell && visible;
			orb.visible = spell && visible;
			if (orb.visible) {
				orb.position.copy(tip);
				orb.rotation.set(progress * 5, progress * 8, progress * 3);
				const pulse = 1 + Math.sin(progress * Math.PI * 7) * 0.075;
				orb.scale.setScalar(cell * (critical ? 0.31 : 0.25) * pulse);
			}
			if (arrow.visible) {
				arrow.position.copy(tip);
				arrow.quaternion.setFromUnitVectors(up, direction);
				arrow.scale.set(arrowLength, tip.distanceTo(nock), arrowLength);
			}

			pointAt(tail, Math.max(0, progress - (spell ? 0.29 : 0.22)));
			trail.position.lerpVectors(tail, tip, 0.5);
			direction.subVectors(tip, tail);
			const length = direction.length();
			trail.visible =
				visible && length > 0.001 && !covered(tail) && !covered(trail.position);
			if (!trail.visible) return;
			trailMaterial.opacity = (critical ? 0.48 : 0.26) * (1 - progress * 0.56);
			trail.quaternion.setFromUnitVectors(up, direction.normalize());
			const radius = cell * (spell ? 0.071 : critical ? 0.048 : 0.028);
			trail.scale.set(radius, length, radius);
		},
		hide,
		dispose() {
			arrow.removeFromParent();
			trail.removeFromParent();
			orb.removeFromParent();
			energyGeometry.dispose();
			energy.dispose();
			halo.dispose();
			arrowGeometry.dispose();
			arrowMaterial.dispose();
			trailGeometry.dispose();
			trailMaterial.dispose();
		},
	};
}
