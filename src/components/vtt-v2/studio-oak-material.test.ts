import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { applyOakGrain, createOakMaps } from "./studio-oak-material";

it("reutiliza as amostras de carvalho e libera as texturas de cada cena separadamente", () => {
	const oak = createOakMaps();
	const other = createOakMaps();
	expect(oak.map.colorSpace).toBe(THREE.SRGBColorSpace);
	expect(oak.bumpMap.colorSpace).toBe(THREE.NoColorSpace);
	expect(oak.bumpMap.format).toBe(THREE.RedFormat);
	const released = vi.fn();
	const active = vi.fn();
	for (const key of ["map", "bumpMap"] as const) {
		expect(oak[key].image.data).toBe(other[key].image.data);
		expect(oak[key].generateMipmaps).toBe(true);
		oak[key].addEventListener("dispose", released);
		other[key].addEventListener("dispose", active);
	}
	oak.dispose();
	expect(released).toHaveBeenCalledTimes(2);
	expect(active).not.toHaveBeenCalled();
	other.dispose();
	expect(active).toHaveBeenCalledTimes(2);
});

it("varia os veios ao longo das tábuas e escurece e rebaixa as juntas", () => {
	const oak = createOakMaps();
	const { data, width, height } = oak.map.image;
	const relief = oak.bumpMap.image.data;
	if (!data || !relief) throw Error("Carvalho sem amostras.");
	expect(relief).toHaveLength(width * height);
	const plankWidth = height / 4;
	const samples = new Set<string>();
	for (let start = 0; start < height; start += plankWidth) {
		const middle = width * (start + plankWidth / 2);
		samples.add(data.slice(middle * 4, middle * 4 + 128).join());
		let across = 0;
		let along = 0;
		let seam = 0;
		let recess = 0;
		let red = 0;
		let green = 0;
		let blue = 0;
		for (let x = 0; x < width; x++) {
			const edge = start * width + x;
			const center = (middle + x) * 4;
			red += data[center];
			green += data[center + 1];
			blue += data[center + 2];
			seam += data[center] - data[edge * 4];
			recess += relief[middle + x] - relief[edge];
			if (x < 4 || x >= width - 4) continue;
			for (let y = 4; y < plankWidth - 4; y++) {
				const i = (edge + y * width) * 4;
				across += Math.abs(data[i] - data[i + 4 * width]);
				along += Math.abs(data[i] - data[i + 4]);
			}
		}
		expect(green / width).toBeGreaterThan(160);
		expect(red).toBeGreaterThan(green);
		expect(green - blue).toBeGreaterThan(red - green);
		expect(across).toBeGreaterThan(along * 1.5);
		expect(seam / width).toBeGreaterThan(40);
		expect(recess / width).toBeGreaterThan(40);
	}
	expect(samples.size).toBe(4);
	oak.dispose();
});

it("mantém os mapas alinhados ao trocar o eixo e permite desligar o relevo", () => {
	const material = new THREE.MeshStandardMaterial();
	function compile(axis: "x" | "z") {
		applyOakGrain(material, axis);
		const shader = { ...THREE.ShaderLib.standard } as Parameters<
			typeof material.onBeforeCompile
		>[0];
		material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
		return { key: material.customProgramCacheKey(), shader };
	}
	const x = compile("x");
	const z = compile("z");
	expect(x.key).not.toBe(z.key);
	expect(x.shader.vertexShader).toContain("oakUv = uv.xy");
	expect(z.shader.vertexShader).toContain("oakUv = uv.yx");
	expect(z.shader.vertexShader).toContain("gl_InstanceID");
	expect(z.shader.vertexShader).toContain("vMapUv = oakUv");
	expect(z.shader.vertexShader).toMatch(
		/#ifdef USE_BUMPMAP\s+vBumpMapUv = oakUv;\s+#endif/,
	);
	expect(z.shader.fragmentShader).toBe(THREE.ShaderLib.standard.fragmentShader);
	expect(material.bumpMap).toBeNull();
	material.dispose();
});
