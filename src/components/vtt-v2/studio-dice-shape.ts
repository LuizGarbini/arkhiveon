import * as THREE from "three";
import { createD10Geometry } from "../dice-geometry";
import type { TrayDie } from "./studio-dice-model";

export type PhysicalFace = { normal: THREE.Vector3; center: THREE.Vector3 };

export function diceViewportBounds(width: number, height: number) {
	const portrait = height > width;
	const shortestSide = Math.min(width, height);
	const halfWidth = THREE.MathUtils.clamp(shortestSide / 120, 3.2, 6);
	return {
		portrait,
		halfLength: (Math.max(width, height) / shortestSide) * halfWidth,
		halfWidth,
	};
}

export function diceGeometry(sides: TrayDie["sides"], radius: number) {
	switch (sides) {
		case 4:
			return new THREE.TetrahedronGeometry(radius);
		case 6:
			return new THREE.BoxGeometry(radius * 1.24, radius * 1.24, radius * 1.24);
		case 8:
			return new THREE.OctahedronGeometry(radius);
		case 10:
			return createD10Geometry().scale(
				radius / 1.35,
				radius / 1.35,
				radius / 1.35,
			);
		case 12:
			return new THREE.DodecahedronGeometry(radius);
		case 20:
			return new THREE.IcosahedronGeometry(radius);
	}
}

export function diceRadius(count: number) {
	return count <= 2 ? 0.72 : 0.58;
}

export function physicalFaces(geometry: THREE.BufferGeometry): PhysicalFace[] {
	const points = geometry.getAttribute("position");
	const indices = geometry.getIndex();
	const groups: {
		normal: THREE.Vector3;
		center: THREE.Vector3;
		area: number;
	}[] = [];
	const triangle = new THREE.Triangle();
	const sample = new THREE.Vector3();
	const normal = new THREE.Vector3();
	for (let i = 0; i < (indices?.count ?? points.count); i += 3) {
		const vertex = (offset: number) =>
			indices ? indices.getX(i + offset) : i + offset;
		triangle.a.fromBufferAttribute(points, vertex(0));
		triangle.b.fromBufferAttribute(points, vertex(1));
		triangle.c.fromBufferAttribute(points, vertex(2));
		const area = triangle.getArea();
		if (area === 0) continue;
		triangle.getMidpoint(sample);
		triangle.getNormal(normal);
		if (normal.dot(sample) < 0) normal.negate();
		const face = groups.find((group) => group.normal.dot(normal) > 0.99999);
		if (face) {
			face.center.addScaledVector(sample, area);
			face.area += area;
		} else {
			groups.push({
				normal: normal.clone(),
				center: sample.clone().multiplyScalar(area),
				area,
			});
		}
	}
	return groups.map(({ normal, center, area }) => ({
		normal,
		center: center.divideScalar(area),
	}));
}

export function faceLabel(die: TrayDie, value: number) {
	return die.tens ? String(value * 10).padStart(2, "0") : String(value);
}

export function diceLabels(die: TrayDie, upFace: number): string[] {
	const from = die.sides === 10 && die.tens !== undefined ? 0 : 1;
	const values = Array.from({ length: die.sides }, (_, index) => index + from);
	const chosen = values.indexOf(die.landed);
	[values[chosen], values[upFace]] = [values[upFace], values[chosen]];
	return values.map((value) => faceLabel(die, value));
}
