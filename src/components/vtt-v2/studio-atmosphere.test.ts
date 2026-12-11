import { Group, Mesh, Points, Scene, ShaderMaterial, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { mountStudioAtmosphere } from "./studio-atmosphere";

const project = ({ x, y }: { x: number; y: number }) =>
	new Vector3(x / 10, 0, y / 10);

describe("atmosfera do tabuleiro 3D", () => {
	it("prende a névoa aos três espaços da cripta e suspende a camada decorativa na vista tática", () => {
		const scene = new Scene();
		const atmosphere = mountStudioAtmosphere(
			scene,
			"crypt",
			10,
			project,
			false,
		);
		const layer = scene.children[0];
		expect(layer).toBeInstanceOf(Group);
		const patches = layer.children.filter((mesh) => mesh instanceof Mesh);
		expect(patches).toHaveLength(3);
		expect(patches.every((patch) => patch.position.y < 0.2)).toBe(true);
		const firstMaterial = patches[0].material;
		if (!(firstMaterial instanceof ShaderMaterial))
			throw new Error("Material da névoa ausente");
		atmosphere.update(1, 1.5);
		expect(firstMaterial.uniforms.time.value).toBe(1);
		atmosphere.setTactical(true);
		atmosphere.update(2, 1.5);
		expect(layer.visible).toBe(false);
		expect(firstMaterial.uniforms.time.value).toBe(1);
		atmosphere.setTactical(false);
		atmosphere.update(3, 1.5);
		expect(layer.visible).toBe(true);
		expect(firstMaterial.uniforms.time.value).toBe(3);
		const disposed = vi.fn();
		firstMaterial.addEventListener("dispose", disposed);
		atmosphere.dispose();
		expect(scene.children).toHaveLength(0);
		expect(disposed).toHaveBeenCalledOnce();
	});

	it("agrupa as brasas e a poeira em uma camada que respeita movimento reduzido", () => {
		const scene = new Scene();
		const atmosphere = mountStudioAtmosphere(
			scene,
			"tavern",
			10,
			project,
			true,
		);
		expect(scene.children[0].children).toHaveLength(1);
		const points = scene.children[0].children[0];
		expect(points).toBeInstanceOf(Points);
		expect(points.visible).toBe(false);
		atmosphere.setTactical(true);
		atmosphere.setTactical(false);
		expect(points.visible).toBe(false);
		atmosphere.dispose();
	});
});
