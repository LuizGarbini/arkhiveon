import { OrthographicCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { studioTacticalOffset } from "./studio-camera-angle";
import {
	type StudioTacticalGrid,
	studioGridVertices,
} from "./studio-tactical-grid";

const grid: StudioTacticalGrid = {
	type: "square",
	size: 40,
	origin: { x: 10, y: 20 },
	color: "white",
	opacity: 0.4,
};
const floor = ({ x, y }: { x: number; y: number }) => new Vector3(x, 0, y);

describe("vista tática 3D", () => {
	it("mantém o norte, o centro e a escala ao olhar a cena de cima", () => {
		const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
		const target = new Vector3(4, 0, 7);
		const offset = studioTacticalOffset(20);
		camera.position.copy(target).add(offset);
		camera.lookAt(target);
		camera.updateMatrixWorld();
		expect(offset.length()).toBeCloseTo(20);
		expect(target.clone().project(camera).x).toBeCloseTo(0);
		expect(target.clone().project(camera).y).toBeCloseTo(0);
		expect(
			target
				.clone()
				.add(new Vector3(2, 0, 0))
				.project(camera).x,
		).toBeCloseTo(0.2);
		expect(
			target
				.clone()
				.add(new Vector3(0, 0, -2))
				.project(camera).y,
		).toBeCloseTo(0.2);
	});

	it("desenha o grid no mesmo deslocamento da planta e respeita o modo sem grade", () => {
		const vertices = studioGridVertices(70, 55, grid, floor);
		expect(vertices).toEqual([
			10, 0.04, 0, 10, 0.04, 55, 50, 0.04, 0, 50, 0.04, 55, 0, 0.04, 20, 70,
			0.04, 20,
		]);
		expect(
			studioGridVertices(70, 55, { ...grid, type: "none" }, floor),
		).toEqual([]);
	});
});
