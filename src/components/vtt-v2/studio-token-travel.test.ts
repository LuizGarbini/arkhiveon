import { Vector3 } from "three";
import { expect, it } from "vitest";
import { studioTokenTravel, travelFacing } from "./studio-token-travel";

it("anima pelo vértice do caminho e ignora uma rota que já chegou ao destino", () => {
	const project = ({ x, y }: { x: number; y: number }) => new Vector3(x, 0, y);
	const path = [
		{ x: 0, y: 0 },
		{ x: 0, y: 1 },
		{ x: 1, y: 1 },
	];
	const start = project(path[0]);
	const end = project(path[2]);
	const travel = studioTokenTravel(path, start, end, undefined, project, 1);
	expect(travel?.curve.getPoint(0.25)).toEqual(new Vector3(0, 0, 0.5));
	expect(travel?.curve.getPoint(0.5)).toEqual(new Vector3(0, 0, 1));
	expect(travel?.curve.getPoint(0.75)).toEqual(new Vector3(0.5, 0, 1));
	expect(studioTokenTravel(path, end, end, undefined, project, 1)).toBeNull();
});

const project = ({ x, y }: { x: number; y: number }) => new Vector3(x, 0, y);

it("dobra em torno do vértice sem atravessar a parede nem depender do quadro anterior", () => {
	const path = [
		{ x: 0, y: 0 },
		{ x: 0, y: 2 },
		{ x: 2, y: 2 },
	];
	const move = studioTokenTravel(
		path,
		project(path[0]),
		project(path[2]),
		undefined,
		project,
		1,
	);
	if (!move) throw Error("Rota ausente");
	expect(move.heading(0.5)).toBeCloseTo(Math.PI / 4);
	expect(move.heading(0.49)).toBeLessThan(Math.PI / 4);
	expect(move.heading(0.51)).toBeGreaterThan(Math.PI / 4);
	expect(move.heading(0)).toBe(0);
	expect(move.heading(1)).toBeCloseTo(Math.PI / 2);
	for (let i = 0; i <= 100; i++) {
		const p = move.curve.getPoint(i / 100);
		expect(p.x === 0 || p.z === 2).toBe(true);
	}
});

it("encadeia ordens a partir do ponto visível e mantém as curvas que faltam", () => {
	const path = [
		{ x: 0, y: 0 },
		{ x: 0, y: 2 },
		{ x: 2, y: 2 },
	];
	const stop = project(path[2]);
	const travel = studioTokenTravel(
		path,
		project(path[0]),
		stop,
		undefined,
		project,
		1,
	);
	if (!travel) throw Error("Rota ausente");
	const next = [path[2], { x: 2, y: 4 }, { x: 3, y: 4 }];
	const progress = 0.25;
	const visible = travel.curve.getPoint(progress);
	const move = studioTokenTravel(
		next,
		visible,
		project(next[2]),
		stop,
		project,
		1,
		{ travel, progress },
	);
	if (!move) throw Error("Segunda rota ausente");
	expect(move.curve.getLength()).toBeCloseTo(6);
	expect(move.curve.getPoint(0)).toEqual(visible);
	expect(move.curve.getPoint(1 / 6)).toEqual(project(path[1]));
	expect(move.curve.getPoint(0.5)).toEqual(stop);
	expect(move.curve.getPoint(1)).toEqual(project(next[2]));
	expect(travel.remaining(0.75)).toEqual([stop]);
	expect(
		studioTokenTravel(next, visible, project(next[2]), undefined, project, 1),
	).toBeNull();
});

it("o giro pela fronteira de 180 graus percorre o arco curto", () => {
	const a = Math.PI - 0.16,
		b = -Math.PI + 0.16;
	expect(travelFacing(a, b, undefined, 0, 160)).toBe(a);
	expect(travelFacing(a, b, undefined, 37.5, 160)).toBeCloseTo(Math.PI);
	expect(travelFacing(0, 0, 90, 160, 160)).toBeCloseTo(Math.PI / 2);
	expect(travelFacing(0, 0, NaN, 160, 160)).toBe(0);
});

it("uma caminhada reta também leva em conta o comprimento e não se repete na chegada", () => {
	const path = [
		{ x: 0, y: 0 },
		{ x: 4, y: 0 },
	];
	const destination = project(path[1]);
	const travel = studioTokenTravel(
		path,
		project(path[0]),
		destination,
		undefined,
		project,
		1,
	);
	expect(travel?.duration).toBe(600);
	expect(travel?.curve.getPoint(0.5).x).toBeCloseTo(2);
	expect(
		studioTokenTravel(path, destination, destination, undefined, project, 1),
	).toBeNull();
});
