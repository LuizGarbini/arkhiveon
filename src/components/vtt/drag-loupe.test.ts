// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { loupePlace, loupeZoom } from "./drag-loupe";

const away = (piece: { x: number; y: number }, width = 390, top = 110) => {
	const place = loupePlace(piece, width, top);
	return { ...place, gap: Math.hypot(place.x - piece.x, place.y - piece.y) };
};

it.each([
	{ onde: "no meio", piece: { x: 220, y: 400 } },
	{ onde: "no alto", piece: { x: 220, y: 130 } },
	{ onde: "no canto direito", piece: { x: 380, y: 130 } },
	{ onde: "na borda esquerda", piece: { x: 70, y: 400 } },
])("a lupa $onde não cai sob o dedo nem sai da tela", ({ piece }) => {
	const place = away(piece);
	expect(place.gap).toBeGreaterThanOrEqual(95);
	expect(place.x).toBeGreaterThanOrEqual(52);
	expect(place.x).toBeLessThanOrEqual(390 - 52);
	expect(place.y - 52).toBeGreaterThanOrEqual(110);
	expect(place.labelBottom).toBeGreaterThan(110 + 48 - 1);
});

describe("zoom da lupa", () => {
	it("amplia a peça pequena e deixa a casa da grande caber inteira", () => {
		expect(loupeZoom(20)).toBeGreaterThan(1);
		for (const size of [46, 78, 160])
			expect(size * loupeZoom(size)).toBeLessThanOrEqual(60);
	});
});
