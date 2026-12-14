import { expect, it } from "vitest";
import {
	createStudioFigureGeometry,
	STUDIO_FIGURE_JOINTS,
} from "./studio-figure-geometry";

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

it("preserva a malha única e a ligação dos trajes aos ossos das quatro figuras", () => {
	for (const figure of ["guard", "mystic", "scout", "traveler"] as const) {
		const model = createStudioFigureGeometry(figure);
		const pos = model.getAttribute("position");
		const normal = model.getAttribute("normal");
		const joints = model.getAttribute("skinIndex");
		const weights = model.getAttribute("skinWeight");
		expect(joints.count).toBe(pos.count);
		expect(weights.count).toBe(pos.count);
		expect(pos.count / 3).toBeLessThan(4_000);
		expect(model.groups).toHaveLength(0);
		const boneIds = new Set<number>();
		let invalid = false;
		let blended = 0;
		const chest = STUDIO_FIGURE_JOINTS.findIndex(
			({ name }) => name === "chest",
		);
		for (let i = 0; i < pos.count; i++) {
			const id = joints.getX(i);
			const rootWeight = weights.getX(i);
			const chestWeight = weights.getY(i);
			if (rootWeight > 0) boneIds.add(id);
			if (chestWeight > 0) {
				boneIds.add(joints.getY(i));
				if (rootWeight > 0) blended++;
			}
			if (
				!Number.isFinite(
					pos.getX(i) +
						pos.getY(i) +
						pos.getZ(i) +
						normal.getX(i) +
						normal.getY(i) +
						normal.getZ(i),
				) ||
				!(Math.abs(rootWeight + chestWeight - 1) < 1e-6) ||
				rootWeight < 0 ||
				chestWeight < 0 ||
				(chestWeight > 0 && (id !== 0 || joints.getY(i) !== chest)) ||
				(id === 0 && pos.getY(i) > 0.445 && chestWeight !== 1) ||
				(pos.getY(i) < 0.31 && chestWeight !== 0) ||
				weights.getZ(i) !== 0 ||
				weights.getW(i) !== 0
			)
				invalid = true;
		}
		expect(invalid).toBe(false);
		expect(blended).toBeGreaterThan(0);
		expect(boneIds.has(chest)).toBe(true);
		expect(
			[...boneIds].every((id) => id >= 0 && id < STUDIO_FIGURE_JOINTS.length),
		).toBe(true);
		expect(boneIds.has(0) && boneIds.has(3) && boneIds.has(4)).toBe(true);
		model.dispose();
	}
});
