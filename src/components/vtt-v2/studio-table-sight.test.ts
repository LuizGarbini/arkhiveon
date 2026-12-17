import { expect, it } from "vitest";
import { isExplored } from "@/lib/vtt/explored";
import { pointInPolygon } from "@/lib/vtt/vision";
import { createCryptTable } from "./studio-table-model";
import { rememberSight, sightOutline, tableSight } from "./studio-table-sight";

const scene = createCryptTable();
const scout = scene.tokens[0].point;
const warden = scene.tokens[1].point;
const opened = {
	...scene,
	walls: scene.walls.map((wall) =>
		wall.kind === "door" ? { ...wall, isOpen: true } : wall,
	),
};

it("o portão fechado esconde o guardião e o aberto o revela", () => {
	expect(pointInPolygon(warden, tableSight(scene, scout))).toBe(false);
	expect(pointInPolygon(warden, tableSight(opened, scout))).toBe(true);
});

it("o que foi visto continua conhecido depois que a porta fecha", () => {
	const outline = (value: typeof scene) =>
		sightOutline(value, scout, tableSight(value, scout));
	const before = rememberSight(scene, null, [outline(scene)]);
	const after = rememberSight(scene, before, [outline(opened)]);
	const at = ({ grid }: typeof before) =>
		isExplored(
			grid,
			Math.floor((warden.y - scene.top) / grid.cell) * grid.cols +
				Math.floor(warden.x / grid.cell),
		);
	expect(at(before)).toBe(false);
	expect(at(after)).toBe(true);
	expect(rememberSight(scene, after, [outline(scene)])).toBe(after);
});
