// @vitest-environment jsdom
import { Mesh, OrthographicCamera, Scene, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { mountStudioRulers } from "./studio-rulers";

it("desenha trechos e pontos no plano, projeta a distância e libera os recursos ao limpar", () => {
	const scene = new Scene();
	const host = document.createElement("div");
	const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 10);
	camera.position.set(0, 4, 2);
	camera.lookAt(0, 0, 0);
	camera.updateMatrixWorld();
	const rulers = mountStudioRulers(
		scene,
		host,
		camera,
		({ x, y }) => new Vector3(x, 0, y),
		1,
	);
	const measurement = {
		startX: -1,
		startY: 0,
		currentX: 0.5,
		currentY: 0,
		waypoints: [
			{ x: -1, y: 0 },
			{ x: 0, y: -1 },
		],
		distance: 4.5,
		unit: "m",
	};
	try {
		rulers.update([{ id: "ana", measurement, author: "Ana" }]);
		rulers.paint();
		const mesh = scene.children[0]?.children[0];
		expect(mesh).toBeInstanceOf(Mesh);
		if (!(mesh instanceof Mesh)) throw new Error("Caminho 3D ausente.");
		expect(mesh.geometry.getAttribute("position").count).toBe(120);
		const disposeGeometry = vi.spyOn(mesh.geometry, "dispose");
		const label = host.querySelector("span");
		expect(label?.textContent).toBe("4,5 m · Ana");
		expect(label?.style.left).toBe("62.5%");

		rulers.update([{ id: "ana", measurement, author: "Ana" }]);
		expect(disposeGeometry).not.toHaveBeenCalled();

		camera.position.x = 4;
		camera.updateMatrixWorld();
		rulers.paint();
		expect(label?.style.display).toBe("none");

		rulers.update([]);
		expect(disposeGeometry).toHaveBeenCalledOnce();
		expect(host.textContent).toBe("");
	} finally {
		rulers.dispose();
	}
	expect(scene.children).toHaveLength(0);
	expect(host.children).toHaveLength(0);
});

it("distingue o registro de movimento da régua com um segmento tracejado", () => {
	const scene = new Scene();
	const host = document.createElement("div");
	const camera = new OrthographicCamera();
	const rulers = mountStudioRulers(
		scene,
		host,
		camera,
		({ x, y }) => new Vector3(x, 0, y),
		1,
	);
	const measurement = {
		startX: 0,
		startY: 0,
		currentX: 2,
		currentY: 0,
		distance: 3,
		unit: "m",
	};
	rulers.update([{ id: "history", measurement, history: true }]);
	const mesh = scene.children[0]?.children[0];
	if (!(mesh instanceof Mesh)) throw Error("Segmento de histórico ausente");
	const vertices = mesh.geometry.getAttribute("position");
	expect(vertices.count).toBe(102);
	expect(vertices.getX(1)).toBeLessThan(vertices.getX(6));
	expect(host.textContent).toBe("Movimento · 3 m");
	rulers.dispose();
});
