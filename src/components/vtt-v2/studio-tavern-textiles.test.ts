import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { createTavernRugTexture } from "./studio-tavern-textiles";

afterEach(() => vi.unstubAllGlobals());

function renderRug() {
	// O ambiente Node só precisa fornecer o buffer RGBA do canvas.
	const putImageData =
		vi.fn<(image: ImageData, x: number, y: number) => void>();
	const context = {
		createImageData: (width: number, height: number) => ({
			width,
			height,
			data: new Uint8ClampedArray(width * height * 4),
		}),
		putImageData,
	};
	const canvas = { width: 0, height: 0, getContext: () => context };
	vi.stubGlobal("document", { createElement: () => canvas });
	const texture = createTavernRugTexture();
	expect(putImageData).toHaveBeenCalledOnce();
	const [image] = putImageData.mock.calls[0];
	expect(texture.image).toBe(canvas);
	expect(image.width).toBe(canvas.width);
	expect(image.height).toBe(canvas.height);
	return { texture, ...image };
}

it("preserva as proporções e a trama entre montagens independentes", () => {
	const first = renderRug();
	const second = renderRug();
	expect(first.texture).toBeInstanceOf(THREE.CanvasTexture);
	expect(first.texture.colorSpace).toBe(THREE.SRGBColorSpace);
	expect(first.width / first.height).toBeCloseTo(2.01 / 3.63, 2);
	expect(first.width * first.height).toBeLessThan(512 * 1024);
	expect(first.texture.image).not.toBe(second.texture.image);
	expect(first.data).toBe(second.data);
	first.texture.dispose();
	second.texture.dispose();
});

it("mantém a estrela dourada sobre índigo e deixa vãos apenas nas franjas", () => {
	const { texture, width, height, data } = renderRug();
	const warm = (x: number, y: number) => {
		const index = ((height / 2 + y) * width + width / 2 + x) * 4;
		return data[index] > data[index + 2];
	};
	expect(warm(0, 0)).toBe(true);
	for (const side of [-1, 1]) {
		expect(warm(side * 100, 8)).toBe(true);
		expect(warm(8, side * 100)).toBe(true);
		expect(warm(side * 100, side * 100)).toBe(false);
	}
	const coverage = (row: number) => {
		let count = 0;
		for (let x = 0; x < width; x++) {
			if (data[(row * width + x) * 4 + 3] > 0) count++;
		}
		return count;
	};
	for (const row of [5, height - 6]) {
		expect(coverage(row)).toBeGreaterThan(0);
		expect(coverage(row)).toBeLessThan(width);
	}
	for (const row of [30, height / 2, height - 31])
		expect(coverage(row)).toBe(width);
	texture.dispose();
});
