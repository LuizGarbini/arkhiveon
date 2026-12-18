// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import {
	Box3,
	type Camera,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	type Scene,
	ShaderMaterial,
	SkinnedMesh,
	Texture,
	Vector3,
} from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStudioGraphics } from "@/lib/vtt/studio-graphics";
import StudioTable3D, { type StudioCameraControls } from "./studio-table-3d";

const graphics = vi.hoisted(() => ({
	attempts: 0,
	disposals: 0,
	fail: false,
	imageError: undefined as (() => void) | undefined,
	imageReady: undefined as ((texture: Texture) => void) | undefined,
	zoom: 0,
	camera: undefined as Camera | undefined,
	scene: undefined as Scene | undefined,
	frame: undefined as FrameRequestCallback | undefined,
}));

const playCombat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/vtt/combat-audio", () => ({ playCombatAudio: playCombat }));
const playOpening = vi.hoisted(() => vi.fn());
vi.mock("@/lib/vtt/opening-audio", () => ({ playOpeningAudio: playOpening }));

vi.mock("three", async (importOriginal) => {
	const original = await importOriginal<typeof import("three")>();
	return {
		...original,
		WebGLRenderer: class {
			domElement = document.createElement("canvas");
			shadowMap = {};
			capabilities = { getMaxAnisotropy: () => 8 };
			getPixelRatio = () => 1;
			setDrawingBufferSize() {}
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
				ready?: (texture: Texture) => void,
				_progress?: unknown,
				onError?: () => void,
			) {
				graphics.imageError = onError;
				graphics.imageReady = ready;
				return new original.Texture();
			}
		},
	};
});

const fogCoverage = vi.hoisted(() =>
	vi.fn(
		(_point: { x: number; y: number }, _purpose?: "map" | "combat") => false,
	),
);
vi.mock("./studio-fog", () => ({
	mountStudioFog: () => ({
		resize() {},
		update() {},
		render(board: Scene) {
			graphics.scene = board;
		},
		pointCovered: fogCoverage,
		dispose() {},
	}),
}));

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
	playCombat.mockClear();
	fogCoverage.mockReset().mockReturnValue(false);
	graphics.attempts = graphics.disposals = 0;
	graphics.fail = false;
	graphics.imageError = undefined;
	graphics.imageReady = undefined;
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

it("preserva o tamanho do ponto focado quando o painel do encontro encolhe o mapa", () => {
	let height = 320;
	let resizeBoard: (() => void) | undefined;
	vi.stubGlobal(
		"ResizeObserver",
		class {
			constructor(callback: () => void) {
				resizeBoard = callback;
			}
			observe() {}
			disconnect() {}
		},
	);
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
		() => height,
	);
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	render(
		<StudioTable3D
			scene={scene}
			cue={null}
			selected=""
			cameraRef={cameraRef}
		/>,
	);
	const detail = { x: 40, y: 80 };
	act(() => {
		cameraRef.current?.center(detail);
		cameraRef.current?.zoomBy(2);
		graphics.frame?.(performance.now());
	});
	const zoomed = graphics.zoom;

	height = 160;
	act(() => {
		resizeBoard?.();
		graphics.frame?.(performance.now());
	});
	expect(graphics.zoom).toBeCloseTo(zoomed * 2);
	expect(cameraRef.current?.pointOnScreen(detail)).toBe(true);

	height = 320;
	act(() => {
		resizeBoard?.();
		graphics.frame?.(performance.now());
	});
	expect(graphics.zoom).toBeCloseTo(zoomed);
});

it("mantém o zoom e o centro ao trocar a decoração da mesma planta", () => {
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	const props = { scene, cue: null, selected: "", cameraRef };
	const view = render(<StudioTable3D {...props} cameraScope="cripta-1" />);
	const detail = { x: 40, y: 80 };
	const farCorner = { x: 445, y: 270 };
	act(() => {
		cameraRef.current?.center(detail);
		cameraRef.current?.zoomBy(4);
		graphics.frame?.(performance.now());
	});
	const zoomed = graphics.zoom;
	expect(cameraRef.current?.pointOnScreen(detail)).toBe(true);
	expect(cameraRef.current?.pointOnScreen(farCorner)).toBe(false);

	const decorated = { ...scene, image: "/outra-decoracao.webp" };
	view.rerender(
		<StudioTable3D {...props} scene={decorated} cameraScope="cripta-1" />,
	);
	act(() => graphics.frame?.(performance.now()));
	expect(graphics.zoom).toBeCloseTo(zoomed);
	expect(cameraRef.current?.pointOnScreen(farCorner)).toBe(false);

	view.rerender(
		<StudioTable3D {...props} scene={decorated} cameraScope="cripta-2" />,
	);
	act(() => graphics.frame?.(performance.now()));
	expect(graphics.zoom).toBeLessThan(zoomed);
	expect(cameraRef.current?.pointOnScreen(farCorner)).toBe(true);
});

it("reaproveita o contexto 3D para metadados ao vivo e recarrega quando muda o piso", () => {
	const cryptFloor = {
		columns: 12,
		rows: 8,
		cells: [{ col: 4, row: 3, variant: 0.3, shaded: false }],
	};
	const props = { cue: null, selected: "" };
	const view = render(
		<StudioTable3D {...props} scene={{ ...scene, cryptFloor }} />,
	);
	const canvas = screen.getByRole("img", { name: /Mapa 3D/ });

	view.rerender(
		<StudioTable3D
			{...props}
			ambientLight="dim"
			scene={{
				...scene,
				title: "Cripta ao anoitecer",
				cryptFloor: structuredClone(cryptFloor),
			}}
		/>,
	);
	expect(screen.getByRole("img", { name: /Mapa 3D/ })).toBe(canvas);
	expect(graphics.attempts).toBe(1);
	expect(graphics.disposals).toBe(0);

	view.rerender(
		<StudioTable3D
			{...props}
			ambientLight="dim"
			scene={{
				...scene,
				title: "Cripta ao anoitecer",
				cryptFloor: {
					...cryptFloor,
					cells: [{ col: 5, row: 3, variant: 0.3, shaded: false }],
				},
			}}
		/>,
	);
	expect(screen.getByRole("img", { name: /Mapa 3D/ })).not.toBe(canvas);
	expect(graphics.attempts).toBe(2);
	expect(graphics.disposals).toBe(1);
});

it("reenquadra uma nova chegada sem remontar o tabuleiro da mesma cena", () => {
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	const props = { scene, cue: null, selected: "", cameraRef };
	const westernDoor = { x: 32, y: 130 };
	const easternDoor = { x: 447, y: 130 };
	const view = render(<StudioTable3D {...props} initialFocus={westernDoor} />);
	const canvas = screen.getByRole("img", { name: /Mapa 3D/ });
	const cameraX = () => graphics.camera?.position.x ?? Number.NaN;
	act(() => graphics.frame?.(performance.now()));
	const first = cameraX();

	view.rerender(<StudioTable3D {...props} initialFocus={easternDoor} />);
	act(() => graphics.frame?.(performance.now()));
	expect(screen.getByRole("img", { name: /Mapa 3D/ })).toBe(canvas);
	expect(cameraX()).toBeGreaterThan(first);
	expect(cameraRef.current?.pointOnScreen(easternDoor)).toBe(true);

	act(() => {
		cameraRef.current?.center(westernDoor);
		graphics.frame?.(performance.now());
	});
	const manuallyMoved = cameraX();
	view.rerender(<StudioTable3D {...props} initialFocus={{ ...easternDoor }} />);
	act(() => graphics.frame?.(performance.now()));
	expect(cameraX()).toBeCloseTo(manuallyMoved);

	view.rerender(<StudioTable3D {...props} />);
	act(() => graphics.frame?.(performance.now()));
	expect(cameraRef.current?.pointOnScreen(easternDoor)).toBe(true);
	expect(cameraRef.current?.pointOnScreen(westernDoor)).toBe(true);
	expect(screen.getByRole("img", { name: /Mapa 3D/ })).toBe(canvas);
});

it("dá prioridade à chegada nova se a geometria também for recarregada", () => {
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	const props = { cue: null, selected: "", cameraRef, cameraScope: "cripta" };
	const westernDoor = { x: 32, y: 130 };
	const easternDoor = { x: 447, y: 130 };
	const view = render(
		<StudioTable3D {...props} scene={scene} initialFocus={westernDoor} />,
	);
	act(() => {
		cameraRef.current?.center(westernDoor);
		cameraRef.current?.zoomBy(5);
		graphics.frame?.(performance.now());
	});
	expect(cameraRef.current?.pointOnScreen(easternDoor)).toBe(false);
	view.rerender(
		<StudioTable3D
			{...props}
			scene={{ ...scene, image: "/planta-editada.webp" }}
			initialFocus={easternDoor}
		/>,
	);
	act(() => graphics.frame?.(performance.now()));
	expect(cameraRef.current?.pointOnScreen(easternDoor)).toBe(true);
});

it("não exibe uma placa branca enquanto o mapa 3D carrega", () => {
	render(<StudioTable3D scene={scene} cue={null} selected="" />);
	act(() => graphics.frame?.(performance.now()));
	const floor = graphics.scene?.getObjectByName("studio-floor");
	expect(floor?.visible).toBe(false);
	act(() => {
		graphics.imageReady?.(new Texture());
		graphics.frame?.(performance.now());
	});
	expect(floor?.visible).toBe(true);
});

it("ilumina o relevo do piso 3D reaproveitando a textura e desativa o efeito no modo leve", () => {
	const mode = useStudioGraphics.getState().mode;
	useStudioGraphics.setState({ mode: "high" });
	try {
		render(
			<StudioTable3D
				scene={{ ...scene, rockWalls: true }}
				cue={null}
				selected=""
			/>,
		);
		const texture = new Texture();
		act(() => {
			graphics.imageReady?.(texture);
			graphics.frame?.(performance.now());
		});
		const floor = graphics.scene?.getObjectByName("studio-floor");
		if (
			!(floor instanceof Mesh) ||
			!(floor.material instanceof MeshStandardMaterial)
		)
			throw new Error("Piso 3D ausente");
		expect(floor.material.map).toBe(texture);
		expect(floor.material.bumpMap).toBe(texture);
		expect(floor.material.bumpScale).toBeGreaterThan(0);
		act(() => useStudioGraphics.setState({ mode: "light" }));
		expect(floor.material.map).toBe(texture);
		expect(floor.material.bumpMap).toBeNull();
		expect(graphics.attempts).toBe(1);
	} finally {
		act(() => useStudioGraphics.setState({ mode }));
	}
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

it("toca apenas a transição de uma porta enquadrada que já estava na cena", () => {
	playOpening.mockClear();
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
	const door = {
		id: "door",
		kind: "door" as const,
		sceneId: "crypt",
		x1: 200,
		x2: 240,
		y1: 160,
		y2: 160,
		isOpen: true,
	};
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	const props = { cue: null, selected: "", cameraRef };
	const view = render(
		<StudioTable3D {...props} scene={{ ...scene, walls: [door] }} />,
	);
	act(() => graphics.frame?.(performance.now()));
	expect(playOpening).not.toHaveBeenCalled();
	const closed = { ...door, isOpen: false };
	view.rerender(
		<StudioTable3D {...props} scene={{ ...scene, walls: [closed] }} />,
	);
	expect(playOpening).toHaveBeenCalledExactlyOnceWith("door", false);
	view.rerender(
		<StudioTable3D {...props} scene={{ ...scene, walls: [{ ...closed }] }} />,
	);
	expect(playOpening).toHaveBeenCalledTimes(1);
	act(() => {
		cameraRef.current?.center({ x: 60, y: 50 });
		cameraRef.current?.zoomBy(5);
		graphics.frame?.(performance.now());
	});
	expect(cameraRef.current?.pointOnScreen({ x: 220, y: 160 })).toBe(false);
	view.rerender(
		<StudioTable3D {...props} scene={{ ...scene, walls: [door] }} />,
	);
	expect(playOpening).toHaveBeenCalledTimes(1);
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

it("mostra a silhueta atrás da porta e a apaga quando a névoa cobre a peça", () => {
	const fog = { paths: [], exploration: false, visible: [], remembered: [] };
	const props = {
		scene: {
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
			tokens: [{ id: "espreita", name: "Espreita", point: { x: 220, y: 145 } }],
		},
		cue: null,
		selected: "",
	};
	const view = render(<StudioTable3D {...props} fog={{ ...fog }} />);
	const silhouette = () => {
		act(() => graphics.frame?.(performance.now()));
		const parts: Object3D[] = [];
		graphics.scene?.traverse((node) => {
			if (node.name === "token-silhouette") parts.push(node);
		});
		expect(parts).toHaveLength(3);
		return parts.some(({ visible }) => visible);
	};
	expect(silhouette()).toBe(true);

	// Fichas vinculadas continuam na cena sob a névoa. A silhueta, não.
	fogCoverage.mockReturnValue(true);
	view.rerender(<StudioTable3D {...props} fog={{ ...fog }} />);
	expect(silhouette()).toBe(false);
	expect(fogCoverage).toHaveBeenCalledWith({ x: 220, y: 145 }, "combat");
});

it.each([
	{ scenario: "acompanha o turno do atacante", follows: true, framed: true },
	{ scenario: "prefere controlar a câmera", follows: false, framed: false },
	{
		scenario: "só enxerga o atacante devido à névoa",
		follows: true,
		fogged: true,
		framed: false,
	},
	{
		scenario: "está navegando pelo mapa",
		follows: true,
		panMode: true,
		framed: false,
	},
])(
	"enquadra o alvo fora de tela conforme a preferência de quem $scenario",
	({ follows, panMode, fogged, framed }) => {
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: query === "(prefers-reduced-motion: reduce)",
		}));
		vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
		const attacker = { id: "hero", name: "Batedora", point: { x: 70, y: 80 } };
		const target = {
			id: "guard",
			name: "Sentinela",
			point: { x: 440, y: 260 },
		};
		const cameraRef = { current: null } as {
			current: StudioCameraControls | null;
		};
		if (fogged) fogCoverage.mockImplementation(({ x }) => x > 400);
		const props = {
			scene: { ...scene, tokens: [attacker, target] },
			fog: fogged
				? { paths: [], exploration: false, visible: [], remembered: [] }
				: undefined,
			cue: null,
			selected: "",
			panMode,
			cameraRef,
			focusTurn: follows ? { key: "1:hero", tokenId: attacker.id } : undefined,
		};
		const view = render(<StudioTable3D {...props} />);
		if (!cameraRef.current) throw new Error("Câmera ausente");
		const camera = cameraRef.current;
		act(() => {
			camera.center(attacker.point);
			camera.zoomBy(4);
		});
		expect(camera.pointOnScreen(attacker.point)).toBe(true);
		expect(camera.pointOnScreen(target.point)).toBe(false);

		view.rerender(
			<StudioTable3D
				{...props}
				attackFeedback={{
					attackerId: attacker.id,
					targetId: target.id,
					outcome: "targeted",
					started: performance.now(),
				}}
			/>,
		);

		expect(camera.pointOnScreen(attacker.point)).toBe(true);
		expect(camera.pointOnScreen(target.point)).toBe(framed);
		act(() => graphics.frame?.(performance.now()));
		const result = screen.getByText("Alvo do ataque").closest("div");
		expect(result?.style.visibility).toBe(fogged ? "hidden" : "visible");
		expect(result?.hasAttribute("data-offscreen")).toBe(!framed && !fogged);
		if (!framed && !fogged) {
			expect(result?.textContent).toContain(target.name);
			expect(result?.style.getPropertyValue("--attack-direction")).toMatch(
				/rad$/,
			);
			act(() => camera.center(target.point));
			act(() => graphics.frame?.(performance.now()));
			expect(result?.hasAttribute("data-offscreen")).toBe(false);
		}
	},
);

it.each([
	{ scenario: "acompanha o turno", follows: true, tactical: false },
	{ scenario: "usa a planta tática", follows: true, tactical: true },
	{ scenario: "controla a própria câmera", follows: false, tactical: false },
])(
	"aproxima uma dupla visível no celular só quando $scenario permite",
	({ follows, tactical }) => {
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: query === "(prefers-reduced-motion: reduce)",
		}));
		vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(480);
		const attacker = {
			id: "hero",
			name: "Batedora",
			point: { x: 215, y: 150 },
		};
		const target = {
			id: "guard",
			name: "Sentinela",
			point: { x: 265, y: 170 },
		};
		const cameraRef: { current: StudioCameraControls | null } = {
			current: null,
		};
		const props = {
			scene: { ...scene, tokens: [attacker, target] },
			cue: null,
			selected: "",
			cameraRef,
			cameraMode: tactical ? ("tactical" as const) : ("orbit" as const),
			focusTurn: follows ? { key: "1:hero", tokenId: attacker.id } : undefined,
		};
		const view = render(<StudioTable3D {...props} />);
		const camera = cameraRef.current;
		if (!camera) throw new Error("Câmera ausente");
		act(() => camera.reframe());
		act(() => graphics.frame?.(performance.now()));
		const initialZoom = graphics.zoom;
		expect(initialZoom).toBeGreaterThan(0);
		expect(camera.pointOnScreen(attacker.point)).toBe(true);
		expect(camera.pointOnScreen(target.point)).toBe(true);

		view.rerender(
			<StudioTable3D
				{...props}
				attackFeedback={{
					attackerId: attacker.id,
					targetId: target.id,
					outcome: "hit",
					started: performance.now(),
				}}
			/>,
		);
		act(() => graphics.frame?.(performance.now()));
		expect(camera.pointOnScreen(attacker.point)).toBe(true);
		expect(camera.pointOnScreen(target.point)).toBe(true);
		if (follows && !tactical) {
			expect(graphics.zoom).toBeGreaterThan(initialZoom * 1.18);
			expect(graphics.zoom).toBeLessThanOrEqual(initialZoom * 1.45);
		} else expect(graphics.zoom).toBe(initialZoom);
	},
);

it("mantém os dois combatentes entre o cabeçalho e os botões no celular", () => {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query === "(prefers-reduced-motion: reduce)",
	}));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(320);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(568);
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
		function (this: HTMLElement) {
			if (this.tagName === "HEADER") return new DOMRect(0, 0, 320, 105);
			if (this.dataset.slot === "vtt-zoom-controls")
				return new DOMRect(0, 458, 320, 110);
			return new DOMRect(0, 0, 320, 568);
		},
	);
	const tokens = [
		{ id: "hero", name: "Maga", point: { x: 240, y: 40 } },
		{ id: "guard", name: "Guarda", point: { x: 240, y: 280 } },
	];
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	render(
		<div className="vtt-surface">
			<header />
			<StudioTable3D
				scene={{ ...scene, tokens }}
				selected=""
				cue={null}
				cameraRef={cameraRef}
			/>
			<div data-slot="vtt-zoom-controls" />
		</div>,
	);
	act(() => {
		cameraRef.current?.focusTokens("hero", "guard");
		graphics.frame?.(performance.now());
	});
	const camera = graphics.camera;
	if (!camera) throw Error("Câmera ausente");
	camera.updateMatrixWorld();
	const scale = 24 / scene.width;
	for (const { point } of tokens) {
		for (const h of [0, scene.cell * 1.85]) {
			const projected = new Vector3(
				0,
				h * scale,
				(point.y - scene.height / 2) * scale,
			).project(camera);
			const y = ((1 - projected.y) * 568) / 2;
			expect(y).toBeGreaterThan(105);
			expect(y).toBeLessThan(347);
			expect(Math.abs(projected.x)).toBeLessThan(1);
		}
	}
});

it("volta ao enquadramento antes de mirar mesmo após o impacto", () => {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query === "(prefers-reduced-motion: reduce)",
	}));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(480);
	const attacker = { id: "hero", name: "Batedora", point: { x: 70, y: 80 } };
	const target = { id: "guard", name: "Sentinela", point: { x: 440, y: 260 } };
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	const props = {
		scene: { ...scene, tokens: [attacker, target] },
		selected: "",
		cue: null,
		cameraRef,
		focusTurn: { key: "1:hero", tokenId: attacker.id },
		showCameraControls: true,
	};
	const view = render(<StudioTable3D {...props} />);
	if (!cameraRef.current) throw Error("Câmera ausente");
	const camera = cameraRef.current;
	act(() => {
		camera.center(attacker.point);
		camera.zoomBy(4);
		graphics.frame?.(performance.now());
	});
	const initialZoom = graphics.zoom;
	const initialPosition = graphics.camera?.position.clone();
	const feedback = {
		attackerId: attacker.id,
		targetId: target.id,
		started: performance.now(),
	};
	view.rerender(
		<StudioTable3D
			{...props}
			attackFeedback={{ ...feedback, outcome: "targeted" }}
		/>,
	);
	view.rerender(
		<StudioTable3D
			{...props}
			attackFeedback={{ ...feedback, outcome: "hit" }}
		/>,
	);
	expect(camera.pointOnScreen(target.point)).toBe(true);

	const restore = screen.getByRole("button", {
		name: "Voltar ao enquadramento anterior",
	});
	fireEvent.click(restore);
	act(() => graphics.frame?.(performance.now()));
	expect(graphics.zoom).toBeCloseTo(initialZoom);
	expect(
		graphics.camera?.position.distanceTo(initialPosition ?? new Vector3()),
	).toBeCloseTo(0);
	expect(camera.pointOnScreen(target.point)).toBe(false);
	expect(
		screen.queryByRole("button", { name: "Voltar ao enquadramento anterior" }),
	).toBeNull();

	act(() => camera.focusTokens(attacker.id, target.id));
	expect(
		screen.getByRole("button", { name: "Voltar ao enquadramento anterior" }),
	).toBeTruthy();
	act(() => camera.zoomBy(1.2));
	expect(
		screen.queryByRole("button", { name: "Voltar ao enquadramento anterior" }),
	).toBeNull();
});

it.each([false, true])(
	"dispara o impacto ao enquadrar o alvo, respeitando o cancelamento (%s)",
	(cancel) => {
		vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
		const attacker = { id: "hero", name: "Batedora", point: { x: 70, y: 80 } };
		const target = {
			id: "guard",
			name: "Sentinela",
			point: { x: 440, y: 260 },
		};
		const cameraRef: { current: StudioCameraControls | null } = {
			current: null,
		};
		const props = {
			scene: { ...scene, tokens: [attacker, target] },
			cue: null,
			selected: "",
			cameraRef,
			focusTurn: { key: "1:hero", tokenId: attacker.id },
		};
		const view = render(<StudioTable3D {...props} />);
		if (!cameraRef.current) throw new Error("Câmera ausente");
		const camera = cameraRef.current;
		act(() => {
			camera.center(attacker.point);
			camera.zoomBy(4);
		});

		const started = performance.now();
		view.rerender(
			<StudioTable3D
				{...props}
				defeated={[target.id]}
				attackFeedback={{
					attackerId: attacker.id,
					targetId: target.id,
					outcome: "critical",
					started,
				}}
			/>,
		);
		act(() => graphics.frame?.(started + 5));
		expect(camera.pointOnScreen(target.point)).toBe(false);
		expect(Boolean(graphics.scene?.getObjectByName("token-hit"))).toBe(false);

		if (cancel) {
			act(() => camera.center(target.point));
		}
		act(() => graphics.frame?.(started + 250));
		expect(camera.pointOnScreen(target.point)).toBe(true);
		expect(Boolean(graphics.scene?.getObjectByName("token-hit"))).toBe(false);

		const attackerBody = graphics.scene?.children
			.find(({ userData }) => userData.tokenId === attacker.id)
			?.getObjectByName("token-body");
		if (!(attackerBody instanceof SkinnedMesh)) throw Error("Atacante ausente");
		act(() => graphics.frame?.(started + 290));
		expect(Math.abs(attackerBody.skeleton.bones[4].rotation.x) > 0.02).toBe(
			!cancel,
		);
		expect(Boolean(graphics.scene?.getObjectByName("token-hit"))).toBe(false);

		act(() => graphics.frame?.(started + 335));
		expect(Boolean(graphics.scene?.getObjectByName("token-hit"))).toBe(!cancel);

		act(() => graphics.frame?.(started + 450));
		expect(attackerBody.skeleton.bones[4].rotation.x).toBeCloseTo(0);
		act(() => graphics.frame?.(started + 550));
		expect(Boolean(graphics.scene?.getObjectByName("token-hit"))).toBe(false);
		const defeated = graphics.scene?.children
			.find(({ userData }) => userData.tokenId === target.id)
			?.getObjectByName("token-body");
		expect(defeated?.rotation.z).toBeLessThan(-1.4);
	},
);

it.each([false, true])(
	"mantém o derrotado no tabuleiro e respeita a redução de movimento (%s)",
	(reducedMotion) => {
		const started = 1_000;
		vi.spyOn(performance, "now").mockReturnValue(started);
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: reducedMotion && query === "(prefers-reduced-motion: reduce)",
		}));
		vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
		const attacker = {
			id: "hero",
			name: "Batedora",
			point: { x: 190, y: 150 },
		};
		const target = {
			id: "guard",
			name: "Sentinela",
			point: { x: 230, y: 150 },
		};
		const props = {
			scene: { ...scene, tokens: [attacker, target] },
			cue: null,
			selected: "",
		};
		const view = render(<StudioTable3D {...props} />);
		act(() => graphics.frame?.(started));
		const group = graphics.scene?.children.find(
			({ userData }) => userData.tokenId === target.id,
		);
		const body = group?.getObjectByName("token-body");
		if (!group || !body) throw Error("Alvo ausente");

		view.rerender(
			<StudioTable3D
				{...props}
				defeated={[target.id]}
				attackFeedback={{
					attackerId: attacker.id,
					targetId: target.id,
					outcome: "critical",
					started,
				}}
			/>,
		);
		expect(group.visible).toBe(true);
		if (!reducedMotion) {
			act(() => graphics.frame?.(started + 45));
			expect(body.rotation.z).toBeCloseTo(0);
			expect(graphics.scene?.getObjectByName("token-hit")).toBeUndefined();
			act(() => graphics.frame?.(started + 75));
			expect(graphics.scene?.getObjectByName("token-hit")).toBeDefined();
			act(() => graphics.frame?.(started + 170));
			expect(body.rotation.z).toBeLessThan(-0.25);
			expect(body.rotation.z).toBeGreaterThan(-1.4);
			act(() => graphics.frame?.(started + 270));
		}
		expect(body.rotation.z).toBeLessThan(-1.4);
		expect(group.visible).toBe(true);
	},
);

it.each([
	"hit",
	"miss",
	"targeted",
	"fog",
	"reduced",
	"spell",
	"spell-fog",
	"spell-toggle",
] as const)(
	"mostra o trajeto de um ataque à distância antes do resultado (%s)",
	(scenario) => {
		const started = 1_000;
		vi.spyOn(performance, "now").mockReturnValue(started);
		const motion = Object.assign(new EventTarget(), {
			matches: scenario === "reduced",
		});
		vi.stubGlobal("matchMedia", (query: string) =>
			query === "(prefers-reduced-motion: reduce)"
				? motion
				: { matches: false },
		);
		const spell = scenario.startsWith("spell");
		const inFog = scenario === "fog" || scenario === "spell-fog";
		vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
		const attacker = {
			id: "scout",
			name: "Batedora",
			point: { x: 165, y: 160 },
		};
		const target = {
			id: "guard",
			name: "Sentinela",
			point: { x: 305, y: 160 },
		};
		const props = {
			scene: { ...scene, tokens: [attacker, target] },
			cue: null,
			selected: "",
			fog: inFog
				? { paths: [], exploration: false, visible: [], remembered: [] }
				: undefined,
		};
		if (inFog) fogCoverage.mockImplementation(({ x }) => x > 304);
		const view = render(<StudioTable3D {...props} />);
		view.rerender(
			<StudioTable3D
				{...props}
				attackFeedback={{
					attackerId: attacker.id,
					targetId: target.id,
					outcome: spell
						? "hit"
						: scenario === "hit" || scenario === "miss"
							? scenario
							: "targeted",
					projectile: spell ? "spell" : true,
					started,
				}}
			/>,
		);

		act(() => graphics.frame?.(started + 82));
		act(() => graphics.frame?.(started + 105));
		const bolt = graphics.scene?.getObjectByName(
			spell ? "studio-spell-projectile" : "studio-attack-projectile",
		);
		if (spell)
			expect(
				graphics.scene?.getObjectByName("studio-attack-projectile")?.visible,
			).toBe(false);
		const canAnimate = !inFog && scenario !== "reduced";
		const filaments = graphics.scene?.getObjectByName("studio-spell-filaments");
		const pool = graphics.scene?.getObjectByName("studio-spell-reflection");
		expect(filaments?.visible).toBe(canAnimate && spell);
		expect(pool?.visible).toBe(canAnimate && spell);
		expect(bolt?.visible ?? false).toBe(canAnimate);
		const launchX = bolt?.position.x ?? 0;
		expect(graphics.scene?.getObjectByName("token-hit")).toBeUndefined();

		act(() => graphics.frame?.(started + 130));
		if (canAnimate) expect(bolt?.position.x).toBeGreaterThan(launchX);

		if (scenario === "spell-toggle") {
			const map = screen.getByRole("img", { name: /Mapa 3D/ });
			const cameraPosition = graphics.camera?.position.clone();
			act(() => {
				motion.matches = true;
				motion.dispatchEvent(
					Object.assign(new Event("change"), { matches: true }),
				);
				graphics.frame?.(started + 140);
			});
			expect(bolt?.visible).toBe(false);
			expect(filaments?.visible).toBe(false);
			expect(pool?.visible).toBe(false);
			expect(
				graphics.scene?.getObjectByName("studio-projectile-trail")?.visible,
			).toBe(false);
			expect(graphics.scene?.getObjectByName("token-hit")).toBeUndefined();
			expect(screen.getByRole("img", { name: /Mapa 3D/ })).toBe(map);
			expect(graphics.camera?.position).toEqual(cameraPosition);
			expect(graphics.attempts).toBe(1);
			return;
		}

		act(() => graphics.frame?.(started + (spell ? 355 : 272)));
		expect(bolt?.visible ?? false).toBe(false);
		expect(filaments?.visible).toBe(false);
		expect(pool?.visible).toBe(false);
		expect(Boolean(graphics.scene?.getObjectByName("token-hit"))).toBe(
			scenario === "hit" || scenario === "miss" || (spell && !inFog),
		);
	},
);

it.each([false, true])(
	"anima os membros da miniatura somente quando há movimento e a preferência permite (%s)",
	(reduced) => {
		vi.spyOn(performance, "now").mockReturnValue(5);
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: reduced && query === "(prefers-reduced-motion: reduce)",
		}));
		const token = {
			id: "scout",
			name: "Batedora",
			point: { x: 60, y: 80 },
			figure: "scout" as const,
		};
		const view = render(
			<StudioTable3D
				scene={{ ...scene, tokens: [token] }}
				cue={null}
				selected="scout"
			/>,
		);
		act(() => graphics.frame?.(5));
		const body = graphics.scene?.getObjectByName("token-body");
		if (!(body instanceof SkinnedMesh) || !body.parent)
			throw new Error("Miniatura ausente");
		const skin = body.geometry.getAttribute("skinIndex");
		const vertex = Array.from({ length: skin.count }, (_, index) =>
			skin.getX(index),
		).indexOf(1);
		expect(vertex).toBeGreaterThanOrEqual(0);
		body.parent.updateMatrixWorld(true);
		const rest = body.getVertexPosition(vertex, new Vector3());
		const base = body.parent.getObjectByName("token-base")?.position.clone();

		const moved = { ...token, point: { x: 100, y: 80 } };
		view.rerender(
			<StudioTable3D
				scene={{ ...scene, tokens: [moved] }}
				cue={null}
				selected="scout"
			/>,
		);
		act(() => graphics.frame?.(85));
		body.parent.updateMatrixWorld(true);
		const stepping = body.getVertexPosition(vertex, new Vector3());
		expect(Math.abs(stepping.z - rest.z) > 0.06).toBe(!reduced);
		expect(body.parent.getObjectByName("token-base")?.position).toEqual(base);
		if (!reduced) {
			const [, leftLeg, rightLeg, leftArm] = body.skeleton.bones;
			expect(leftLeg.rotation.x).toBeCloseTo(-rightLeg.rotation.x);
			expect(leftLeg.rotation.x * leftArm.rotation.x).toBeLessThan(0);
			expect(body.rotation.y).toBeCloseTo(Math.PI / 2);
			act(() => graphics.frame?.(180));
			body.parent.updateMatrixWorld(true);
		}
		expect(
			body.getVertexPosition(vertex, new Vector3()).distanceTo(rest),
		).toBeLessThan(0.0001);
	},
);

it("aproxima a miniatura ao localizar no celular e respeita um zoom maior", () => {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query === "(prefers-reduced-motion: reduce)",
	}));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(844);
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	const actor = { id: "scout", name: "Batedora", point: { x: 80, y: 200 } };
	render(
		<StudioTable3D
			scene={{ ...scene, tokens: [actor] }}
			cue={null}
			selected=""
			cameraRef={cameraRef}
		/>,
	);
	const camera = cameraRef.current;
	if (!camera) throw Error("Câmera ausente.");
	const frame = () => act(() => graphics.frame?.(performance.now()));
	frame();
	const initial = graphics.zoom;
	act(() => camera.focus(actor.point, "ausente"));
	frame();
	expect(graphics.zoom).toBe(initial);
	act(() => camera.focus(actor.point));
	frame();
	expect(graphics.zoom).toBe(initial);
	act(() => camera.focus(actor.point, actor.id));
	frame();
	expect(graphics.zoom).toBeGreaterThan(initial);
	expect((graphics.zoom * 844) / 18).toBeCloseTo(58.5);
	expect(camera.pointOnScreen(actor.point)).toBe(true);
	act(() => camera.zoomBy(1.4));
	frame();
	const manual = graphics.zoom;
	act(() => camera.focus(actor.point, actor.id));
	frame();
	expect(graphics.zoom).toBeCloseTo(manual);
	act(() => camera.reframe());
	frame();
	expect(graphics.zoom).toBeCloseTo(initial);
	act(() => camera.focus(actor.point, actor.id, "immersive"));
	frame();
	expect((graphics.zoom * 844) / 18).toBeCloseTo(81.9);
	act(() => camera.zoomBy(1.25));
	frame();
	const zoomed = graphics.zoom;
	act(() => camera.focus(actor.point, actor.id, "immersive"));
	frame();
	expect(graphics.zoom).toBeCloseTo(zoomed);
	act(() => camera.reframe());
	frame();
	expect(graphics.zoom).toBeCloseTo(initial);
});

it("enquadra a região toda em tela vertical e volta ao mapa completo", () => {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query === "(prefers-reduced-motion: reduce)",
	}));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(540);
	const cameraRef: { current: StudioCameraControls | null } = { current: null };
	render(
		<StudioTable3D
			scene={scene}
			cue={null}
			selected=""
			cameraRef={cameraRef}
		/>,
	);
	const camera = cameraRef.current;
	if (!camera) throw Error("Câmera ausente.");
	act(() => graphics.frame?.(performance.now()));
	const overviewZoom = graphics.zoom;
	const from = { x: 330, y: 70 };
	const to = { x: 435, y: 170 };
	act(() => camera.focusRegion(from, to));
	act(() => graphics.frame?.(performance.now()));
	expect(graphics.zoom).toBeGreaterThan(overviewZoom);
	expect(camera.pointOnScreen(from)).toBe(true);
	expect(camera.pointOnScreen(to)).toBe(true);
	expect(camera.pointOnScreen({ x: 0, y: 320 })).toBe(false);
	act(() => camera.reframe());
	act(() => graphics.frame?.(performance.now()));
	expect(graphics.zoom).toBeCloseTo(overviewZoom);
	expect(camera.pointOnScreen({ x: 0, y: 320 })).toBe(true);
});

it("aplica a luz compartilhada também às plantas feitas só de madeira", () => {
	vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(
		function (this: HTMLCanvasElement) {
			// O mapa de iluminação tem 16 amostras por casa nesta planta.
			if (this.width !== 192 || this.height !== 128) return null;
			return {
				createRadialGradient: vi.fn(),
				setTransform: vi.fn(),
				fillRect: vi.fn(),
			} as unknown as ReturnType<HTMLCanvasElement["getContext"]>;
		},
	);
	render(
		<StudioTable3D
			scene={{
				...scene,
				cryptFloor: {
					columns: 12,
					rows: 8,
					cells: [{ col: 1, row: 2, wood: true, variant: 0.5, shaded: false }],
				},
			}}
			cue={null}
			selected=""
		/>,
	);
	act(() => graphics.frame?.(performance.now()));
	const boards = graphics.scene?.getObjectByName("studio-timber-floor");
	if (
		!(boards instanceof Mesh && boards.material instanceof MeshStandardMaterial)
	)
		throw new Error("Assoalho ausente");
	expect(boards.material.customProgramCacheKey()).toContain(
		"studio-light-surface",
	);
});

it("monta as paredes de madeira e reboco na mesa da campanha com assoalho publicado", () => {
	render(
		<StudioTable3D
			scene={{
				...scene,
				title: "Casa",
				walls: [
					{
						id: "inside",
						sceneId: "house",
						kind: "wall",
						x1: 40,
						y1: 40,
						x2: 200,
						y2: 40,
					},
				],
				cryptFloor: {
					columns: 12,
					rows: 8,
					cells: [{ col: 1, row: 2, wood: true, variant: 0.5, shaded: false }],
				},
			}}
			cue={null}
			selected=""
		/>,
	);
	act(() => graphics.frame?.(performance.now()));
	expect(graphics.scene?.getObjectByName("studio-timber-floor")).toBeDefined();
	expect(graphics.scene?.getObjectByName("studio-wall-timber")).toBeDefined();
	expect(graphics.scene?.getObjectByName("studio-wall-plaster")).toBeDefined();
	expect(graphics.scene?.getObjectByName("studio-masonry")).toBeUndefined();
});

it("envia o identificador da janela realmente tocada e ignora o chão na prévia", () => {
	const onOpening = vi.fn();
	render(
		<StudioTable3D
			scene={{
				...scene,
				walls: [
					{
						id: "janela-oeste",
						sceneId: "casa",
						kind: "window",
						x1: 110,
						x2: 150,
						y1: 135,
						y2: 135,
					},
					{
						id: "janela-leste",
						sceneId: "casa",
						kind: "window",
						x1: 310,
						x2: 350,
						y1: 135,
						y2: 135,
					},
				],
			}}
			cue={null}
			selected=""
			pickOpenings
			onOpening={onOpening}
		/>,
	);
	const canvas = mockTouchCanvas();
	act(() => graphics.frame?.(performance.now()));
	const camera = graphics.camera;
	const targets: Object3D[] = [];
	graphics.scene?.traverse((item) => {
		if (item.name === "studio-window-hit-area") targets.push(item);
	});
	if (!camera || targets.length !== 2) throw Error("Janelas ausentes.");
	camera.updateMatrixWorld();
	const projected = new Box3()
		.setFromObject(targets[1])
		.getCenter(new Vector3())
		.project(camera);
	const x = (projected.x + 1) * 240;
	const y = (1 - projected.y) * 160;
	touch(canvas, "pointerdown", 1, x, y);
	touch(canvas, "pointerup", 1, x, y);
	expect(onOpening).toHaveBeenCalledExactlyOnceWith("janela-leste");
	touch(canvas, "pointerdown", 2, 240, 160);
	touch(canvas, "pointerup", 2, 240, 160);
	expect(onOpening).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
	"mostra a onda do contorno junto dos alvos, respeitando movimento reduzido (%s)",
	(reduced) => {
		const startedAt = 1_000;
		vi.spyOn(performance, "now").mockReturnValue(startedAt);
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: reduced && query === "(prefers-reduced-motion: reduce)",
		}));
		const props = {
			scene: {
				...scene,
				tokens: [{ id: "guard", name: "Sentinela", point: { x: 220, y: 155 } }],
			},
			cue: null,
			selected: "",
		};
		const view = render(<StudioTable3D {...props} />);
		view.rerender(
			<StudioTable3D
				{...props}
				areaImpact={{
					effect: "frost",
					id: "batch",
					sceneId: "test",
					startedAt,
					tokenIds: ["guard"],
					footprint: {
						origin: { x: 180, y: 140 },
						points: [
							{ x: 180, y: 140 },
							{ x: 280, y: 140 },
							{ x: 280, y: 180 },
						],
					},
				}}
			/>,
		);
		act(() => graphics.frame?.(startedAt + 90));
		const wave = graphics.scene?.getObjectByName("studio-area-impact");
		const motes = graphics.scene?.getObjectByName("studio-arcane-motes");
		if (reduced) {
			expect(motes).toBeUndefined();
			expect(wave).toBeUndefined();
			return;
		}
		if (!(wave instanceof Mesh) || !(wave.material instanceof ShaderMaterial))
			throw Error("Onda do molde ausente.");
		expect(wave.material.uniforms.progress.value).toBeGreaterThan(0);
		if (!(motes instanceof Mesh) || !(motes.material instanceof ShaderMaterial))
			throw Error("Faíscas ausentes.");
		expect(motes.material.uniforms.progress).toBe(
			wave.material.uniforms.progress,
		);
		expect(motes.material.uniforms.fogMask).toBe(
			wave.material.uniforms.fogMask,
		);
		expect(wave.material.uniforms.element.value).toBe(2);
		expect(motes.material.uniforms.element).toBe(
			wave.material.uniforms.element,
		);
		expect(motes.material.uniforms.waveSpeed).toBe(
			wave.material.uniforms.waveSpeed,
		);
		const disposeMotes = vi.spyOn(motes.geometry, "dispose");
		expect(graphics.scene?.getObjectByName("token-aura-area")).toBeDefined();
		act(() => graphics.frame?.(startedAt + 460));
		expect(disposeMotes).not.toHaveBeenCalled();
		act(() => graphics.frame?.(startedAt + 770));
		expect(disposeMotes).toHaveBeenCalledOnce();
		expect(
			graphics.scene?.getObjectByName("studio-arcane-motes"),
		).toBeUndefined();
		expect(
			graphics.scene?.getObjectByName("studio-area-impact"),
		).toBeUndefined();
	},
);

it("interrompe a aura da miniatura que saiu de visão durante o impacto e não a repete ao reabrir a porta", () => {
	const startedAt = 1000;
	vi.spyOn(performance, "now").mockReturnValue(startedAt);
	const props = {
		scene: {
			...scene,
			tokens: [{ id: "guard", name: "Sentinela", point: { x: 220, y: 155 } }],
		},
		cue: null,
		selected: "",
		fog: { paths: [], exploration: true, visible: [], remembered: [] },
	};
	const impact = {
		id: "burst",
		sceneId: "test",
		tokenIds: ["guard"],
		startedAt,
	};
	const view = render(<StudioTable3D {...props} />);
	view.rerender(<StudioTable3D {...props} areaImpact={impact} />);
	act(() => graphics.frame?.(startedAt + 70));
	const pulse = () => graphics.scene?.getObjectByName("token-aura-area");
	expect(pulse()).toBeDefined();
	fogCoverage.mockImplementation((_, purpose) => purpose === "combat");
	view.rerender(
		<StudioTable3D {...props} fog={{ ...props.fog }} areaImpact={impact} />,
	);
	act(() => graphics.frame?.(startedAt + 110));
	expect(pulse()).toBeUndefined();
	view.rerender(
		<StudioTable3D
			{...props}
			fog={{ ...props.fog }}
			areaImpact={{ ...impact, id: "oculto" }}
		/>,
	);
	act(() => graphics.frame?.(startedAt + 140));
	expect(pulse()).toBeUndefined();
	fogCoverage.mockReturnValue(false);
	view.rerender(
		<StudioTable3D
			{...props}
			fog={{ ...props.fog }}
			areaImpact={{ ...impact, id: "oculto" }}
		/>,
	);
	act(() => graphics.frame?.(startedAt + 165));
	expect(pulse()).toBeUndefined();
});

it.each([
	"junto",
	"durante",
	"interrompido",
	"reduzido",
	"aba oculta",
] as const)(
	"revela o dano não letal no impacto ou ao interromper o voo (%s)",
	(when) => {
		const started = 1000;
		vi.spyOn(performance, "now").mockReturnValue(started);
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches:
				when === "reduzido" && query === "(prefers-reduced-motion: reduce)",
		}));
		const canvas: { getContext(key: "2d"): CanvasRenderingContext2D | null } =
			HTMLCanvasElement.prototype;
		const text = vi.fn();
		const bars = vi.fn();
		vi.spyOn(canvas, "getContext").mockImplementation(function (
			this: HTMLCanvasElement,
		) {
			if (this.width !== 128 && this.width !== 384) return null;
			return {
				canvas: this,
				measureText: () => ({ width: 53 }),
				fillText: text,
				fillRect: bars,
				beginPath: vi.fn(),
				roundRect: vi.fn(),
				clearRect: vi.fn(),
				fill: vi.fn(),
				stroke: vi.fn(),
				save: vi.fn(),
				restore: vi.fn(),
				clip: vi.fn(),
			} as unknown as CanvasRenderingContext2D;
		});
		vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
		const scout = { id: "scout", name: "Batedora", point: { x: 165, y: 160 } };
		const guard = { id: "guard", name: "Guardião", point: { x: 305, y: 160 } };
		const attack = {
			attackerId: scout.id,
			targetId: guard.id,
			outcome: "hit",
			projectile: "spell",
			started,
		} as const;
		const props = (current: number) => ({
			scene: {
				...scene,
				tokens: [
					scout,
					{ ...guard, vitals: { current, max: 20, temporary: 0 } },
				],
			},
			cue: null,
			selected: "",
		});
		const view = render(<StudioTable3D {...props(20)} />);
		expect(bars).toHaveBeenCalledWith(4, 4, 120, 12);
		view.rerender(
			<StudioTable3D
				{...props(when === "durante" ? 20 : 12)}
				attackFeedback={attack}
			/>,
		);
		act(() => graphics.frame?.(started + 82));
		if (when === "durante")
			view.rerender(<StudioTable3D {...props(12)} attackFeedback={attack} />);
		act(() => graphics.frame?.(started + 130));
		if (when !== "reduzido") {
			expect(bars).not.toHaveBeenCalledWith(4, 4, 72, 12);
			expect(text).not.toHaveBeenCalled();
			if (when === "aba oculta") {
				vi.spyOn(document, "hidden", "get").mockReturnValue(true);
				act(() => {
					document.dispatchEvent(new Event("visibilitychange"));
				});
				expect(bars).toHaveBeenCalledWith(4, 4, 72, 12);
				expect(text).not.toHaveBeenCalled();
				expect(playCombat).not.toHaveBeenCalled();
				return;
			}
			if (when === "interrompido")
				view.rerender(<StudioTable3D {...props(12)} />);
			else act(() => graphics.frame?.(started + 355));
		}
		expect(bars).toHaveBeenCalledWith(4, 4, 72, 12);
		expect(text).toHaveBeenCalledTimes(1);
		expect(text.mock.calls[0][0]).toBe("−8");
	},
);

it("projeta a mira da casa proposta e devolve a origem à miniatura ao cancelar", () => {
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
	const scout = { id: "scout", name: "Batedora", point: { x: 80, y: 120 } };
	const guard = { id: "guard", name: "Guardião", point: { x: 320, y: 120 } };
	const props = {
		scene: { ...scene, tokens: [scout, guard] },
		cue: null,
		selected: scout.id,
	};
	const aim = { attackerId: scout.id, targetId: guard.id, obstructed: false };
	const view = render(<StudioTable3D {...props} attackAim={aim} />);
	act(() => graphics.frame?.(10));
	const mesh = graphics.scene?.getObjectByName("studio-attack-aim");
	if (!(mesh instanceof Mesh) || !(mesh.material instanceof ShaderMaterial))
		throw Error("Mira ausente");
	const start = mesh.position.clone();
	const originalLength = mesh.scale.y;
	expect(mesh.material.uniforms.segments.value).toBe(0);
	view.rerender(
		<StudioTable3D
			{...props}
			attackAim={{ ...aim, previewFrom: { x: 200, y: 120 } }}
		/>,
	);
	act(() => graphics.frame?.(30));
	expect(mesh.position.x).toBeGreaterThan(start.x);
	expect(mesh.scale.y).toBeCloseTo(originalLength / 2);
	expect(mesh.material.uniforms.segments.value).toBeGreaterThan(0);
	view.rerender(<StudioTable3D {...props} attackAim={aim} />);
	act(() => graphics.frame?.(60));
	expect(mesh.position).toEqual(start);
	expect(mesh.scale.y).toBeCloseTo(originalLength);
	expect(mesh.material.uniforms.segments.value).toBe(0);
	expect(graphics.attempts).toBe(1);
});

function attackFixture(fog = false) {
	const started = 1_000;
	vi.spyOn(performance, "now").mockReturnValue(started);
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
	const actor = {
		id: "hero",
		name: "Batedora",
		point: { x: 165, y: 160 },
		facing: 180,
	};
	const enemy = { id: "guard", name: "Guardião", point: { x: 240, y: 160 } };
	const props = {
		scene: { ...scene, tokens: [actor, enemy] },
		cue: null,
		selected: "",
		fog: fog
			? { paths: [], exploration: true, visible: [], remembered: [] }
			: undefined,
	};
	const view = render(<StudioTable3D {...props} />);
	const feedback = {
		attackerId: actor.id,
		targetId: enemy.id,
		started,
		outcome: "hit",
	} as const;
	function frame(ms: number) {
		act(() => graphics.frame?.(started + ms));
	}
	function piece(id: string) {
		const mesh = graphics.scene?.children
			.find((child) => child.userData.tokenId === id)
			?.getObjectByName("token-body");
		if (!(mesh instanceof SkinnedMesh)) throw new Error("Miniatura ausente");
		return mesh;
	}
	return { props, actor, enemy, frame, feedback, view, piece };
}

it("troca para movimento reduzido no meio da rota e respeita uma posição mais recente", () => {
	const motion = Object.assign(new EventTarget(), { matches: false });
	vi.stubGlobal("matchMedia", (query: string) =>
		query === "(prefers-reduced-motion: reduce)" ? motion : { matches: false },
	);
	const { actor, enemy, view, props, frame, piece } = attackFixture();
	frame(0);
	const body = piece(actor.id);
	const group = body.parent;
	if (!group) throw new Error("Peça ausente");
	const initial = group.position.clone();
	const path = [actor.point, { x: 165, y: 240 }, { x: 245, y: 240 }];
	view.rerender(
		<StudioTable3D
			{...props}
			scene={{
				...scene,
				tokens: [
					{ ...actor, point: path[2], travelPath: path, facing: 90 },
					enemy,
				],
			}}
		/>,
	);
	frame(150);
	expect(group.position.distanceTo(initial)).toBeGreaterThan(0.1);
	act(() => {
		motion.matches = true;
		motion.dispatchEvent(Object.assign(new Event("change"), { matches: true }));
	});
	view.rerender(
		<StudioTable3D
			{...props}
			scene={{
				...scene,
				tokens: [{ ...actor, point: { x: 85, y: 160 }, facing: 270 }, enemy],
			}}
		/>,
	);
	frame(166);
	frame(900);
	expect(group.position.x).toBeCloseTo(initial.x - 4);
	expect(group.position.z).toBeCloseTo(initial.z);
	expect(body.rotation.y).toBeCloseTo(-Math.PI / 2);
	for (const bone of body.skeleton.bones)
		expect(bone.quaternion.w).toBeCloseTo(1);
});

it.each(["com curva", "em linha reta"] as const)(
	"preserva a curva e o giro se a segunda ordem chegar %s",
	(kind) => {
		const { actor, enemy, view, props, piece, frame } = attackFixture();
		function move(travelPath: { x: number; y: number }[], facing: number) {
			view.rerender(
				<StudioTable3D
					{...props}
					scene={{
						...scene,
						tokens: [
							{
								...actor,
								point: travelPath[travelPath.length - 1],
								travelPath: travelPath.length > 2 ? travelPath : undefined,
								facing,
							},
							enemy,
						],
					}}
				/>,
			);
		}
		frame(0);
		const initial = piece(actor.id).parent?.position.clone();
		if (!initial) throw Error("Peça ausente");
		const first = [actor.point, { x: 165, y: 240 }, { x: 245, y: 240 }];
		move(first, 90);
		frame(165);
		const body = piece(actor.id);
		const pos = body.parent?.position;
		if (!pos) throw Error("Posição ausente");
		expect(pos.x).toBeCloseTo(initial.x);
		expect(pos.z).toBeGreaterThan(initial.z);
		const before = pos.clone();
		const second =
			kind === "com curva"
				? [first[2], { x: 245, y: 280 }, { x: 285, y: 280 }]
				: [first[2], { x: 285, y: 280 }];
		vi.mocked(performance.now).mockReturnValue(1165);
		move(second, 90);
		frame(166);
		expect(pos.distanceTo(before)).toBeLessThan(0.001);
		frame(245);
		expect(pos.x).toBeCloseTo(initial.x);
		move(second, 270);
		frame(1600);
		expect(pos.x).toBeCloseTo(initial.x + 6);
		expect(pos.z).toBeCloseTo(initial.z + 6);
		expect(body.rotation.y).toBeCloseTo(-Math.PI / 2);
		for (const b of body.skeleton.bones) expect(b.quaternion.w).toBeCloseTo(1);
	},
);

it("respeita o novo giro da mesa após o ataque e limpa o gesto do alvo ao mudar o resultado", () => {
	const { props, actor, enemy, frame, feedback, view, piece } = attackFixture();
	view.rerender(<StudioTable3D {...props} attackFeedback={feedback} />);
	frame(45);
	const body = piece(actor.id);
	expect(body.rotation.y).toBeCloseTo(Math.PI / 2);
	const updated = {
		...props,
		scene: { ...scene, tokens: [{ ...actor, facing: 270 }, enemy] },
	};
	view.rerender(<StudioTable3D {...updated} attackFeedback={feedback} />);
	frame(78);
	frame(116);
	expect(playCombat).toHaveBeenCalledExactlyOnceWith("hit");
	const defender = piece(enemy.id).getObjectByName("token-reaction");
	expect(defender?.quaternion.w).toBeLessThan(0.999);
	frame(200);
	expect(body.rotation.y).toBeCloseTo(-Math.PI / 2);
	view.rerender(<StudioTable3D {...updated} />);
	frame(211);
	expect(defender?.quaternion.w).toBe(1);
	expect(graphics.scene?.getObjectByName("token-hit")).toBeUndefined();
});

it.each([32, 115])(
	"não retoma a magia nem o som ao voltar à aba ocultada aos %d ms",
	(ms) => {
		const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
		const { props, actor, frame, feedback, view, piece } = attackFixture();
		view.rerender(
			<StudioTable3D
				{...props}
				attackFeedback={{ ...feedback, projectile: "spell" }}
			/>,
		);
		if (ms > 74) frame(76);
		frame(ms);
		const actorBody = piece(actor.id);
		expect(Math.abs(actorBody.skeleton.bones[4].rotation.x)).toBeGreaterThan(
			0.1,
		);
		hidden.mockReturnValue(true);
		act(() => {
			document.dispatchEvent(new Event("visibilitychange"));
		});
		expect(actorBody.skeleton.bones[4].rotation.x).toBeCloseTo(0);
		hidden.mockReturnValue(false);
		act(() => {
			document.dispatchEvent(new Event("visibilitychange"));
		});
		for (const t of [155, 210, 266, 340]) {
			frame(t);
			expect(
				graphics.scene?.getObjectByName("studio-spell-projectile")?.visible ??
					false,
			).toBe(false);
			expect(graphics.scene?.getObjectByName("token-hit")).toBeUndefined();
		}
		expect(playCombat).not.toHaveBeenCalled();
	},
);

it("confere a névoa na posição do quadro de impacto antes de tocar o som", () => {
	fogCoverage.mockImplementation(({ x }) => x >= 268);
	const { props, actor, enemy, frame, feedback, view, piece } =
		attackFixture(true);
	const destination = { ...enemy, point: { x: 320, y: 160 } };
	view.rerender(
		<StudioTable3D
			{...props}
			scene={{ ...scene, tokens: [actor, destination] }}
			attackFeedback={feedback}
		/>,
	);
	frame(45);
	expect(
		Math.abs(piece(actor.id).skeleton.bones[4].rotation.x),
	).toBeGreaterThan(0.02);
	frame(76);
	frame(123);
	expect(playCombat).not.toHaveBeenCalled();
	expect(graphics.scene?.getObjectByName("token-hit")).toBeUndefined();
	expect(piece(enemy.id).getObjectByName("token-reaction")?.quaternion.w).toBe(
		1,
	);
});

it.each(["névoa", "cancelamento", "movimento reduzido"] as const)(
	"encerra o preparo da magia sem deixar brilho, rastro ou som em caso de %s",
	(mode) => {
		const motion = Object.assign(new EventTarget(), { matches: false });
		vi.stubGlobal("matchMedia", (query: string) =>
			query === "(prefers-reduced-motion: reduce)"
				? motion
				: { matches: false },
		);
		const { props, frame, feedback, view } = attackFixture(true);
		const spell = { ...feedback, projectile: "spell" } as const;
		view.rerender(<StudioTable3D {...props} attackFeedback={spell} />);
		frame(32);
		const orb = graphics.scene?.getObjectByName("studio-spell-projectile");
		expect(orb?.visible).toBe(true);
		const early = orb?.position.clone();
		frame(59);
		expect(orb?.position.distanceTo(early ?? new Vector3())).toBeGreaterThan(
			0.02,
		);
		expect(
			graphics.scene?.getObjectByName("studio-spell-filaments")?.visible,
		).toBe(false);
		if (mode === "movimento reduzido") {
			act(() => {
				motion.matches = true;
				motion.dispatchEvent(
					Object.assign(new Event("change"), { matches: true }),
				);
			});
		} else if (mode === "névoa") {
			fogCoverage.mockImplementation(({ x }) => x > 215);
			view.rerender(
				<StudioTable3D
					{...props}
					fog={{ paths: [], exploration: true, visible: [], remembered: [] }}
					attackFeedback={spell}
				/>,
			);
		} else view.rerender(<StudioTable3D {...props} />);
		for (const ms of [65, 85, 142, 260, 375]) {
			frame(ms);
			expect(orb?.visible).toBe(false);
			expect(
				graphics.scene?.getObjectByName("studio-spell-reflection")?.visible,
			).toBe(false);
			expect(
				graphics.scene?.getObjectByName("studio-spell-filaments")?.visible,
			).toBe(false);
		}
		expect(playCombat).not.toHaveBeenCalled();
	},
);

it("mantém a passada se o atacante andar durante a preparação e só produz um impacto", () => {
	const { actor, enemy, view, props, feedback, frame, piece } = attackFixture();
	view.rerender(<StudioTable3D {...props} attackFeedback={feedback} />);
	frame(25);
	const step = { ...actor, point: { x: 165, y: 240 } };
	view.rerender(
		<StudioTable3D
			{...props}
			scene={{ ...scene, tokens: [step, enemy] }}
			attackFeedback={feedback}
		/>,
	);
	frame(60);
	const body = piece(actor.id);
	expect(body.rotation.y).toBeCloseTo(0);
	expect(body.skeleton.bones[1].rotation.x).toBeGreaterThan(0.25);
	expect(body.skeleton.bones[4].rotation.z).toBeCloseTo(0);
	frame(125);
	frame(210);
	expect(playCombat).toHaveBeenCalledExactlyOnceWith("hit");
	expect(body.skeleton.bones[1].rotation.x).toBeCloseTo(0);
});

describe("câmera de ação", () => {
	afterEach(() => {
		useStudioGraphics.setState({ actionCamera: false });
	});
	function encounter() {
		vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
		const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
		useStudioGraphics.setState({ actionCamera: true });
		const cameraRef: { current: StudioCameraControls | null } = {
			current: null,
		};
		const props = {
			scene: {
				...scene,
				tokens: [
					{ id: "hero", name: "Batedora", point: { x: 225, y: 170 } },
					{ id: "guard", name: "Guardião", point: { x: 275, y: 170 } },
					{ id: "mage", name: "Acólita", point: { x: 360, y: 80 } },
				],
			},
			cue: null,
			selected: "",
			cameraRef,
			focusTurn: { key: "1:hero", tokenId: "hero" },
		};
		const { rerender } = render(<StudioTable3D {...props} />);
		function tick(time: number) {
			clock.mockReturnValue(time);
			act(() => graphics.frame?.(time));
		}
		tick(1250);
		const controls = cameraRef.current;
		const camera = graphics.camera;
		if (!controls || !camera) throw Error("Câmera ausente");
		const initial = {
			position: camera.position.clone(),
			rotation: camera.quaternion.clone(),
			zoom: graphics.zoom,
		};
		const restored = () => {
			expect(camera.position.distanceTo(initial.position)).toBeLessThan(1e-6);
			expect(camera.quaternion.angleTo(initial.rotation)).toBeLessThan(1e-6);
			// Com a névoa ativa o render passa por outro compositor.
			expect(camera).toHaveProperty("zoom", expect.closeTo(initial.zoom));
		};
		const attackFeedback = {
			attackerId: "hero",
			targetId: "guard",
			outcome: "hit" as const,
			started: 1250,
		};
		return {
			props,
			rerender,
			controls,
			camera,
			initial,
			tick,
			restored,
			attackFeedback,
		};
	}
	it("mantém os dois em cena até o impacto e retorna ao zoom e à órbita do usuário", () => {
		const {
			props,
			rerender,
			controls,
			camera,
			initial,
			tick,
			restored,
			attackFeedback,
		} = encounter();
		rerender(<StudioTable3D {...props} attackFeedback={attackFeedback} />);
		tick(1450);
		expect(graphics.zoom).toBeGreaterThan(initial.zoom * 2);
		expect(camera.quaternion.angleTo(initial.rotation)).toBeGreaterThan(0.1);
		for (const token of props.scene.tokens.slice(0, 2))
			expect(controls.pointOnScreen(token.point)).toBe(true);
		tick(1540);
		expect(playCombat).toHaveBeenCalledOnce();
		tick(2020);
		expect(graphics.zoom).toBeGreaterThan(initial.zoom * 2);
		tick(2930);
		restored();
		expect(playCombat).toHaveBeenCalledOnce();
	});
	it("mostra o ataque anterior quando o próximo turno chega no mesmo quadro", () => {
		const { props, rerender, camera, initial, tick, attackFeedback } =
			encounter();
		rerender(
			<StudioTable3D
				{...props}
				focusTurn={{ key: "1:mage", tokenId: "mage" }}
				attackFeedback={attackFeedback}
			/>,
		);
		tick(1450);
		expect(graphics.zoom).toBeGreaterThan(initial.zoom * 2);
		tick(2930);
		expect(graphics.zoom).toBeCloseTo(initial.zoom);
		const next = new Vector3(6, 0, -4).project(camera);
		expect(Math.hypot(next.x, next.y)).toBeLessThan(1e-6);
	});
	it("não leva a câmera ao próximo personagem se a névoa o esconde durante o golpe", () => {
		const { props, rerender, tick, restored, attackFeedback } = encounter();
		const update = {
			...props,
			focusTurn: { key: "1:mage", tokenId: "mage" },
			attackFeedback,
		};
		rerender(<StudioTable3D {...update} />);
		tick(1450);
		fogCoverage.mockImplementation(({ x }) => x > 330);
		rerender(
			<StudioTable3D
				{...update}
				fog={{ paths: [], exploration: true, visible: [], remembered: [] }}
			/>,
		);
		tick(2930);
		restored();
	});
	it("interrompe a aproximação se a névoa cobre a outra miniatura e não repete o golpe", () => {
		const { props, rerender, tick, restored, attackFeedback } = encounter();
		const fog = { paths: [], exploration: true, visible: [], remembered: [] };
		rerender(
			<StudioTable3D {...props} fog={fog} attackFeedback={attackFeedback} />,
		);
		tick(1360);
		fogCoverage.mockImplementation(({ x }) => x > 260);
		rerender(
			<StudioTable3D
				{...props}
				fog={{ ...fog }}
				attackFeedback={attackFeedback}
			/>,
		);
		// O alvo reaparece antes de o próximo quadro ser desenhado.
		restored();
		fogCoverage.mockReturnValue(false);
		rerender(
			<StudioTable3D
				{...props}
				fog={{ ...fog }}
				attackFeedback={attackFeedback}
			/>,
		);
		tick(1500);
		tick(1650);
		tick(3000);
		restored();
		expect(playCombat).not.toHaveBeenCalled();
	});
	it("preserva o zoom manual mesmo depois que termina o efeito", () => {
		const { props, rerender, controls, camera, tick, initial, attackFeedback } =
			encounter();
		rerender(<StudioTable3D {...props} attackFeedback={attackFeedback} />);
		tick(1460);
		act(() => controls.zoomBy(0.81));
		tick(1500);
		const manual = camera.position.clone(),
			zoom = graphics.zoom;
		expect(zoom).toBeGreaterThan(initial.zoom);
		tick(3100);
		expect(camera.position.equals(manual)).toBe(true);
		expect(graphics.zoom).toBe(zoom);
	});
	it("restaura a vista quando a aba perde visibilidade e não recomeça na volta", () => {
		const { props, rerender, tick, restored, attackFeedback } = encounter();
		const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
		rerender(<StudioTable3D {...props} attackFeedback={attackFeedback} />);
		tick(1360);
		hidden.mockReturnValue(true);
		act(() => {
			document.dispatchEvent(new Event("visibilitychange"));
		});
		hidden.mockReturnValue(false);
		act(() => {
			document.dispatchEvent(new Event("visibilitychange"));
		});
		tick(1550);
		restored();
		expect(playCombat).not.toHaveBeenCalled();
	});
});
