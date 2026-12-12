import { expect, it } from "vitest";
import { createStudioFigureGeometry } from "./studio-figure-geometry";

it("monta as quatro figuras em malhas coloridas que cabem sobre a base e sob a barra de PV", () => {
	const figures = ["traveler", "scout", "guard", "mystic"] as const;
	const vertexCounts = new Set<number>();
	for (const figure of figures) {
		const geometry = createStudioFigureGeometry(figure);
		geometry.computeBoundingBox();
		const { min, max } = geometry.boundingBox ?? {};
		expect(max?.y).toBeLessThan(0.86); // Mais 0,159 da base, abaixo dos PV.
		expect(min?.x).toBeGreaterThan(-0.319);
		expect(max?.x).toBeLessThan(0.319);
		const positions = geometry.getAttribute("position");
		expect(geometry.getAttribute("color").count).toBe(positions.count);
		expect(geometry.getAttribute("normal").count).toBe(positions.count);
		vertexCounts.add(positions.count);
		geometry.dispose();
	}
	expect(vertexCounts.size).toBe(figures.length);
});
