import { describe, expect, it } from "vitest";
import { wallBlocksRay } from "@/lib/vtt/line-of-sight";
import {
	studioMapAmbientLight,
	studioMapWalls,
	studioSceneGrid,
} from "./studio-campaign-geometry";
import { defaultLayers, paintTiles, type Tiles } from "./studio-model";

const size = { width: 6, height: 6, layers: defaultLayers };

it("respeita a luz escolhida e conserva o modo automático em mapas anteriores", () => {
	expect(studioMapAmbientLight({}, 0)).toBe("bright");
	expect(studioMapAmbientLight({}, 4)).toBe("dim");
	expect(studioMapAmbientLight({ background: "mapa.webp" }, 4)).toBe("bright");
	expect(studioMapAmbientLight({ ambientLight: "bright" }, 4)).toBe("bright");
	expect(studioMapAmbientLight({ ambientLight: "dark" }, 0)).toBe("dark");
});

describe("geometria da cena do Studio", () => {
	it("mantém um único portão no perímetro e une trechos de muro alinhados", () => {
		const tiles: Tiles = paintTiles(
			{},
			{ col: 1, row: 1 },
			{ col: 4, row: 4 },
			"room",
			size,
		);
		const walls = studioMapWalls({ ...size, tiles }, 600, 600);
		expect(walls.filter(({ kind }) => kind === "wall")).toHaveLength(5);
		const doors = walls.filter(({ kind }) => kind === "door");
		expect(doors).toEqual([
			{ kind: "door", x1: 200, x2: 300, y1: 450, y2: 450 },
		]);
		const route = [
			{ x: 250, y: 480 },
			{ x: 250, y: 420 },
		] as const;
		expect(walls.some((wall) => wallBlocksRay(...route, wall))).toBe(true);
		expect(
			walls.some(
				(wall) => wall.kind !== "door" && wallBlocksRay(...route, wall),
			),
		).toBe(false);
	});

	it("orienta uma porta vertical pelos vizinhos", () => {
		const tiles: Tiles = { "3,2": "wall", "3,3": "door", "3,4": "wall" };
		const walls = studioMapWalls({ ...size, tiles }, 600, 900);
		expect(walls.find(({ kind }) => kind === "door")).toEqual({
			x1: 350,
			x2: 350,
			y1: 450,
			y2: 600,
			kind: "door",
		});
	});

	it("leva a grade apenas quando ela conserva a proporção do terreno", () => {
		expect(studioSceneGrid(1920, 1280, 24, 16)).toEqual({
			size: 80,
			visible: true,
		});
		expect(studioSceneGrid(1920, 960, 24, 16)).toEqual({
			size: 80,
			visible: false,
		});
		expect(
			studioMapWalls(
				{
					...size,
					layers: { ...defaultLayers, ground: false },
					tiles: { "1,1": "wall" },
				},
				600,
				600,
			),
		).toEqual([]);
	});
});
