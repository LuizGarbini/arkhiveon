import { expect, it } from "vitest";
import { studioGateways, studioLandmarks } from "./studio-landmark-lights";
import { tableWall } from "./studio-table-model";

const cell = 40;
const inRoom = ({ x, y }: { x: number; y: number }) =>
	x > 80 && x < 400 && y > 80 && y < 320;

it("reconhece a porta da rua nos dois sentidos do segmento e ignora portas internas", () => {
	const street = { x: 240, y: 320 };
	for (const [a, b] of [
		[220, 260],
		[260, 220],
	]) {
		const [gateway, ...rest] = studioGateways(
			[
				tableWall("rua", "door", { x: a, y: 320 }, { x: b, y: 320 }),
				tableWall("quarto", "door", { x: 200, y: 180 }, { x: 200, y: 220 }),
				tableWall("parede", "wall", { x: 80, y: 80 }, { x: 400, y: 80 }),
			],
			inRoom,
			cell,
		);
		expect(rest).toEqual([]);
		expect(gateway).toMatchObject({ id: "rua", center: street });
		expect(gateway.outward.y).toBeCloseTo(1);
	}
});

it("marca a escada e a porta como saída e o sino do santuário como perigo", () => {
	const at = (kind: "stone-stair" | "crypt-bell" | "barrels", x: number) => ({
		id: kind,
		kind,
		point: { x, y: 120 },
		size: 60,
		angle: 0,
	});
	const marks = studioLandmarks(
		{
			cell,
			furniture: [
				at("stone-stair", 120),
				at("crypt-bell", 300),
				at("barrels", 200),
			],
		},
		[{ id: "rua", center: { x: 240, y: 320 }, outward: { x: 0, y: 1 } }],
	);
	expect(marks.map(({ kind, x }) => [kind, x])).toEqual([
		["exit", 120],
		["danger", 300],
		["exit", 240],
	]);
	// A luz entra pelo lado de dentro da porta.
	expect(marks[2].y).toBeLessThan(320);
});
