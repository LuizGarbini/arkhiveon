import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { impactRibbon } from "./studio-impact-ribbon";

describe("impactRibbon", () => {
	it.each([
		[false, false],
		[true, false],
		[false, true],
	])(
		"cria uma malha afilada e compacta para crítico=%s e erro=%s",
		(critical, missed) => {
			const geometry = impactRibbon(critical, missed);
			const positions = geometry.getAttribute("position");
			const colors = geometry.getAttribute("color");
			expect(colors.count).toBe(positions.count);
			expect(colors.itemSize).toBe(4);
			expect(colors.getW(0)).toBe(0);
			expect(colors.getW(colors.count - 1)).toBe(0);
			let peak = 0;
			for (let i = 0; i < colors.count; i++) {
				const alpha = colors.getW(i);
				expect(alpha).toBeGreaterThanOrEqual(0);
				expect(alpha).toBeLessThanOrEqual(1);
				peak = Math.max(peak, colors.getX(i) * alpha);
			}
			expect(peak).toBeGreaterThan(1);
			const indices = geometry.getIndex()?.array;
			if (!indices) throw new Error("Malha sem índices");
			expect(indices.length).toBeGreaterThan(0);
			expect(indices.length).toBeLessThan(300 * 3);
			const triangle = new THREE.Triangle();
			for (let i = 0; i < indices.length; i += 3) {
				triangle.setFromAttributeAndIndices(
					positions,
					indices[i],
					indices[i + 1],
					indices[i + 2],
				);
				expect(triangle.getArea()).toBeGreaterThan(1e-7);
			}
		},
	);

	it("eleva o arco no lado da miniatura voltado ao atacante", () => {
		for (const critical of [false, true]) {
			const positions = impactRibbon(critical, false).getAttribute("position");
			if (!(positions instanceof THREE.BufferAttribute))
				throw new Error("Posições não contíguas");
			const bounds = new THREE.Box3().setFromBufferAttribute(positions);
			expect(bounds.min.x).toBeGreaterThan(0);
			expect(bounds.min.z).toBeLessThan(-0.5);
			expect(bounds.max.z).toBeGreaterThan(0.5);
			expect(bounds.min.y).toBeGreaterThan(0.1);
			expect(bounds.max.y - bounds.min.y).toBeGreaterThan(0.35);
		}
	});

	it("mantém o rastro do erro ao lado da peça durante a animação", () => {
		const positions = impactRibbon(false, true).getAttribute("position");
		const up = new THREE.Vector3(0, 1, 0);
		const point = new THREE.Vector3();
		for (let frame = 0; frame <= 10; frame++) {
			const t = frame / 10;
			for (let i = 0; i < positions.count; i++) {
				point
					.fromBufferAttribute(positions, i)
					.multiplyScalar(0.86 + 0.41 * t)
					.applyAxisAngle(up, -0.35 + 0.72 * t);
				expect(point.z + 0.88).toBeGreaterThan(0.44);
			}
		}
	});
});
