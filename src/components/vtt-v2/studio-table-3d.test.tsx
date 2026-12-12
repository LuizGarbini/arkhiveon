// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { Box3, type Camera, type Scene, Vector3 } from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import StudioTable3D from "./studio-table-3d";

const graphics = vi.hoisted(() => ({
	attempts: 0,
	disposals: 0,
	fail: false,
	imageError: undefined as (() => void) | undefined,
	zoom: 0,
	camera: undefined as Camera | undefined,
	scene: undefined as Scene | undefined,
	frame: undefined as FrameRequestCallback | undefined,
}));

vi.mock("three", async (importOriginal) => {
	const original = await importOriginal<typeof import("three")>();
	return {
		...original,
		WebGLRenderer: class {
			domElement = document.createElement("canvas");
			shadowMap = {};
			getPixelRatio = () => 1;
			render(scene: Scene, camera: Camera & { zoom: number }) {
				graphics.zoom = camera.zoom;
				graphics.scene = scene;
				graphics.camera = camera;
			}
			dispose() {
				graphics.disposals++;
			}
			forceContextLoss() {}

			constructor() {
				graphics.attempts++;
				if (graphics.fail) throw new Error("WebGL indisponível");
			}
		},
		TextureLoader: class {
			load(
				_url: string,
				_ready?: unknown,
				_progress?: unknown,
				onError?: () => void,
			) {
				graphics.imageError = onError;
				return new original.Texture();
			}
		},
	};
});

const scene = {
	title: "Cripta",
	image: "/cripta.webp",
	width: 480,
	height: 320,
	top: 0,
	bottom: 320,
	cell: 40,
	walls: [],
	tokens: [],
};

beforeEach(() => {
	graphics.attempts = graphics.disposals = 0;
	graphics.fail = false;
	graphics.imageError = undefined;
	graphics.zoom = 0;
	graphics.scene = graphics.camera = undefined;
	graphics.frame = undefined;
	const observe = class {
		observe() {}
		disconnect() {}
	};
	vi.stubGlobal("IntersectionObserver", observe);
	vi.stubGlobal("ResizeObserver", observe);
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
	vi.stubGlobal(
		"requestAnimationFrame",
		vi.fn((frame: FrameRequestCallback) => {
			graphics.frame = frame;
			return 1;
		}),
	);
	vi.stubGlobal("cancelAnimationFrame", vi.fn());
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it("para a renderização ao perder o contexto e remonta a mesma cena sem recarregar a página", () => {
	const cameraRef = { current: null };
	render(
		<StudioTable3D
			scene={scene}
			cue={null}
			selected="player"
			cameraRef={cameraRef}
		/>,
	);
	const map = screen.getByRole("img", { name: /Mapa 3D/ });
	expect(cameraRef.current).toBeTruthy();

	const lost = new Event("webglcontextlost", { cancelable: true });
	act(() => {
		map.dispatchEvent(lost);
	});
	expect(lost.defaultPrevented).toBe(true);
	expect(cancelAnimationFrame).toHaveBeenCalledWith(1);
	expect(graphics.disposals).toBe(1);
	expect(cameraRef.current).toBeNull();
	expect(screen.getByRole("alert").textContent).toMatch(/perdeu a conexão/);

	fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
	expect(screen.getByRole("img", { name: /Mapa 3D/ })).not.toBe(map);
	expect(graphics.attempts).toBe(2);
	expect(cameraRef.current).toBeTruthy();
});

it("permite voltar à planta se o computador não iniciar a vista 3D", () => {
	const onReturnToPlan = vi.fn();
	graphics.fail = true;
	render(
		<StudioTable3D
			scene={scene}
			cue={null}
			selected=""
			onReturnToPlan={onReturnToPlan}
		/>,
	);
	expect(screen.getByRole("alert").textContent).toMatch(/não pôde iniciar/);
	fireEvent.click(screen.getByRole("button", { name: "Voltar à planta" }));
	expect(onReturnToPlan).toHaveBeenCalledOnce();
});

it("reabre o 3D ao mudar de cena depois que a imagem de um mapa falha", () => {
	const { rerender } = render(
		<StudioTable3D scene={scene} cue={null} selected="" />,
	);
	const previousImageError = graphics.imageError;
	expect(previousImageError).toBeDefined();
	act(() => previousImageError?.());
	expect(screen.getByRole("alert").textContent).toMatch(
		/imagem do mapa não carregou/,
	);

	rerender(
		<StudioTable3D
			scene={{ ...scene, image: "/ossuario.webp" }}
			cue={null}
			selected=""
		/>,
	);
	expect(screen.getByRole("img", { name: /Mapa 3D/ })).toBeTruthy();
	act(() => previousImageError?.());
	expect(screen.queryByRole("alert")).toBeNull();
	expect(graphics.disposals).toBe(1);
});

function mockTouchCanvas() {
	const canvas = screen.getByRole("img", { name: /Mapa 3D/ });
	const captures = new Set<number>();
	Object.assign(canvas, {
		setPointerCapture: (id: number) => captures.add(id),
		releasePointerCapture: (id: number) => captures.delete(id),
		hasPointerCapture: (id: number) => captures.has(id),
		getBoundingClientRect: () => new DOMRect(0, 0, 480, 320),
	});
	Object.defineProperty(canvas, "clientHeight", { value: 320 });
	return canvas;
}

function touch(
	target: HTMLElement,
	type: string,
	id: number,
	x: number,
	y = 160,
) {
	const event = new MouseEvent(type, {
		clientX: x,
		clientY: y,
		button: 0,
		bubbles: true,
		cancelable: true,
	});
	Object.defineProperties(event, {
		pointerId: { value: id },
		pointerType: { value: "touch" },
		isPrimary: { value: id === 1 },
	});
	fireEvent(target, event);
}

it("permite usar pinça durante a seleção de grupo sem confirmar a caixa", () => {
	const onMarquee = vi.fn();
	const onPoint = vi.fn();
	render(
		<StudioTable3D
			scene={scene}
			cue={null}
			selected=""
			marqueeMode
			onMarquee={onMarquee}
			onPoint={onPoint}
		/>,
	);
	const canvas = mockTouchCanvas();
	act(() => graphics.frame?.(performance.now()));
	const initialZoom = graphics.zoom;
	touch(canvas, "pointerdown", 1, 160);
	touch(canvas, "pointermove", 1, 140);
	touch(canvas, "pointerdown", 2, 250);
	touch(canvas, "pointermove", 2, 320);
	act(() => graphics.frame?.(performance.now()));
	expect(graphics.zoom).toBeGreaterThan(initialZoom);
	touch(canvas, "pointerup", 1, 140);
	touch(canvas, "pointerup", 2, 320);
	expect(onMarquee).not.toHaveBeenCalled();
	expect(onPoint).not.toHaveBeenCalled();

	touch(canvas, "pointerdown", 1, 140);
	touch(canvas, "pointermove", 1, 220);
	touch(canvas, "pointerup", 1, 220);
	expect(onMarquee).toHaveBeenCalledExactlyOnceWith([]);
});

it("cancela só a medida em andamento ao começar a pinça e aceita o próximo toque", () => {
	const onMeasurePointer = vi.fn();
	render(
		<StudioTable3D
			scene={scene}
			cue={null}
			selected=""
			onMeasurePointer={onMeasurePointer}
		/>,
	);
	const canvas = mockTouchCanvas();
	touch(canvas, "pointerdown", 1, 160);
	touch(canvas, "pointerdown", 2, 250);
	touch(canvas, "pointerup", 2, 250);
	touch(canvas, "pointerup", 1, 160);
	touch(canvas, "pointerdown", 1, 160);
	touch(canvas, "pointerup", 1, 160);
	expect(onMeasurePointer.mock.calls.map(([phase]) => phase)).toEqual([
		"down",
		"cancel",
		"down",
		"up",
	]);
});

it("interpreta o toque na madeira acima do piso como um toque no vão da porta", () => {
	const onPoint = vi.fn();
	const withDoor = {
		...scene,
		walls: [
			{
				id: "door",
				sceneId: "crypt",
				kind: "door" as const,
				x1: 200,
				x2: 240,
				y1: 160,
				y2: 160,
			},
		],
	};
	render(
		<StudioTable3D
			scene={withDoor}
			cue={null}
			selected=""
			pickOpenings
			onPoint={onPoint}
		/>,
	);
	const canvas = mockTouchCanvas();
	act(() => graphics.frame?.(performance.now()));
	const leaf = graphics.scene?.getObjectByName("studio-door-planks");
	const camera = graphics.camera;
	if (!leaf || !camera) throw Error("Cena 3D ausente");
	camera.updateMatrixWorld();
	const center = new Box3()
		.setFromObject(leaf)
		.getCenter(new Vector3())
		.project(camera);
	const x = (center.x + 1) * 240;
	const y = (1 - center.y) * 160;
	touch(canvas, "pointerdown", 1, x, y);
	touch(canvas, "pointerup", 1, x, y);
	expect(onPoint).toHaveBeenCalledExactlyOnceWith(
		{ x: 220, y: 160 },
		"touch",
		undefined,
	);
});
