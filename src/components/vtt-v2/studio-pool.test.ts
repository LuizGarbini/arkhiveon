import { Scene, Vector3 } from "three";
import { expect, it } from "vitest";
import { mountStudioPool, studioPoolMask } from "./studio-pool";

const table = {
	width: 400,
	height: 200,
	top: 100,
	bottom: 200,
	cell: 50,
	// Casas (2,2) e (3,2) do mapa inteiro, na primeira linha do recorte.
	water: [[25000, 50000, 50000, 75000]] as [number, number, number, number][],
};

it("converte as faixas em casas do recorte, com uma casa de folga", () => {
	const { columns, rows, mask } = studioPoolMask(table);
	expect([columns, rows]).toEqual([10, 4]);
	const wet = [...mask].flatMap((value, index) =>
		value ? [[(index % columns) - 1, Math.floor(index / columns) - 1]] : [],
	);
	expect(wet).toEqual([
		[2, 0],
		[3, 0],
	]);
});

it("desenha a poça com a margem em volta e a remove ao descartar", () => {
	const scene = new Scene();
	const pool = mountStudioPool(
		scene,
		table,
		({ x, y }) => new Vector3(x, 0, y),
	);
	// Duas casas e a volta delas: 4 x 3 casas, dois triângulos cada.
	const water = scene.getObjectByName("studio-water");
	expect(water && "geometry" in water).toBe(true);
	expect(
		(
			water as unknown as {
				geometry: { getAttribute: (name: string) => { count: number } };
			}
		).geometry.getAttribute("position").count,
	).toBe(4 * 3 * 6);
	pool?.dispose();
	expect(scene.children).toHaveLength(0);
});
