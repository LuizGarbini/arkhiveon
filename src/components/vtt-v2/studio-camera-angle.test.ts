// @vitest-environment jsdom
import { OrthographicCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import {
	createStudioCameraPan,
	createStudioOrbit,
	studioTacticalOffset,
} from "./studio-camera-angle";

it("faz o enquadramento sem mexer na direção, distância e altura da câmera em relação ao alvo", () => {
	const position = new Vector3(6, 15, 10);
	const target = new Vector3(0, 0, 0);
	const offset = position.clone().sub(target);
	const destination = new Vector3(10, 0, -6);
	const pan = createStudioCameraPan(position, target);

	expect(pan.focus(destination, 100, true)).toBe(false);
	expect(pan.active).toBe(true);
	expect(pan.tick(195)).toBe(true);
	expect(target.toArray()).toEqual([5, 0, -3]);
	expect(position.clone().sub(target)).toEqual(offset);
	pan.tick(290);
	expect(target).toEqual(destination);
	expect(position.clone().sub(target)).toEqual(offset);
	expect(pan.active).toBe(false);
});

it("para quando a pessoa assume a câmera e respeita movimento reduzido no modo planta", () => {
	const target = new Vector3();
	const offset = studioTacticalOffset(15);
	const position = offset.clone();
	const pan = createStudioCameraPan(position, target);
	pan.focus(new Vector3(12, 0, 16), 100, true);
	pan.tick(195);
	const manual = target.clone();
	pan.cancel();
	expect(pan.tick(300)).toBe(false);
	expect(target).toEqual(manual);

	const destination = new Vector3(4, 0, 2);
	expect(pan.focus(destination, 340, false)).toBe(true);
	expect(pan.active).toBe(false);
	expect(target).toEqual(destination);
	expect(position.clone().sub(target).distanceTo(offset)).toBeLessThan(1e-9);
});

it("interpola o zoom com a translação, preserva a órbita e aceita conclusão instantânea", () => {
	const target = new Vector3();
	const position = new Vector3(4, 9, 12);
	const offset = position.clone();
	let zoom = 1;
	const camera = createStudioCameraPan(position, target, {
		read: () => zoom,
		write: (value) => {
			zoom = value;
		},
	});
	const center = new Vector3(10, 0, 5);
	camera.focus(center, 100, true, 3);
	camera.tick(195);
	expect(zoom).toBe(2);
	expect(target.toArray()).toEqual([5, 0, 2.5]);
	expect(position.clone().sub(target)).toEqual(offset);

	camera.cancel();
	expect(camera.tick(300)).toBe(false);
	expect(zoom).toBe(2);
	expect(camera.focus(center, 320, false, 3)).toBe(true);
	expect(target).toEqual(center);
	expect(zoom).toBe(3);
	expect(position.clone().sub(target)).toEqual(offset);
});

it.each(["orbit", "tactical"] as const)(
	"mantém sob o cursor o ponto do chão durante o zoom na vista %s",
	(mode) => {
		const camera = new OrthographicCamera(-12, 12, 9, -9, 0.1, 100);
		camera.position.copy(
			mode === "tactical" ? studioTacticalOffset(22) : new Vector3(4, 15, 17),
		);
		const canvas = document.createElement("canvas");
		canvas.getBoundingClientRect = () => new DOMRect(60, 80, 800, 600);
		const orbit = createStudioOrbit(camera, canvas);
		try {
			orbit.screenSpacePanning = mode === "orbit";
			camera.updateMatrixWorld();
			const ground = new Vector3(7, 0, -4);
			const before = ground.clone().project(camera);
			const cursor = {
				clientX: 60 + (1 + before.x) * 400,
				clientY: 80 + (1 - before.y) * 300,
			};
			canvas.dispatchEvent(
				new WheelEvent("wheel", { ...cursor, deltaY: -100, cancelable: true }),
			);
			expect(camera.zoom).toBeGreaterThan(1);
			const after = ground.clone().project(camera);
			expect(after.x).toBeCloseTo(before.x, 2);
			expect(after.y).toBeCloseTo(before.y, 2);
		} finally {
			orbit.dispose();
		}
	},
);
