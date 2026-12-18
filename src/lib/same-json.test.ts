import { expect, it } from "vitest";
import { sameJson } from "./same-json";

it("ignora a ordem das chaves e o que some ao gravar, mas não a da lista", () => {
	expect(
		sameJson(
			{ a: 1, b: { c: [1, 2] } },
			{ b: { c: [1, 2] }, a: 1, d: undefined },
		),
	).toBe(true);
	expect(sameJson({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
	expect(sameJson({ a: null }, { a: 0 })).toBe(false);
	expect(sameJson([], {})).toBe(false);
});
