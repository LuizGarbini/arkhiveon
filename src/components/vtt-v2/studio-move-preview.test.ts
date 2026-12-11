import { Group, type Mesh, Scene, Vector3 } from "three";
import { expect, it } from "vitest";
import { mountStudioMovePreview } from "./studio-move-preview";

it("desenha as curvas da rota e esconde os trechos antigos ao voltar ao movimento direto", () => {
	const scene = new Scene();
	const preview = mountStudioMovePreview(
		scene,
		({ x, y }) => new Vector3(x, 0, y),
		1,
	);
	const from = { x: 1, y: 1 };
	const turn = { x: 1, y: 4 };
	const to = { x: 5, y: 4 };
	preview.update({ from, to, path: [from, turn, to], blocked: false });
	const [layer] = scene.children;
	expect(layer).toBeInstanceOf(Group);
	const [arrive, first, second] = layer.children as Mesh[];
	expect(arrive.position.toArray()).toEqual([5, 0.14, 4]);
	expect(first.position.toArray()).toEqual([1, 0.14, 2.5]);
	expect(first.scale.x).toBeCloseTo(3);
	expect(second.position.z).toBe(4);
	expect(second.scale.x).toBeCloseTo(4 - 0.37);

	preview.update({ from, to, blocked: true });
	expect(first.visible).toBe(true);
	expect(second.visible).toBe(false);
	preview.update(null);
	expect(layer.visible).toBe(false);
	preview.dispose();
	expect(scene.children).toHaveLength(0);
});
