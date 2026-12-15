import type { TokenFigure } from "@/lib/vtt/token-figure";
export const STUDIO_FIGURE_JOINTS = [
	{ name: "root", position: [0, 0, 0] },
	{ name: "left-leg", position: [-0.071, 0.29, 0] },
	{ name: "right-leg", position: [0.071, 0.29, 0] },
	{ name: "left-arm", position: [-0.143, 0.467, 0.015] },
	{ name: "right-arm", position: [0.143, 0.467, 0.015] },
	{ name: "chest", position: [0, 0.31, 0] },
	{ name: "cloak", position: [0, 0.31, -0.16] },
] as const;
export const STUDIO_FIGURE_HAND = [0.178, 0.331, 0.095] as const;

export const CLOAK_JOINT = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "cloak",
);
export const CHEST_JOINT = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "chest",
);
export const BOOT_DEPTH = 0.081;
export const SOLE_HEIGHT = 0.001;
export function bootCenter(figure: TokenFigure, side: number) {
	return side * (figure === "guard" ? 0.041 : 0.028) + 0.03;
}
