import { expect, it } from "vitest";
import { TOKEN_FIGURES } from "@/lib/vtt/token-figure";
import { createStudioFigureGeometry } from "./studio-figure-geometry";
import {
	CHEST_JOINT,
	CLOAK_JOINT,
	LEFT_ELBOW,
	LEFT_KNEE,
	RIGHT_ELBOW,
	RIGHT_KNEE,
	STUDIO_FIGURE_JOINTS,
} from "./studio-figure-rig";

it("monta as quatro figuras em malhas coloridas que cabem sobre a base e sob a barra de PV", () => {
	const figures = ["traveler", "scout", "guard", "mystic"] as const;
	const vertexCounts = new Set<number>();
	for (const figure of figures) {
		const geometry = createStudioFigureGeometry(figure);
		geometry.computeBoundingBox();
		const { min, max } = geometry.boundingBox ?? {};
		expect(max?.y).toBeLessThan(0.86); // O corpo parte do topo da base.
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
		expect(model.groups).toHaveLength(0);
		const boneIds = new Set<number>();
		let invalid = false;
		let blended = 0;
		const chest = CHEST_JOINT;
		for (let i = 0; i < pos.count; i++) {
			const id = joints.getX(i);
			const rootWeight = weights.getX(i);
			const blend = weights.getY(i);
			const knee = id === 1 ? LEFT_KNEE : id === 2 ? RIGHT_KNEE : undefined;
			if (rootWeight > 0) boneIds.add(id);
			if (blend > 0) {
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
				!(Math.abs(rootWeight + blend - 1) < 1e-6) ||
				rootWeight < 0 ||
				blend < 0 ||
				(blend > 0 &&
					(knee !== undefined
						? joints.getY(i) !== knee || pos.getY(i) >= 0.216
						: (id !== 0 && id !== CLOAK_JOINT) || joints.getY(i) !== chest)) ||
				((id === 0 || id === CLOAK_JOINT) &&
					pos.getY(i) > 0.445 &&
					blend !== 1) ||
				(knee === undefined && pos.getY(i) < 0.31 && blend !== 0) ||
				weights.getZ(i) !== 0 ||
				weights.getW(i) !== 0
			)
				invalid = true;
		}
		expect(invalid).toBe(false);
		expect(blended).toBeGreaterThan(0);
		expect(boneIds.has(chest)).toBe(true);
		expect(boneIds.has(LEFT_ELBOW) && boneIds.has(RIGHT_ELBOW)).toBe(true);
		if (figure !== "mystic")
			expect(boneIds.has(LEFT_KNEE) && boneIds.has(RIGHT_KNEE)).toBe(true);
		expect(boneIds.has(CLOAK_JOINT)).toBe(true);
		expect(
			[...boneIds].every((id) => id >= 0 && id < STUDIO_FIGURE_JOINTS.length),
		).toBe(true);
		expect(boneIds.has(0) && boneIds.has(3) && boneIds.has(4)).toBe(true);
		model.dispose();
	}
});

it.each(TOKEN_FIGURES)(
	"a malha de $label reutiliza vértices e mantém o limite de 4 mil triângulos",
	({ id }) => {
		const geometry = createStudioFigureGeometry(id);
		const indices = geometry.getIndex();
		if (!indices) throw Error("Faltam os índices da malha");
		const vertices = geometry.getAttribute("position").count;
		expect(indices.count % 3).toBe(0);
		expect(indices.count / 3).toBeLessThan(4000);
		expect(vertices).toBeLessThan(indices.count * 0.75);
		expect(Math.max(...indices.array)).toBeLessThan(vertices);
		expect(geometry.hasAttribute("uv")).toBe(false);
		expect(geometry.groups).toHaveLength(0);
		geometry.dispose();
	},
);
