// @vitest-environment jsdom
import { type Application, Container, Texture, TextureSource } from "pixi.js";
import { afterEach, expect, it, vi } from "vitest";
import { paintEffect } from "@/components/vtt-v2/scene-preview";
import { attachStudioSurfaceLayer } from "./studio-surface-layer";

vi.mock("@/components/vtt-v2/scene-preview", () => ({ paintEffect: vi.fn() }));

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.clearAllMocks();
});

it("pinta água e lava numa textura recortada e só avança quando a cena pode animar", () => {
	let now = 0;
	const motion = { matches: false };
	vi.stubGlobal("matchMedia", (query: string) =>
		query === "(pointer: coarse)" ? { matches: true } : motion,
	);
	const addRect = vi.fn();
	vi.stubGlobal(
		"Path2D",
		class {
			rect = addRect;
		},
	);
	vi.spyOn(document, "hidden", "get").mockReturnValue(false);
	vi.spyOn(performance, "now").mockImplementation(() => now);
	const ctx = {
		resetTransform: vi.fn(),
		setTransform: vi.fn(),
		clearRect: vi.fn(),
		save: vi.fn(),
		clip: vi.fn(),
		restore: vi.fn(),
	};
	const canvasPrototype: {
		getContext(type: "2d"): CanvasRenderingContext2D | null;
	} = HTMLCanvasElement.prototype;
	vi.spyOn(canvasPrototype, "getContext").mockReturnValue(
		ctx as unknown as CanvasRenderingContext2D,
	);
	const source = new TextureSource({ width: 640, height: 640 });
	const texture = new Texture({ source });
	const update = vi.spyOn(source, "update");
	const from = vi.spyOn(Texture, "from").mockReturnValue(texture);
	const ticker = { add: vi.fn((_tick: () => void) => {}), remove: vi.fn() };
	const app = {
		screen: { width: 4000, height: 3000 },
		ticker,
	} as unknown as Application;
	const world = new Container();
	const layer = world.addChild(new Container());
	const effect = {
		id: "lava",
		kind: "lava" as const,
		points: [
			{ x: 0.55, y: 0.3 },
			{ x: 0.72, y: 0.4 },
			{ x: 0.55, y: 0.7 },
		],
		intensity: 80,
		speed: 50,
	};

	const detach = attachStudioSurfaceLayer({
		app,
		world,
		layer,
		width: 3000,
		height: 2000,
		effects: [effect],
		water: [[30000, 10000, 50000, 40000]],
	});
	if (!detach) throw new Error("Camada de efeitos ausente");
	const [canvas] = from.mock.calls[0];
	expect(canvas).toBeInstanceOf(HTMLCanvasElement);
	expect((canvas as HTMLCanvasElement).width).toBe(640);
	expect((canvas as HTMLCanvasElement).height).toBeLessThan(640);
	expect(addRect).toHaveBeenCalledExactlyOnceWith(900, 200, 600, 600);
	expect(paintEffect).toHaveBeenNthCalledWith(
		1,
		ctx,
		expect.objectContaining({ kind: "water" }),
		3000,
		2000,
		0,
	);
	expect(paintEffect).toHaveBeenNthCalledWith(2, ctx, effect, 3000, 2000, 0);
	const [tick] = ticker.add.mock.calls[0];

	now = 50;
	tick();
	expect(update).toHaveBeenCalledTimes(1);
	now = 90;
	tick();
	expect(paintEffect).toHaveBeenLastCalledWith(ctx, effect, 3000, 2000, 0.09);

	world.x = -10000;
	now = 5000;
	tick();
	expect(update).toHaveBeenCalledTimes(2);
	world.x = 0;
	motion.matches = true;
	now = 5100;
	tick();
	expect(update).toHaveBeenCalledTimes(2);
	motion.matches = false;
	now = 5200;
	tick();
	expect(paintEffect).toHaveBeenLastCalledWith(ctx, effect, 3000, 2000, 0.19);

	detach();
	expect(ticker.remove).toHaveBeenCalledExactlyOnceWith(tick);
	expect(layer.children).toHaveLength(0);
	expect(texture.destroyed).toBe(true);
});
