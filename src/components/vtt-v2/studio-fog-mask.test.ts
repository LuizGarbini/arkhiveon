import { describe, expect, it } from "vitest";
import {
	studioFogTextureSize,
	studioPaintedFogCoverage,
} from "./studio-fog-mask";

describe("máscara 3D da névoa", () => {
	it("prioriza operações mais recentes, inclusive pinceladas em formas existentes", () => {
		const covered = studioPaintedFogCoverage([
			{
				id: "room",
				type: "rect",
				mode: "reveal",
				x: 30,
				y: 20,
				width: 160,
				height: 130,
			},
			{
				id: "darkness",
				type: "circle",
				mode: "hide",
				x: 90,
				y: 80,
				radius: 35,
			},
			{
				id: "aperture",
				type: "brush",
				mode: "reveal",
				points: [
					{ x: 75, y: 80 },
					{ x: 105, y: 80 },
				],
				brushRadius: 5,
			},
		]);
		expect(covered({ x: 15, y: 70 })).toBe(true);
		expect(covered({ x: 45, y: 70 })).toBe(false);
		expect(covered({ x: 90, y: 65 })).toBe(true);
		expect(covered({ x: 90, y: 80 })).toBe(false);
	});

	it("preserva a proporção e limita o custo das máscaras em mapas grandes", () => {
		expect(studioFogTextureSize(12000, 6000)).toEqual({
			width: 1536,
			height: 768,
		});
		expect(studioFogTextureSize(960, 480)).toEqual({ width: 960, height: 480 });
	});
});
