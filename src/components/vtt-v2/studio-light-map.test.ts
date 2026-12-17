// @vitest-environment jsdom
import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import { mountStudioHearths } from "./studio-hearths";
import { createStudioLightMap } from "./studio-light-map";
import { mountStudioSceneLights } from "./studio-scene-lights";
import { applyStoneWeathering } from "./studio-stone-material";

vi.mock("./harbor-materials", () => ({
	glowTexture: () => new THREE.Texture(),
}));
afterEach(() => {
	vi.restoreAllMocks();
});

const bounds = { width: 300, top: 10, bottom: 210 };
const project = ({ x, y }: WallPoint) => new THREE.Vector3(x - 150, 0, y - 110);
const door: VTTWall = {
	id: "door",
	sceneId: "crypt",
	kind: "door",
	x1: 130,
	x2: 130,
	y1: 20,
	y2: 180,
};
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

function setup() {
	const path: number[] = [];
	const context = {
		setTransform: vi.fn(),
		fillRect: vi.fn(),
		beginPath() {
			path.length = 0;
		},
		moveTo(x: number) {
			path.push(x);
		},
		lineTo(x: number) {
			path.push(x);
		},
		closePath: vi.fn(),
		fill: vi.fn(),
		createRadialGradient: () => ({ addColorStop: vi.fn() }),
	};
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
		context as unknown as ReturnType<HTMLCanvasElement["getContext"]>,
	);
	const lightMap = createStudioLightMap(bounds, project, 1);
	if (!lightMap) throw new Error("Mapa de luz ausente");
	return { lightMap, context, path };
}

function compile(material: THREE.MeshStandardMaterial) {
	const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<
		typeof material.onBeforeCompile
	>[0];
	material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
	return shader;
}

it("preserva o acabamento das lajes e mantém uma única textura para a pedra e a miniatura", () => {
	const { lightMap } = setup();
	const stone = new THREE.MeshStandardMaterial();
	applyStoneWeathering(stone, 0.5, "floor");
	const scene = new THREE.Scene();
	const mist = new THREE.MeshStandardMaterial({ transparent: true });
	scene.add(new THREE.Mesh(undefined, stone), new THREE.Mesh(undefined, mist));
	lightMap.bindScene(scene);
	const figure = new THREE.MeshStandardMaterial();
	lightMap.bind(figure, true);
	const surface = compile(stone);
	const body = compile(figure);
	expect(compile(mist).uniforms.studioRadiance).toBeUndefined();
	expect(surface.uniforms.stoneCellsPerUnit.value).toBe(2);
	expect(surface.uniforms.studioRect.value.toArray()).toEqual([
		-150,
		-100,
		1 / 300,
		1 / 200,
	]);
	expect(surface.vertexShader).toContain("instanceMatrix * studioPosition");
	expect(surface.fragmentShader).not.toContain("float rim =");
	expect(body.fragmentShader).toContain("float rim =");
	const map = surface.uniforms.studioRadiance.value as THREE.CanvasTexture;
	expect(body.uniforms.studioRadiance.value).toBe(map);
	expect(map.image.width).toBe(768);
	expect(map.image.height).toBe(512);
	expect(map.flipY).toBe(false);
	const dispose = vi.fn();
	map.addEventListener("dispose", dispose);
	lightMap.dispose();
	expect(dispose).toHaveBeenCalledOnce();
});

it("recorta na porta, reabre e apaga a tocha sem redesenhar a textura durante a oscilação", () => {
	const { lightMap, context, path } = setup();
	const scene = new THREE.Scene();
	const lights = mountStudioSceneLights(
		scene,
		project,
		bounds,
		1,
		1,
		{
			mount: () => ({
				update: () => ({ heat: 0.5, drift: 0, stretch: 0 }),
				dispose: vi.fn(),
			}),
			dispose: vi.fn(),
		},
		undefined,
		lightMap,
	);
	const wall = new THREE.MeshStandardMaterial();
	lightMap.bind(wall);
	const { studioRadiance, studioPulse } = compile(wall).uniforms;
	lights.update([source], [door], true);
	lightMap.paint();
	expect(Math.max(...path)).toBeCloseTo(130);
	const version = studioRadiance.value.version;
	lights.tick(2);
	lights.update([{ ...source }], [door], true);
	lightMap.paint();
	expect(studioPulse.value.x).toBeGreaterThan(1);
	expect(studioPulse.value.y).toBe(1);
	expect(studioRadiance.value.version).toBe(version);
	lights.update([source], [{ ...door, isOpen: true }], true);
	lightMap.paint();
	expect(Math.max(...path)).toBeCloseTo(180);
	expect(studioRadiance.value.version).toBe(version + 1);
	lights.update([{ ...source, level: "dark" }], [], true);
	lightMap.paint();
	expect(context.fill).toHaveBeenCalledTimes(2);
	expect(context.fillRect).toHaveBeenCalledTimes(3);
	lights.dispose();
	lightMap.dispose();
});

it("atenua a sombra na transição entre duas tochas sem recalcular os polígonos", () => {
	const { lightMap, context } = setup();
	const scene = new THREE.Scene();
	const lights = mountStudioSceneLights(
		scene,
		project,
		bounds,
		1,
		1,
		{ mount: () => undefined, dispose: vi.fn() },
		undefined,
		lightMap,
	);
	lights.update([source, { ...source, id: "other", x: 200 }], [], true);
	const key = scene.getObjectByProperty(
		"type",
		"PointLight",
	) as THREE.PointLight;
	const view = new THREE.Frustum();
	const aim = (x: number) => {
		lights.setView(view, project({ x, y: 100 }));
		lightMap.paint();
		return key.intensity;
	};
	const left = aim(100);
	expect(left).toBeGreaterThan(0);
	expect(aim(130)).toBeLessThan(left);
	expect(aim(150)).toBe(0);
	expect(aim(200)).toBeCloseTo(left);
	expect(key.position.x).toBe(50);
	expect(context.fill).toHaveBeenCalledTimes(2);
	lights.dispose();
	lightMap.dispose();
});

it("preserva o caminho de luz do piso quando não há canvas 2D", () => {
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	expect(createStudioLightMap(bounds, project, 12)).toBeUndefined();
});

it("mantém as velas do altar independentes da luz contínua e limpa o reflexo ao desmontar", () => {
	const { lightMap, context } = setup();
	const scene = new THREE.Scene();
	const candles = mountStudioHearths(
		scene,
		[{ kind: "altar", point: { x: 50, y: 100 }, size: 12, angle: 0 }],
		bounds,
		project,
		1,
		{
			mount: () => ({
				update: () => ({ heat: -0.4, drift: 0, stretch: 0 }),
				dispose: vi.fn(),
			}),
			dispose: vi.fn(),
		},
		lightMap,
	);
	if (!candles) throw new Error("Faltam as velas");
	const stone = new THREE.MeshStandardMaterial();
	lightMap.bind(stone);
	const { studioPulse } = compile(stone).uniforms;
	lightMap.set(source, source, [], "steady", 1);
	candles.updateWalls([door]);
	lightMap.paint();
	expect(context.fill).toHaveBeenCalledTimes(2);
	expect(scene.getObjectByName("Luz das velas")?.visible).toBe(false);
	candles.tick(1);
	lightMap.paint();
	expect(studioPulse.value.x).toBe(1);
	expect(studioPulse.value.y).toBeLessThan(1);
	expect(context.fillRect).toHaveBeenCalledOnce();
	candles.dispose();
	lightMap.paint();
	expect(context.fill).toHaveBeenCalledTimes(3);
	lightMap.dispose();
});

it.each(["table", "dining"] as const)(
	"recorta a luz de %s na porta e só repinta ao abrir",
	(kind) => {
		const { lightMap, path, context } = setup();
		const candles = mountStudioHearths(
			new THREE.Scene(),
			[{ kind, point: { x: 100, y: 100 }, size: 40, angle: 0 }],
			bounds,
			project,
			1,
			{ mount: () => undefined, dispose: vi.fn() },
			lightMap,
		);
		if (!candles) throw new Error("Mesa sem vela");
		candles.updateWalls([door]);
		lightMap.paint();
		expect(Math.max(...path)).toBeCloseTo(door.x1);
		candles.tick(0.3);
		lightMap.paint();
		expect(context.fill).toHaveBeenCalledOnce();
		candles.updateWalls([{ ...door, isOpen: true }]);
		lightMap.paint();
		expect(Math.max(...path)).toBeGreaterThan(door.x1);
		expect(context.fill).toHaveBeenCalledTimes(2);
		candles.dispose();
		lightMap.dispose();
	},
);
