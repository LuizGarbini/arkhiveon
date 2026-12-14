import {
	MeshStandardMaterial,
	NoColorSpace,
	ShaderLib,
	SRGBColorSpace,
	type WebGLRenderer,
} from "three";
import { expect, it, vi } from "vitest";
import {
	applyStoneWeathering,
	buildStoneSample,
	studioStoneSurface,
} from "./studio-stone-material";

it("deriva relevo e rugosidade em canais separados e mantém as fissuras no albedo", () => {
	const size = 9;
	const pixels = new Uint8ClampedArray(size * size * 4);
	for (let i = 0; i < size * size; i++) {
		const left = i % size < 4;
		pixels.set(left ? [60, 67, 73, 255] : [107, 116, 125, 255], i * 4);
	}
	const fissure = (4 * size + 6) * 4;
	pixels.set([60, 64, 69, 255], fissure);
	const slate = buildStoneSample(pixels, size);
	const dry = (4 * size + 7) * 4;
	const damp = (4 * size + 1) * 4;
	expect(slate.color[dry]).toBeGreaterThan(slate.color[fissure]);
	expect(slate.color[dry + 2]).toBeGreaterThan(slate.color[dry]);
	expect(slate.detail[dry]).toBeGreaterThan(slate.detail[fissure]);
	expect(slate.detail[dry + 1]).toBeGreaterThan(slate.detail[damp + 1]);
	expect(slate.detail[fissure + 3]).toBe(255);
});

it("usa o espaço linear para dados, compartilha o mapa de detalhe e libera as texturas", () => {
	const stone = studioStoneSurface();
	expect(stone.map.colorSpace).toBe(SRGBColorSpace);
	expect(stone.bumpMap.colorSpace).toBe(NoColorSpace);
	expect(stone.roughnessMap).toBe(stone.bumpMap);
	const albedoDisposed = vi.fn();
	const detailDisposed = vi.fn();
	stone.map.addEventListener("dispose", albedoDisposed);
	stone.bumpMap.addEventListener("dispose", detailDisposed);
	stone.dispose();
	expect(albedoDisposed).toHaveBeenCalledOnce();
	expect(detailDisposed).toHaveBeenCalledOnce();
});

it("libera as texturas pequenas antes de enviar os detalhes e ignora uma cena já fechada", async () => {
	let load: (() => void) | undefined;
	vi.stubGlobal(
		"Image",
		class {
			set onload(callback: () => void) {
				load = callback;
			}
		},
	);
	vi.stubGlobal("document", {
		createElement: () => ({
			getContext: () => ({
				drawImage: vi.fn(),
				getImageData: (_x: number, _y: number, w: number, h: number) => ({
					data: new Uint8ClampedArray(w * h * 4),
				}),
			}),
		}),
	});
	try {
		const ready = vi.fn();
		const closed = vi.fn();
		const stone = studioStoneSurface(ready);
		const other = studioStoneSurface(closed);
		other.dispose();
		const releases: number[] = [];
		for (const texture of [stone.map, stone.bumpMap]) {
			texture.addEventListener("dispose", () =>
				releases.push(texture.image.width),
			);
		}
		load?.();
		await Promise.resolve();
		expect(releases).toEqual([128, 1]);
		expect(stone.map.image.width).toBe(512);
		expect(stone.bumpMap.image.width).toBe(512);
		expect(stone.roughnessMap).toBe(stone.bumpMap);
		expect(ready).toHaveBeenCalledOnce();
		expect(closed).not.toHaveBeenCalled();
		expect(other.bumpMap.image.width).toBe(1);
		stone.dispose();
		expect(releases).toEqual([128, 1, 512, 512]);
	} finally {
		vi.unstubAllGlobals();
	}
});

function compileStone(surface: "wall" | "floor", cellSize: number) {
	const material = new MeshStandardMaterial();
	applyStoneWeathering(material, cellSize, surface);
	const shader = {
		...ShaderLib.standard,
		uniforms: {},
	} as Parameters<typeof material.onBeforeCompile>[0];
	material.onBeforeCompile(shader, {} as WebGLRenderer);
	const key = material.customProgramCacheKey();
	material.dispose();
	return { shader, key };
}

it("mantém o recorte da ardósia alinhado nos três mapas sem novas amostras no fragmento", () => {
	const { shader } = compileStone("wall", 1);
	for (const uv of ["vMapUv", "vBumpMapUv", "vRoughnessMapUv"])
		expect(shader.vertexShader).toContain(`${uv} = offset + extent * ${uv}`);
	expect(shader.vertexShader).toContain("instanceMatrix * stonePosition");
	expect(shader.vertexShader).toContain("gl_InstanceID");
	expect(shader.fragmentShader).toContain("texelRoughness.r");
	expect(shader.fragmentShader).toContain("#include <roughnessmap_fragment>");
	expect(shader.fragmentShader).not.toContain("texture2D(");
	expect(shader.fragmentShader).toContain(
		"#include <lights_physical_fragment>",
	);
});

it("separa programas de piso e parede e reaproveita o programa ao mudar a escala", () => {
	const floor = compileStone("floor", 0.4);
	const other = compileStone("floor", 1.25);
	const wall = compileStone("wall", 0.4);
	expect(floor.key).not.toBe(wall.key);
	expect(floor.key).toBe(other.key);
	expect(floor.shader.uniforms.stoneCellsPerUnit.value).toBe(2.5);
	expect(other.shader.uniforms.stoneCellsPerUnit.value).toBe(0.8);
	expect(floor.shader.fragmentShader).toContain("float damp");
	expect(floor.shader.fragmentShader).not.toContain("float moss");
	expect(wall.shader.fragmentShader).toContain("float moss");
	expect(compileStone("wall", 0).shader.uniforms.stoneCellsPerUnit.value).toBe(
		1,
	);
});
