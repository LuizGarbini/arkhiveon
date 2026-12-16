import * as THREE from "three";
import { expect, it } from "vitest";
import { mountStudioOpenEdge, studioEdgeDistance } from "./studio-open-edge";

const street = Array.from({ length: 20 }, (_, index) => ({
	col: index % 5,
	row: Math.floor(index / 5),
}));

it("mede a distância até a beira do piso e até um vão no meio dele", () => {
	const at = (
		{ distance, width }: ReturnType<typeof studioEdgeDistance>,
		x: number,
		y: number,
	) => distance[Math.floor(y * 4) * width + Math.floor(x * 4)];
	const whole = studioEdgeDistance(street, 5, 4);
	expect(at(whole, 0.1, 2)).toBeCloseTo(0.125);
	expect(at(whole, 2.5, 2)).toBe(1.5);
	const holed = studioEdgeDistance(
		street.filter(({ col, row }) => col !== 2 || row !== 1),
		5,
		4,
	);
	expect(at(holed, 2.5, 2.1)).toBeCloseTo(0.125);
	expect(at(holed, 2.5, 1.5)).toBe(0);
});

it("a bruma fica sob as marcas de jogo, ignora o toque e sai com a cena", () => {
	const scene = new THREE.Scene();
	const edge = mountStudioOpenEdge(
		scene,
		{ width: 200, top: 0, bottom: 160, cell: 40 },
		street,
		{ width: 24, depth: 19.2 },
		new THREE.Color("black"),
	);
	const [bank] = scene.children;
	expect(bank.renderOrder).toBeLessThan(0);
	const hits: THREE.Intersection[] = [];
	bank.raycast(new THREE.Raycaster(), hits);
	expect(hits).toHaveLength(0);
	edge.dispose();
	expect(scene.children).toHaveLength(0);
});
