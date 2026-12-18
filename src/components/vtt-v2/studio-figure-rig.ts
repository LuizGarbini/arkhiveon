import type { TokenFigure } from "@/lib/vtt/token-figure";
export const STUDIO_FIGURE_JOINTS = [
	{ name: "root", position: [0, 0, 0] },
	{ name: "left-leg", position: [-0.071, 0.29, 0] },
	{ name: "right-leg", position: [0.071, 0.29, 0] },
	{ name: "left-arm", position: [-0.143, 0.467, 0.015] },
	{ name: "right-arm", position: [0.143, 0.467, 0.015] },
	{ name: "chest", position: [0, 0.31, 0] },
	{ name: "cloak", position: [0, 0.31, -0.16] },
	{ name: "left-knee", position: [-0.086, 0.158, -0.016] },
	{ name: "right-knee", position: [0.086, 0.158, 0.04] },
	{ name: "left-elbow", position: [-0.178, 0.374, -0.02] },
	{ name: "right-elbow", position: [0.178, 0.374, -0.02] },
] as const;
export const STUDIO_FIGURE_HAND = [0.178, 0.331, 0.095] as const;

export const CLOAK_JOINT = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "cloak",
);
export const CHEST_JOINT = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "chest",
);
export const LEFT_KNEE = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "left-knee",
);
export const RIGHT_KNEE = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "right-knee",
);
export const LEFT_ELBOW = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "left-elbow",
);
export const RIGHT_ELBOW = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "right-elbow",
);
export const BOOT_DEPTH = 0.081;
// O disco termina 0,013 acima do pivô da escultura. Mantenha o mesmo
// encaixe das criaturas para que a troca de corpo não mude sua altura.
export const SOLE_HEIGHT = 0.013;
export function bootCenter(figure: TokenFigure, side: number) {
	return side * (figure === "guard" ? 0.041 : 0.028) + 0.03;
}
