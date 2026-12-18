import { expect, it } from "vitest";
import { studioElevationInWorld } from "./studio-token-status";

it("mede a altura na escala da cena e limita o excesso visual fora do tabuleiro", () => {
	expect(studioElevationInWorld(3, 0.8)).toBeCloseTo(2.4);
	expect(studioElevationInWorld(0, 0.8)).toBe(0);
	expect(studioElevationInWorld(-3, 0.8)).toBe(0);
	expect(studioElevationInWorld(90, 0.8)).toBe(5);
	expect(studioElevationInWorld(Number.NaN, 0.8)).toBe(0);
});
