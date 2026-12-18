import {
	type BufferGeometry,
	Mesh,
	Scene,
	type ShaderMaterial,
	Vector3,
} from "three";
import { expect, it, vi } from "vitest";
import { mountStudioMoveRange } from "./studio-move-range";

function setup() {
	const scene = new Scene();
	const range = mountStudioMoveRange(
		scene,
		({ x, y }) => new Vector3(x / 10 - 3, 0, y / 10 - 4),
	);
	const mesh = scene.getObjectByName("studio-move-range") as Mesh<
		BufferGeometry,
		ShaderMaterial
	>;
	expect(mesh).toBeInstanceOf(Mesh);
	return { scene, range, mesh };
}

it("une casas vizinhas, preserva o recorte no canto e não duplica a superfície", () => {
	const { scene, range, mesh } = setup();
	const center = { x: 15.5, y: 35.25 };
	range.update({
		cell: 10,
		centers: [center, { x: 25.5, y: 35.25 }, { x: 15.5, y: 45.25 }, center],
	});

	expect(scene.children).toHaveLength(1);
	expect(mesh.visible).toBe(true);
	expect(mesh.geometry.index?.count).toBe(3 * 6);
	const { position, joinedEdges, joinedCorners } = mesh.geometry.attributes;
	expect(position.count).toBe(3 * 4);
	expect(position.getX(0)).toBeCloseTo(-1.95);
	expect(position.getZ(0)).toBeCloseTo(-0.975);
	expect(position.getY(0)).toBeGreaterThan(0.04);
	expect(position.getY(0)).toBeLessThan(0.14);
	expect(position.getX(2)).toBe(position.getX(4));
	expect(position.getZ(2)).toBe(position.getZ(8));
	const flags = (a: typeof joinedEdges, i: number) => [
		a.getX(i),
		a.getY(i),
		a.getZ(i),
		a.getW(i),
	];
	for (let i = 0; i < 4; i++) {
		expect(flags(joinedEdges, i)).toEqual([0, 0, 1, 1]);
		expect(flags(joinedEdges, i + 4)).toEqual([1, 0, 0, 0]);
		expect(flags(joinedEdges, i + 8)).toEqual([0, 1, 0, 0]);
		expect(flags(joinedCorners, i)).toEqual([0, 0, 0, 0]);
		expect(flags(joinedCorners, i + 4)).toEqual([0, 0, 0, 1]);
		expect(flags(joinedCorners, i + 8)).toEqual([0, 1, 0, 0]);
	}
	expect(mesh.material.transparent).toBe(true);
	expect(mesh.material.depthTest).toBe(true);
	expect(mesh.material.depthWrite).toBe(false);
	expect(mesh.renderOrder).toBeLessThan(0);
	range.dispose();
});

it("mantém um só lote no tabuleiro e libera os recursos ao mudar de turno e fechar", () => {
	const { scene, range, mesh } = setup();
	const first = {
		cell: 10,
		centers: Array.from({ length: 400 }, (_, index) => ({
			x: (index % 20) * 10,
			y: Math.floor(index / 20) * 10,
		})),
	};
	expect(mesh.visible).toBe(false);
	range.update(first);
	expect(mesh.geometry.index?.count).toBe(400 * 6);
	expect(scene.children).toHaveLength(1);
	const firstDisposed = vi.spyOn(mesh.geometry, "dispose");
	range.update(first);
	expect(firstDisposed).not.toHaveBeenCalled();
	range.update({ cell: 10, centers: [{ x: 10, y: 10 }] });
	expect(firstDisposed).toHaveBeenCalledOnce();
	expect(mesh.geometry.index?.count).toBe(6);
	const geometryDisposed = vi.spyOn(mesh.geometry, "dispose");
	const materialDisposed = vi.spyOn(mesh.material, "dispose");
	range.update(null);
	expect(mesh.visible).toBe(false);
	range.update({ cell: 10, centers: [] });
	expect(mesh.visible).toBe(false);
	range.dispose();
	expect(scene.children).toHaveLength(0);
	expect(geometryDisposed).toHaveBeenCalledOnce();
	expect(materialDisposed).toHaveBeenCalledOnce();
});
