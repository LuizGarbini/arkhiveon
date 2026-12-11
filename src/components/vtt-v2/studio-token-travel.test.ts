import { Vector3 } from "three";
import { expect, it } from "vitest";
import { studioTokenTravel } from "./studio-token-travel";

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
