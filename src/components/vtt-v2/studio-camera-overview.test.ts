import { Box3, OrthographicCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import { studioTacticalOffset } from "./studio-camera-angle";
import {
	studioArrivalTarget,
	studioOpaqueBounds,
	studioOverviewHeight,
	studioOverviewPose,
} from "./studio-camera-overview";

it("mantém o tabuleiro inteiro na tela em retrato, paisagem e planta tática", () => {
	const bounds = new Box3(new Vector3(-9, 0, -6), new Vector3(5, 2.6, 10));
	const center = bounds.getCenter(new Vector3());
	for (const offset of [new Vector3(3.5, 24, 17), studioTacticalOffset(24)])
		for (const aspect of [0.45, 2.4]) {
			const h = studioOverviewHeight(bounds, center, offset, aspect);
			const camera = new OrthographicCamera(-h * aspect, h * aspect, h, -h);
			camera.position.copy(center).add(offset);
			camera.lookAt(center);
			camera.updateMatrixWorld();
			let edge = 0;
			for (const x of [bounds.min.x, bounds.max.x])
				for (const y of [bounds.min.y, bounds.max.y])
					for (const z of [bounds.min.z, bounds.max.z]) {
						const projected = new Vector3(x, y, z).project(camera);
						edge = Math.max(edge, Math.abs(projected.x), Math.abs(projected.y));
					}
			expect(edge).toBeCloseTo(0.87);
			const target = center.clone().project(camera);
			expect(Math.hypot(target.x, target.y)).toBeLessThan(1e-8);
		}
});

it("enquadra a entrada e a cena mesmo quando a passagem chega pela borda", () => {
	const bounds = new Box3(new Vector3(-10, 0, -5), new Vector3(8, 2.6, 8));
	const center = bounds.getCenter(new Vector3());
	const entrance = new Vector3(bounds.min.x, 0, bounds.min.z);
	for (const offset of [new Vector3(3.5, 24, 17), studioTacticalOffset(24)])
		for (const aspect of [0.45, 2.4]) {
			const h = studioOverviewHeight(bounds, center, offset, aspect);
			const target = studioArrivalTarget(center, entrance, offset, aspect, h);
			expect(target.distanceTo(entrance)).toBeLessThan(
				center.distanceTo(entrance),
			);
			const camera = new OrthographicCamera(-h * aspect, h * aspect, h, -h);
			camera.position.copy(target).add(offset);
			camera.lookAt(target);
			camera.updateMatrixWorld();
			for (const x of [bounds.min.x, bounds.max.x])
				for (const y of [bounds.min.y, bounds.max.y])
					for (const z of [bounds.min.z, bounds.max.z]) {
						const point = new Vector3(x, y, z).project(camera);
						expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(
							1,
						);
					}
		}
});

it("aproxima um interior com margem transparente e preserva uma imagem opaca", () => {
	const size = 12;
	const pixels = new Uint8ClampedArray(size * size * 4);
	for (let y = 2; y < 8; y++)
		for (let x = 4; x < 9; x++) pixels[(y * size + x) * 4 + 3] = 255;
	pixels[3] = 10;
	expect(studioOpaqueBounds(pixels, size, size)).toEqual({
		left: 3 / size,
		right: 10 / size,
		top: 1 / size,
		bottom: 9 / size,
	});
	expect(studioOpaqueBounds(pixels.fill(255), size, size)).toEqual({
		left: 0,
		right: 1,
		top: 0,
		bottom: 1,
	});
	expect(studioOpaqueBounds(pixels.fill(0), size, size)).toBeUndefined();
});

it.each([
	{ width: 320, height: 665 },
	{ width: 844, height: 390 },
])(
	"mantém os oito cantos livres das barras na visão geral de $width × $height",
	(screen) => {
		const bounds = new Box3(new Vector3(-12, 0, -8), new Vector3(12, 2.6, 8));
		const insets = { left: 70, top: 118, right: 8, bottom: 74 };
		const aspect = screen.width / screen.height;
		for (const offset of [new Vector3(3.5, 24, 17), studioTacticalOffset(24)]) {
			for (const arrival of [undefined, new Vector3(12, 0, 8)]) {
				const { target, halfHeight: h } = studioOverviewPose(
					bounds,
					offset,
					arrival,
					screen,
					insets,
				);
				const camera = new OrthographicCamera(
					-h * aspect,
					h * aspect,
					h,
					-h,
					0.1,
					100,
				);
				camera.position.copy(target).add(offset);
				camera.lookAt(target);
				camera.updateMatrixWorld();
				for (const x of [-12, 12])
					for (const y of [0, 2.6])
						for (const z of [-8, 8]) {
							const point = new Vector3(x, y, z).project(camera);
							const px = ((1 + point.x) * screen.width) / 2;
							const py = ((1 - point.y) * screen.height) / 2;
							expect(px).toBeGreaterThanOrEqual(insets.left);
							expect(px).toBeLessThanOrEqual(screen.width - insets.right);
							expect(py).toBeGreaterThanOrEqual(insets.top);
							expect(py).toBeLessThanOrEqual(screen.height - insets.bottom);
						}
			}
		}
	},
);
