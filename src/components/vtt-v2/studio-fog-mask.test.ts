import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { mountStudioFog } from "./studio-fog";
import {
	studioFogTextureSize,
	studioPaintedFogCoverage,
} from "./studio-fog-mask";

describe("máscara 3D da névoa", () => {
	it("prioriza operações mais recentes, inclusive pinceladas em formas existentes", () => {
		const covered = studioPaintedFogCoverage([
			{
				id: "room",
				type: "rect",
				mode: "reveal",
				x: 30,
				y: 20,
				width: 160,
				height: 130,
			},
			{
				id: "darkness",
				type: "circle",
				mode: "hide",
				x: 90,
				y: 80,
				radius: 35,
			},
			{
				id: "aperture",
				type: "brush",
				mode: "reveal",
				points: [
					{ x: 75, y: 80 },
					{ x: 105, y: 80 },
				],
				brushRadius: 5,
			},
		]);
		expect(covered({ x: 15, y: 70 })).toBe(true);
		expect(covered({ x: 45, y: 70 })).toBe(false);
		expect(covered({ x: 90, y: 65 })).toBe(true);
		expect(covered({ x: 90, y: 80 })).toBe(false);
	});

	it("preserva a proporção e limita o custo das máscaras em mapas grandes", () => {
		expect(studioFogTextureSize(12000, 6000)).toEqual({
			width: 1536,
			height: 768,
		});
		expect(studioFogTextureSize(960, 480)).toEqual({ width: 960, height: 480 });
	});
});

it("distingue memória e visão atual sem redimensionar a máscara ao mudar o render target", () => {
	let alpha = 0;
	const canvases: Array<{ width: number; height: number }> = [];
	vi.stubGlobal("document", {
		createElement: () => {
			const canvas = {
				width: 0,
				height: 0,
				getContext: () => ({
					getImageData: () => ({ data: [0, 0, 0, alpha] }),
				}),
			};
			canvases.push(canvas);
			return canvas;
		},
	});
	const pixels = new THREE.Vector2(480, 840);
	const renderer = {
		extensions: { has: () => false },
		getDrawingBufferSize: (target: THREE.Vector2) => target.copy(pixels),
		setRenderTarget: vi.fn(),
		render: vi.fn(),
	};

	try {
		const camera = new THREE.OrthographicCamera();
		const fog = mountStudioFog(
			renderer as unknown as THREE.WebGLRenderer,
			camera,
			960,
			480,
			24,
			12,
			new THREE.Color(),
			40,
		);
		if (!fog) throw new Error("A máscara de névoa não foi criada");
		const point = { x: 380, y: 212 };
		expect(fog.pointCovered(point, "combat")).toBe(false);
		alpha = 140;
		expect(fog.pointCovered(point)).toBe(false);
		expect(fog.pointCovered(point, "combat")).toBe(true);
		alpha = 255;
		expect(fog.pointCovered(point)).toBe(true);
		expect(fog.pointCovered(point, "combat")).toBe(true);
		const scene = new THREE.Scene();
		fog.render(scene);
		expect(renderer.setRenderTarget).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({ width: 480, height: 840 }),
		);
		pixels.set(336, 588);
		renderer.setRenderTarget.mockClear();
		fog.resize();
		fog.render(scene);
		expect(renderer.setRenderTarget.mock.calls).toEqual([
			[expect.objectContaining({ width: 336, height: 588 })],
			[null],
		]);
		expect(canvases.map(({ width, height }) => [width, height])).toEqual([
			[960, 480],
			[960, 480],
		]);
		fog.dispose();
	} finally {
		vi.unstubAllGlobals();
	}
});
