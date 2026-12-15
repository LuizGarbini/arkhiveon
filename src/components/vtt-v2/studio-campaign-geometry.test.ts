import { describe, expect, it, vi } from "vitest";
import { wallBlocksRay } from "@/lib/vtt/line-of-sight";
import { makeEffect, paintEffect } from "./scene-preview";
import {
	exportableLanterns,
	studioMapAmbientLight,
	studioMapLights,
	studioMapWalls,
	studioSceneGrid,
} from "./studio-campaign-geometry";
import { createDungeonDraft } from "./studio-dungeon";
import {
	defaultLayers,
	makeMap,
	paintTiles,
	resizeStudioMap,
	type StudioMap,
	type Tiles,
	withStudioTiles,
} from "./studio-model";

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

it("preserva luz plena, penumbra e arandela apagada com seus próprios alcances", () => {
	const lantern = makeEffect("lantern", [{ x: 0.25, y: 0.5 }]);
	const dim = {
		...lantern,
		id: "dim",
		lightLevel: "dim" as const,
		lightRadiusCells: 8,
		playerToggle: true,
	};
	const off = {
		...lantern,
		id: "off",
		lightLevel: "dark" as const,
		lightRadiusCells: 3,
		intensity: 0,
	};
	const hidden = { ...lantern, id: "hidden", audience: "gm" as const };
	const priorZero = { ...lantern, id: "old", intensity: 0 };
	const map = {
		...makeMap("Corredor"),
		effects: [lantern, dim, off, hidden, priorZero],
	};
	const exported = exportableLanterns(map);
	expect(exported).toHaveLength(3);
	const lights = studioMapLights(
		exported,
		[{ kind: "wall", x1: 70, x2: 70, y1: 0, y2: 400 }],
		300,
		400,
		50,
	);
	expect(lights).toMatchObject([
		{
			source: "sconce",
			level: "bright",
			radius: 50 * (2 + (4 * lantern.intensity) / 100),
		},
		{ source: "sconce", level: "dim", radius: 400, playerToggle: true },
		{ source: "sconce", level: "dark", radius: 150 },
	]);

	expect(lights.map(({ playerToggle }) => playerToggle)).toEqual([
		undefined,
		true,
		undefined,
	]);

	const gradient = vi.fn(() => ({ addColorStop: vi.fn() }));
	const canvas = {
		save: vi.fn(),
		restore: vi.fn(),
		createRadialGradient: gradient,
		fillRect: vi.fn(),
		beginPath: vi.fn(),
		ellipse: vi.fn(),
		fill: vi.fn(),
	} as unknown as CanvasRenderingContext2D;
	paintEffect(canvas, off, 300, 400, 0, 50);
	expect(gradient).not.toHaveBeenCalled();
	paintEffect(canvas, dim, 300, 400, 0, 50);
	expect(gradient).toHaveBeenCalledExactlyOnceWith(
		75,
		200,
		0,
		75,
		200,
		400 * 0.91,
	);
	expect(canvas.globalAlpha).toBeCloseTo((lantern.intensity / 100) * 0.4);
});

it("leva uma janela aberta junto ao ampliar o mapa e remove seu estado quando é substituída", () => {
	const map: StudioMap = {
		...makeMap("Estalagem", 6, 6),
		tiles: { "2,2": "window", "3,2": "door" },
		initialOpenings: { "2,2": "window" },
	};
	const larger = resizeStudioMap(map, 9, 9, { col: 2, row: 3 });
	if (!larger) throw Error("Mapa não ampliado.");
	expect(larger.initialOpenings).toEqual({ "4,5": "window" });
	const walls = studioMapWalls(larger, 900, 900);
	expect(walls.filter(({ isOpen }) => isOpen)).toEqual([
		{ kind: "window", isOpen: true, x1: 400, x2: 500, y1: 550, y2: 550 },
	]);
	const withoutWindow = withStudioTiles(larger, {
		...larger.tiles,
		"4,5": "door",
	});
	expect(withoutWindow.initialOpenings).toBeUndefined();
	expect(
		studioMapWalls(withoutWindow, 900, 900).every(({ isOpen }) => !isOpen),
	).toBe(true);
});

it("mantém a arandela da entrada do santuário dentro da sala mesmo com altura arredondada", () => {
	const map = createDungeonDraft("crypt", 6, 187);
	const lanterns = exportableLanterns(map);
	const source = lanterns.find(
		(l) =>
			Math.abs(l.points[0].x * map.width - 7.5) < 0.01 &&
			Math.abs(l.points[0].y * map.height - 9) < 0.01,
	);
	if (!source) throw Error("Falta a arandela da entrada");
	for (const [width, height] of [
		[2048, 1365],
		[1170, 780],
	]) {
		const walls = studioMapWalls(map, width, height);
		const cell = width / map.width;
		const [light] = studioMapLights([source], walls, width, height, cell);
		expect(light.source).toBe("sconce");
		expect(light.x / cell).toBeCloseTo(7.5);
		expect(light.y / (height / map.height)).toBeCloseTo(9.25);
		expect(light.mountAngle).toBeCloseTo(-Math.PI / 2);
	}
});
