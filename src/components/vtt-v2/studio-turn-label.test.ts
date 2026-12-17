import { Group, OrthographicCamera, Scene, type Sprite } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { mountStudioTurnLabel } from "./studio-turn-label";

afterEach(() => vi.unstubAllGlobals());

function setup() {
	const fillText = vi.fn();
	const context = {
		measureText: (label: string) => ({ width: label.length * 6 }),
		scale: vi.fn(),
		beginPath: vi.fn(),
		roundRect: vi.fn(),
		fill: vi.fn(),
		stroke: vi.fn(),
		moveTo: vi.fn(),
		lineTo: vi.fn(),
		closePath: vi.fn(),
		arc: vi.fn(),
		fillText,
	};
	vi.stubGlobal("document", {
		createElement: () => ({
			getContext: () => context,
			width: 0,
			height: 0,
		}),
	});
	vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
	const scene = new Scene();
	const label = mountStudioTurnLabel({} as HTMLElement, scene);
	const sprite = scene.children[0] as Sprite;
	return { scene, label, sprite, fillText };
}

it("preserva o nome inteiro diante de paredes, mas respeita a névoa e a ocultação da peça", () => {
	const { label, sprite } = setup();
	const camera = new OrthographicCamera(-8, 8, 5, -5);
	camera.position.set(4, 5, 9);
	camera.lookAt(0, 0, 0);
	camera.updateMatrixWorld();
	const scout = new Group();
	label?.setActor("Batedora", scout);
	label?.paint(0.04, () => false, camera);
	expect(sprite.visible).toBe(true);
	expect(sprite.material.depthTest).toBe(false);
	expect(sprite.material.depthWrite).toBe(false);
	expect(sprite.renderOrder).toBeGreaterThan(0);
	label?.paint(0.04, () => true, camera);
	expect(sprite.visible).toBe(false);
	scout.visible = false;
	label?.paint(0.04, () => false, camera);
	expect(sprite.visible).toBe(false);
	label?.dispose();
});

it("troca a textura ao mudar para um nome mais longo e oculta o marcador sob a névoa", () => {
	const { scene, label, sprite, fillText } = setup();
	const scout = new Group();
	const guardian = new Group();
	guardian.position.set(5, 2, -9);

	label?.setActor("Batedora", scout);
	label?.paint(0.04, () => false);
	expect(sprite.visible).toBe(true);
	expect(fillText).toHaveBeenLastCalledWith("Batedora", 21, 12.5);
	const previous = sprite.material.map;
	const disposed = vi.fn();
	previous?.addEventListener("dispose", disposed);

	label?.setActor("Guardião da cripta", guardian);
	label?.paint(0.04, () => false);
	expect(fillText).toHaveBeenLastCalledWith("Guardião da cripta", 21, 12.5);
	expect(sprite.material.map).not.toBe(previous);
	expect(disposed).toHaveBeenCalledOnce();
	expect(sprite.position.toArray()).toEqual([5, 3.04, -9]);

	label?.paint(0.04, () => true);
	expect(sprite.visible).toBe(false);
	label?.dispose();
	expect(scene.children).toHaveLength(0);
});
