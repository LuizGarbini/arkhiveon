import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { torchFlameFrameAt, torchFlameSheet } from "@/lib/vtt/torch-flame-art";
import { mountStudioTorchFire } from "./studio-torch-fire";

vi.mock(import("@/lib/vtt/torch-flame-art"), async (original) => {
	const art = await original();
	return {
		...art,
		paintTorchFlameSheet: () => {
			const { width, height, columns, rows, count } = art.torchFlameSheet;
			return {
				canvas: {
					width: width * columns,
					height: height * rows,
				} as HTMLCanvasElement,
				poses: Array.from({ length: count }, (_, index) => ({
					heat: index / count,
					drift: 0,
					stretch: 0,
				})),
			};
		},
	};
});

it("mantém as chamas ancoradas, com fases distintas, compartilhando uma textura", () => {
	const fire = mountStudioTorchFire();
	const first = new THREE.Group();
	const second = new THREE.Group();
	const slow = fire.mount(first, 1, 0);
	const fast = fire.mount(second, 2, 8);
	const near = first.children[0] as THREE.Sprite;
	const far = second.children[0] as THREE.Sprite;
	const nearMap = near.material.map;
	const farMap = far.material.map;
	expect(nearMap?.source).toBe(farMap?.source);
	expect(nearMap?.offset.y).toBeGreaterThan(farMap?.offset.y ?? 1);
	expect(near.center.y).toBe(1 - torchFlameSheet.anchorY);
	expect(slow?.update(0.5).heat).toBe(21 / 64);
	expect(fast?.update(0.5).heat).toBe(29 / 64);
	expect(near.position.y).toBe(0);
	expect(far.position.y).toBe(0);
	slow?.dispose();
	fast?.dispose();
	expect(first.children).toHaveLength(0);
	expect(second.children).toHaveLength(0);
	fire.dispose();
});

it("repete o ciclo preservando a fase", () => {
	const { count } = torchFlameSheet;
	expect(torchFlameFrameAt(0, 7)).toBe(7);
	expect(torchFlameFrameAt(count / 42, 7)).toBe(7);
	expect(torchFlameFrameAt(0, -1)).toBe(count - 1);
});
