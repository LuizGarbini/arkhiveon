import { expect, it } from "vitest";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import type { VTTWall } from "@/lib/vtt/walls";
import { studioLightFootprint } from "./studio-scene-lights";

it("interrompe o brilho na porta fechada e o estende quando a mesma porta abre", () => {
	const source: VTTLightSource = {
		id: "torch",
		sceneId: "crypt",
		shape: "circle",
		source: "torch",
		x: 100,
		y: 100,
		radius: 80,
		level: "bright",
	};
	const door: VTTWall = {
		id: "door",
		sceneId: "crypt",
		kind: "door",
		x1: 130,
		x2: 130,
		y1: 20,
		y2: 180,
	};
	const bounds = { width: 300, top: 0, bottom: 200 };
	const maxX = (walls: VTTWall[]) =>
		Math.max(...studioLightFootprint(source, walls, bounds).map(({ x }) => x));
	expect(maxX([door])).toBeCloseTo(130);
	expect(maxX([{ ...door, isOpen: true }])).toBeCloseTo(180);
});
