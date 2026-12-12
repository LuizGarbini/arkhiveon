import { NoColorSpace, SRGBColorSpace } from "three";
import { expect, it, vi } from "vitest";
import { buildStoneSample, studioStoneSurface } from "./studio-stone-material";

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
