import { describe, expect, it } from "vitest";
import { buildStudioGroundGrid } from "./studio-ground-field";
import { buildLaidStone, LAID_STONE, layStones } from "./studio-laid-stone";
import { buildRockGround } from "./studio-rock-ground";

/** Diferença média entre linhas vizinhas, dentro do ladrilho e na emenda. */
function seams(pixels: Uint8ClampedArray, size: number) {
	const row = (a: number, b: number) => {
		let sum = 0;
		for (let col = 0; col < size; col++)
			sum += Math.abs(
				pixels[(a * size + col) * 4] - pixels[(b * size + col) * 4],
			);
		return sum / size;
	};
	let inner = 0;
	for (let line = 1; line < size; line++)
		inner = Math.max(inner, row(line - 1, line));
	return { inner, edge: row(size - 1, 0) };
}

describe("pisos pintados", () => {
	it.each(Object.entries(LAID_STONE))(
		"cobre o ladrilho de %s sem buraco nem pedra sobreposta",
		(_, laying) => {
			const { owner, stones, side } = layStones(laying);
			expect(owner.every((id) => id >= 0)).toBe(true);
			expect(
				stones.reduce((sum, { width, height }) => sum + width * height, 0),
			).toBe(side * side);
		},
	);

	it("repete pedra e rocha sem emenda visível e sempre iguais", () => {
		for (const build of [
			() => buildLaidStone(LAID_STONE.slabs, 192),
			() => buildRockGround(192),
		]) {
			const pixels = build();
			const { inner, edge } = seams(pixels, 192);
			expect(edge).toBeLessThanOrEqual(inner * 1.1);
			expect(build()).toEqual(pixels);
		}
	});
});

it("na gruta, a casa de parede pintada atrás do paredão conta como rocha", () => {
	const side = (
		x1: number,
		y1: number,
		x2: number,
		y2: number,
		id: string,
	) => ({
		id,
		x1,
		y1,
		x2,
		y2,
		kind: "wall" as const,
		sceneId: "gruta",
	});
	const square = (from: number, to: number) => [
		side(from, from, to, from, `a${from}`),
		side(to, from, to, to, `b${from}`),
		side(to, to, from, to, `c${from}`),
		side(from, to, from, from, `d${from}`),
	];
	// Um corredor em volta de um miolo de 4 casas, com a beirada do miolo pintada.
	const walls = [...square(1, 11), ...square(4, 8)];
	const floor: { col: number; row: number }[] = [];
	for (let row = 1; row < 11; row++)
		for (let col = 1; col < 11; col++)
			if (col < 5 || col > 6 || row < 5 || row > 6) floor.push({ col, row });
	const at = (carved: boolean) => {
		const grid = buildStudioGroundGrid(
			walls,
			{ width: 12, top: 0, bottom: 12 },
			1,
			floor,
			carved,
		);
		if (!grid) throw new Error("Recinto não montado");
		const sample = (x: number, y: number) =>
			grid.inside[
				Math.floor(y * grid.density) * grid.columns +
					Math.floor(x * grid.density)
			];
		return [sample(2.5, 2.5), sample(4.5, 4.5), sample(6, 6)];
	};
	expect(at(false)).toEqual([1, 1, 1]);
	expect(at(true)).toEqual([1, 0, 0]);
});
