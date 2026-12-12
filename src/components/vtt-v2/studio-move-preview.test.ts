import {
	Group,
	type Mesh,
	type MeshBasicMaterial,
	Scene,
	Vector3,
} from "three";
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

it("diferencia o excedente da rota e mantém o bloqueio de parede prioritário", () => {
	const scene = new Scene();
	const preview = mountStudioMovePreview(
		scene,
		({ x, y }) => new Vector3(x, 0, y),
		1,
	);
	const from = { x: 0, y: 0 };
	const turn = { x: 0, y: 2 };
	const to = { x: 6, y: 2 };
	const path = [from, turn, to];
	const overflow = { segment: 1, fraction: 0.5 };
	preview.update({ from, to, path, overflow, blocked: false });
	const [end, first, within, beyond] = scene.children[0].children as Mesh<
		never,
		MeshBasicMaterial
	>[];
	expect(within.scale.x).toBeCloseTo(3);
	expect(within.position.x).toBeCloseTo(1.5);
	expect(within.material).toBe(first.material);
	expect(beyond.scale.x).toBeCloseTo(3 - 0.37);
	expect(beyond.material).toBe(end.material);
	expect(beyond.material).not.toBe(within.material);
	expect(beyond.scale.z).toBeLessThan(within.scale.z);
	const warning = end.material;

	preview.update({ from, to, path, overflow, blocked: true });
	expect(end.material).not.toBe(warning);
	expect(within.material).toBe(end.material);
	expect(beyond.visible).toBe(false);
	preview.dispose();
});
