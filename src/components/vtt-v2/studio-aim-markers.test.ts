import {
	Group,
	type InstancedBufferGeometry,
	Mesh,
	Scene,
	type ShaderMaterial,
} from "three";
import { expect, it, vi } from "vitest";
import { mountStudioAimMarkers } from "./studio-aim-markers";
import type { StudioAimStatus } from "./studio-aim-status";

function setup() {
	const scene = new Scene();
	const markers = mountStudioAimMarkers(scene, 1);
	const mesh = scene.getObjectByName("studio-aim-markers") as Mesh<
		InstancedBufferGeometry,
		ShaderMaterial
	>;
	expect(mesh).toBeInstanceOf(Mesh);
	return { scene, markers, mesh };
}

it("distingue os cinco estados num só lote sem cobrir as miniaturas ou interceptar o toque", () => {
	const { scene, markers, mesh } = setup();
	const statuses: StudioAimStatus[] = [
		"normal",
		"long",
		"outside",
		"blocked",
		"unknown",
	];
	const tokens = new Map(statuses.map((id) => [id, new Group()]));
	expect(mesh.visible).toBe(false);
	markers.update(new Map(statuses.map((id) => [id, id])), tokens);
	expect(scene.children).toHaveLength(1);
	expect(mesh.visible).toBe(true);
	expect(mesh.geometry.instanceCount).toBe(5);
	expect(mesh.geometry.index?.count).toBe(6);
	expect([...mesh.geometry.attributes.aimStatus.array.slice(0, 5)]).toEqual([
		0, 1, 2, 3, 4,
	]);
	expect(mesh.material.depthTest).toBe(true);
	expect(mesh.material.transparent).toBe(true);
	expect(mesh.material.depthWrite).toBe(false);
	expect(mesh.raycast).not.toBe(Mesh.prototype.raycast);
	markers.dispose();
});

it("acompanha movimento, escala e elevação sem marcar a seleção, ausentes ou ocultos", () => {
	const { markers, mesh } = setup();
	const active = new Group();
	active.position.set(4, 1, -7);
	active.scale.setScalar(3);
	const hidden = new Group();
	hidden.visible = false;
	const tokens = new Map([
		["ativo", active],
		["oculto", hidden],
		["seleção", new Group()],
	]);
	const statuses = new Map<string, StudioAimStatus>([
		["oculto", "blocked"],
		["ausente", "long"],
		["seleção", "outside"],
		["ativo", "normal"],
	]);
	markers.update(statuses, tokens, "seleção");
	const { aimPlacement, aimStatus } = mesh.geometry.attributes;
	expect(mesh.geometry.instanceCount).toBe(1);
	expect(aimStatus.getX(0)).toBe(0);
	expect(aimPlacement.getX(0)).toBe(4);
	expect(aimPlacement.getY(0)).toBeGreaterThan(1.13);
	expect(aimPlacement.getZ(0)).toBe(-7);
	expect(aimPlacement.getW(0)).toBe(3);
	active.position.set(0, 0, 0);
	active.scale.setScalar(0.24);
	statuses.set("ativo", "blocked");
	markers.update(statuses, tokens, "seleção");
	expect(aimPlacement.getX(0)).toBe(0);
	expect(aimPlacement.getY(0)).toBeGreaterThan(0.07);
	expect(aimPlacement.getY(0)).toBeLessThan(0.09);
	expect(aimPlacement.getZ(0)).toBe(0);
	expect(aimPlacement.getW(0)).toBeCloseTo(0.24);
	expect(aimStatus.getX(0)).toBe(3);
	active.visible = false;
	markers.update(statuses, tokens, "seleção");
	expect(mesh.geometry.instanceCount).toBe(0);
	expect(mesh.visible).toBe(false);
	markers.dispose();
});

it("reutiliza o lote em mapas cheios e libera recursos na troca de capacidade e ao sair", () => {
	const { scene, markers, mesh } = setup();
	const tokens = new Map(
		Array.from({ length: 100 }, (_, i) => [String(i), new Group()] as const),
	);
	const statuses = new Map(
		[...tokens.keys()].map((id) => [id, "long"] as const),
	);
	const initialDispose = vi.spyOn(mesh.geometry, "dispose");
	markers.update(statuses, tokens);
	expect(initialDispose).toHaveBeenCalledOnce();
	expect(mesh.geometry.instanceCount).toBe(100);
	expect(scene.children).toHaveLength(1);
	const disposed = vi.spyOn(mesh.geometry, "dispose");
	const materialDisposed = vi.spyOn(mesh.material, "dispose");
	markers.update(undefined, tokens);
	expect(mesh.visible).toBe(false);
	expect(mesh.geometry.instanceCount).toBe(0);
	markers.update(statuses, tokens, "0");
	expect(mesh.visible).toBe(true);
	expect(mesh.geometry.instanceCount).toBe(99);
	expect(disposed).not.toHaveBeenCalled();
	markers.dispose();
	expect(scene.children).toHaveLength(0);
	expect(disposed).toHaveBeenCalledOnce();
	expect(materialDisposed).toHaveBeenCalledOnce();
});
