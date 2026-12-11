import {
	Frustum,
	Matrix4,
	Mesh,
	OrthographicCamera,
	Scene,
	Vector3,
} from "three";
import { expect, it } from "vitest";
import { cropStudioWater, readStudioWater } from "@/lib/vtt/studio-water";
import { studioMapWater } from "./studio-map-water";
import { makeMap } from "./studio-model";
import { mountStudioWater } from "./studio-water";

it("agrupa casas de água em faixas, valida dados antigos e mantém o recorte ao publicar", () => {
	const map = makeMap("Gruta", 4, 4);
	map.tiles = { "0,1": "water", "1,1": "water", "2,1": "wood", "3,2": "water" };
	const bands = studioMapWater(map);
	expect(bands).toEqual([
		[0, 25000, 50000, 50000],
		[75000, 50000, 100000, 75000],
	]);
	expect(readStudioWater(null)).toBeUndefined();
	expect(
		readStudioWater([
			["0", 0, 1, 2],
			[0, 0, 100001, 2],
		]),
	).toBeUndefined();
	expect(readStudioWater(bands)).toEqual(bands);
	expect(cropStudioWater(bands, 125, 625, 1000)).toEqual([
		[0, 25000, 50000, 75000],
		[75000, 75000, 100000, 100000],
	]);
	map.layers = { ...map.layers, ground: false };
	expect(studioMapWater(map)).toBeUndefined();
});

it("renderiza somente as faixas visíveis e pausa o reflexo no escuro", () => {
	const scene = new Scene();
	const water = mountStudioWater(
		scene,
		{
			width: 2000,
			height: 1000,
			top: 250,
			bottom: 500,
			water: [
				[25000, 12500, 50000, 37500],
				[0, 75000, 25000, 100000],
			],
		},
		({ x, y }) => new Vector3(x, 0, y),
	);
	const object = scene.getObjectByName("studio-water");
	if (!water || !(object instanceof Mesh)) throw new Error("Água não montada");
	object.geometry.computeBoundingBox();
	expect(object.geometry.boundingBox?.min.x).toBe(500);
	expect(object.geometry.boundingBox?.min.z).toBe(250);
	expect(object.geometry.boundingBox?.max.x).toBe(1000);
	expect(object.geometry.boundingBox?.max.z).toBe(375);
	expect(object.geometry.getAttribute("position").count).toBe(6);
	water.tick(1.35);
	expect(object.material.uniforms.elapsed.value).toBe(1.35);
	water.updateLight("dim");
	expect(object.material.uniforms.strength.value).toBeLessThan(1);
	const camera = new OrthographicCamera(-75, 75, 75, -75, 0.1, 500);
	const frustum = new Frustum();
	const projection = new Matrix4();
	const view = (x: number) => {
		camera.position.set(x, 40, 480);
		camera.updateMatrixWorld();
		return frustum.setFromProjectionMatrix(
			projection.multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse,
			),
		);
	};
	water.setView(view(1500));
	expect(water.visible).toBe(false);
	water.tick(2);
	expect(object.material.uniforms.elapsed.value).toBe(1.35);
	water.setView(view(750));
	expect(water.visible).toBe(true);
	water.tick(3);
	expect(object.material.uniforms.elapsed.value).toBe(3);
	water.updateLight("dark");
	water.setView(view(750));
	expect(water.visible).toBe(false);
	water.dispose();
	expect(scene.children).toHaveLength(0);
});
