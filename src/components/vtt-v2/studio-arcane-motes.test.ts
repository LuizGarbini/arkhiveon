import * as THREE from "three";
import { expect, it } from "vitest";
import { AREA_IMPACT_COLOR } from "@/lib/vtt/area-impact";
import { createArcaneMotes } from "./studio-arcane-motes";

function impact(points: number[][], cell = 1) {
	const shape = new THREE.Shape(
		points.map(([x, z]) => new THREE.Vector2(x, -z)),
	);
	const ground = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
	const vertices = ground.getAttribute("position");
	const uv = new THREE.BufferAttribute(new Float32Array(vertices.count * 2), 2);
	for (let i = 0; i < vertices.count; i++) {
		uv.setXY(i, (vertices.getX(i) + 3) / 8, (vertices.getZ(i) + 2) / 6);
	}
	ground.setAttribute("boardUv", uv);
	const uniforms = {
		color: { value: new THREE.Color(AREA_IMPACT_COLOR) },
		origin: { value: new THREE.Vector2() },
		radius: { value: 2.5 },
		progress: { value: 0 },
		fogMask: { value: null as THREE.Texture | null },
		clipFog: { value: false },
	};
	const mesh = createArcaneMotes(ground, uniforms, cell);
	return { uniforms, mesh, ground };
}

it("mantém o lote no recorte em L sem projetar o halo do outro lado da parede", () => {
	const points = [
		[0, 0],
		[4, 0],
		[4, 1],
		[1, 1],
		[1, 4],
		[0, 4],
	];
	const { mesh } = impact(points);
	const {
		instanceCount,
		attributes: { mote },
	} = mesh.geometry;
	expect(mesh.name).toBe("studio-arcane-motes");
	expect(mesh.geometry.index?.count).toBe(6);
	expect(instanceCount).toBeGreaterThan(8);
	expect(instanceCount).toBe(mote.count);
	expect(mesh.raycast).not.toBe(THREE.Mesh.prototype.raycast);
	expect(mesh.material.depthTest).toBe(true);
	expect(mesh.material.depthWrite).toBe(false);
	expect(mesh.material.blending).toBe(THREE.AdditiveBlending);
	let right = false;
	let bottom = false;
	for (let i = 0; i < instanceCount; i++) {
		const x = mote.getX(i);
		const z = mote.getY(i);
		const radius = mote.getZ(i);
		expect(Math.min(x, z, 4 - x, 4 - z)).toBeGreaterThanOrEqual(radius - 1e-6);
		expect(
			Math.hypot(Math.max(0, 1 - x), Math.max(0, 1 - z)),
		).toBeGreaterThanOrEqual(radius - 1e-6);
		if (x > 1) right = true;
		if (z > 1) bottom = true;
	}
	expect(right && bottom).toBe(true);
	expect(impact(points).mesh.geometry.attributes.mote.array).toEqual(
		mote.array,
	);
});

it("compartilha o avanço e a névoa da onda, com UV do tabuleiro e orçamento fixo em uma área grande", () => {
	const { mesh, uniforms } = impact(
		[
			[-4, -4],
			[6, -4],
			[6, 5],
			[-4, 5],
		],
		0.125,
	);
	expect(mesh.geometry.instanceCount).toBeGreaterThan(0);
	expect(mesh.geometry.instanceCount).toBeLessThanOrEqual(72);
	const { mote } = mesh.geometry.attributes;
	for (let i = 0; i < mote.count; i++) {
		expect(mote.getX(i)).toBeGreaterThanOrEqual(-3);
		expect(mote.getX(i)).toBeLessThanOrEqual(5);
		expect(mote.getY(i)).toBeGreaterThanOrEqual(-2);
		expect(mote.getY(i)).toBeLessThanOrEqual(4);
	}
	const transform = mesh.material.uniforms.boardTransform
		.value as THREE.Vector4;
	expect(transform.x).toBeCloseTo(1 / 8);
	expect(transform.y).toBeCloseTo(1 / 6);
	expect(transform.z).toBeCloseTo(3 / 8);
	expect(transform.w).toBeCloseTo(2 / 6);
	uniforms.progress.value = 0.75;
	uniforms.fogMask.value = new THREE.Texture();
	uniforms.clipFog.value = true;
	for (const [key, uniform] of Object.entries(uniforms)) {
		expect(mesh.material.uniforms[key]).toBe(uniform);
	}
});

it("suprime faíscas sem triângulos ou totalmente fora do mapa", () => {
	for (const points of [
		[
			[0, 0],
			[1, 1],
			[2, 2],
		],
		[
			[6, 6],
			[7, 6],
			[7, 7],
		],
	]) {
		const { mesh } = impact(points);
		expect(mesh.visible).toBe(false);
		expect(mesh.geometry.instanceCount).toBe(0);
	}
});
