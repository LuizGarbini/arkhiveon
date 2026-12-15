import * as THREE from "three";
import { expect, it } from "vitest";
import { mountStudioBedrock } from "./studio-bedrock";
import {
	buildStudioGroundGrid,
	createStudioGroundField,
	enclosePointLights,
	GROUND_FIELD_REACH,
} from "./studio-ground-field";
import { createCryptTable, tableWall } from "./studio-table-model";

const cell = 40;
const p = (x: number, y: number) => ({ x: x * cell, y: y * cell });
const bounds = { width: 12 * cell, top: 0, bottom: 10 * cell };
const room = [
	tableWall("n", "wall", p(3, 3), p(9, 3)),
	tableWall("e", "wall", p(9, 3), p(9, 7)),
	tableWall("s", "wall", p(9, 7), p(3, 7)),
	tableWall("w1", "wall", p(3, 7), p(3, 6)),
	tableWall("door", "door", p(3, 6), p(3, 4)),
	tableWall("w2", "wall", p(3, 4), p(3, 3)),
];
const project = ({ x, y }: { x: number; y: number }) =>
	new THREE.Vector3(x / cell - 6, 0, y / cell - 5);

function read(
	grid: NonNullable<ReturnType<typeof buildStudioGroundGrid>>,
	x: number,
	y: number,
) {
	const index =
		Math.floor(y * grid.density) * grid.columns + Math.floor(x * grid.density);
	return { inside: grid.inside[index], distance: grid.distance[index] };
}

it("separa o interior fechado do lado de fora, mesmo com a porta aberta", () => {
	for (const isOpen of [false, true]) {
		const grid = buildStudioGroundGrid(
			room.map((wall) => (wall.kind === "door" ? { ...wall, isOpen } : wall)),
			bounds,
			cell,
		);
		if (!grid) throw Error("Campo ausente");
		expect(grid.enclosed).toBe(true);
		expect(read(grid, 6, 5).inside).toBe(1);
		expect(read(grid, 1, 5).inside).toBe(0);
		expect(read(grid, 11, 9).inside).toBe(0);
	}
});

it("mede a distância do rodapé e deixa o vão da porta sem sombra de parede", () => {
	const grid = buildStudioGroundGrid(room, bounds, cell);
	if (!grid) throw Error("Campo ausente");
	expect(read(grid, 6, 3.5).distance).toBeCloseTo(0.5, 0);
	expect(read(grid, 6, 5).distance).toBeCloseTo(2, 0);
	expect(read(grid, 3.05, 5).distance).toBeGreaterThan(0.85);
	expect(Math.max(...grid.distance)).toBeLessThanOrEqual(
		GROUND_FIELD_REACH + 1e-6,
	);
});

it("não altera mapas abertos nem recortes sem recinto", () => {
	expect(
		createStudioGroundField(room.slice(0, 3), bounds, project, cell),
	).toBeUndefined();
	expect(createStudioGroundField([], bounds, project, cell)).toBeUndefined();
	expect(
		createStudioGroundField(room, { ...bounds, width: 0 }, project, cell),
	).toBeUndefined();
});

it("corta a luz pontual fora do recinto no shader da versão instalada do Three", () => {
	const original = THREE.ShaderChunk.lights_fragment_begin;
	const enclosed = enclosePointLights(original);
	expect(enclosed).not.toBe(original);
	expect(enclosed.match(/directLight\.color \*= groundInside/g)).toHaveLength(
		1,
	);
});

it("apoia as salas em rocha que fica abaixo do piso, fora das casas e é descartada", () => {
	const table = createCryptTable();
	const at = ({ x, y }: { x: number; y: number }) =>
		new THREE.Vector3(x / table.cell - 12, 0, y / table.cell - 8);
	const field = createStudioGroundField(table.walls, table, at, table.cell);
	if (!field) throw Error("Campo ausente");
	const scene = new THREE.Scene();
	const bedrock = mountStudioBedrock(scene, field, "rock");
	const rock = scene.getObjectByName("studio-bedrock");
	const rubble = scene.getObjectByName("studio-rubble");
	if (!(rock instanceof THREE.Mesh) || !(rubble instanceof THREE.InstancedMesh))
		throw Error("Terreno ausente");
	rock.geometry.computeBoundingBox();
	expect(rock.geometry.boundingBox?.max.y).toBeLessThan(0);
	expect(rock.material.depthWrite).toBe(true);
	const matrix = new THREE.Matrix4();
	const point = new THREE.Vector3();
	expect(rubble.count).toBeGreaterThan(40);
	for (let index = 0; index < rubble.count; index++) {
		rubble.getMatrixAt(index, matrix);
		point.setFromMatrixPosition(matrix);
		expect(
			read(field.grid, point.x + 12, point.z + 8).inside,
			`pedra ${index}`,
		).toBe(0);
	}
	expect(field.enclosure.min.x).toBeCloseTo(-10, 0);
	expect(field.enclosure.max.z).toBeCloseTo(5, 0);
	bedrock?.dispose();
	field.dispose();
	expect(scene.children).toHaveLength(0);
});

it("trata como exterior o vão cercado por um circuito sem piso", () => {
	const outer = [
		tableWall("on", "wall", p(1, 1), p(11, 1)),
		tableWall("oe", "wall", p(11, 1), p(11, 9)),
		tableWall("os", "wall", p(11, 9), p(1, 9)),
		tableWall("ow", "wall", p(1, 9), p(1, 1)),
	];
	const floor = [];
	for (let row = 1; row < 9; row++)
		for (let col = 1; col < 11; col++)
			if (col < 3 || col >= 9 || row < 3 || row >= 7) floor.push({ col, row });
	const walls = [...outer, ...room];
	const closed = buildStudioGroundGrid(walls, bounds, cell);
	const known = buildStudioGroundGrid(walls, bounds, cell, floor);
	if (!closed || !known) throw new Error("Grade ausente");
	expect(read(closed, 6, 5).inside).toBe(1);
	expect(read(known, 6, 5).inside).toBe(0);
	expect(read(known, 2, 5).inside).toBe(1);
});

it("ilumina como recinto o calçamento diante da porta, fora das paredes", () => {
	const floor = [{ col: 2, row: 5 }];
	const known = buildStudioGroundGrid(room, bounds, cell, floor);
	if (!known) throw new Error("Grade ausente");
	expect(read(known, 2.5, 5.5).inside).toBe(1);
	expect(read(known, 1.5, 5.5).inside).toBe(0);
});
